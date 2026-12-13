import ast
import math
import operator
import os
import socket
import threading
import time
from fastapi import FastAPI
from fastapi.responses import HTMLResponse

app = FastAPI(title="OpsTwin Sample - Hardened API")

# Secret injected via environment/runtime secret manager instead of hardcoded
API_SECRET = os.getenv("ORDER_API_SECRET", "")
START_TIME = time.time()
MEMORY_BALLAST = []

SAFE_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
}


def _safe_eval_expr(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.BinOp) and type(node.op) in SAFE_OPS:
        return SAFE_OPS[type(node.op)](_safe_eval_expr(node.left), _safe_eval_expr(node.right))
    raise ValueError("Unsupported expression")


@app.get("/", response_class=HTMLResponse)
def home():
    uid = os.getuid() if hasattr(os, "getuid") else "n/a"
    uptime = round(time.time() - START_TIME, 1)
    return f"""
    <html>
      <body style="font-family: system-ui; background:#0f172a; color:#f8fafc; padding:2rem;">
        <div style="max-width:640px; margin:auto; background:#1e293b; padding:1.5rem; border-radius:12px; border:1px solid #10b981;">
          <span style="background:#064e3b; color:#a7f3d0; padding:4px 10px; border-radius:999px; font-size:12px;">HARDENED TWIN • OPA PASSED</span>
          <h1 style="margin-top:12px;">Order Service (hardened-api)</h1>
          <p style="color:#cbd5e1;">Live running Docker container deployed by OpsTwin.</p>
          <ul>
            <li><b>Container Hostname:</b> {socket.gethostname()}</li>
            <li><b>Process UID:</b> {uid} (non-root)</li>
            <li><b>Uptime:</b> {uptime}s</li>
          </ul>
        </div>
      </body>
    </html>
    """


@app.get("/health")
def health():
    return {"status": "ok", "service": "hardened-api", "uptime_s": round(time.time() - START_TIME, 1)}


@app.get("/calc")
def calc(expr: str = "2+2"):
    tree = ast.parse(expr, mode="eval")
    return {"result": _safe_eval_expr(tree.body)}


def _burn_cpu(seconds: int = 8):
    end = time.time() + seconds
    x = 0.0001
    while time.time() < end:
        x = math.sqrt(x * 1.0001 + 3.14159)


@app.post("/chaos/cpu")
def chaos_cpu(seconds: int = 8):
    print(f"[CHAOS] Injecting CPU spike for {seconds}s", flush=True)
    for _ in range(2):
        threading.Thread(target=_burn_cpu, args=(seconds,), daemon=True).start()
    return {"status": "cpu_spike_started", "duration_s": seconds}


def _alloc_memory(mb: int = 48, seconds: int = 10):
    chunk = bytearray(mb * 1024 * 1024)
    for i in range(0, len(chunk), 4096):
        chunk[i] = 1
    MEMORY_BALLAST.append(chunk)
    time.sleep(seconds)
    if chunk in MEMORY_BALLAST:
        MEMORY_BALLAST.remove(chunk)


@app.post("/chaos/memory")
def chaos_memory(mb: int = 48, seconds: int = 10):
    print(f"[CHAOS] Allocating {mb}MB RAM spike for {seconds}s", flush=True)
    threading.Thread(target=_alloc_memory, args=(mb, seconds), daemon=True).start()
    return {"status": "memory_spike_started", "mb": mb, "duration_s": seconds}


@app.post("/chaos/crash")
def chaos_crash():
    print("[FATAL] Simulated OOM/Worker crash triggered by Chaos Engine!", flush=True)
    def _die():
        time.sleep(0.4)
        os._exit(1)
    threading.Thread(target=_die, daemon=True).start()
    return {"status": "crashing"}
