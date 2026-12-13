import math
import os
import socket
import threading
import time
from fastapi import FastAPI
from fastapi.responses import HTMLResponse

app = FastAPI(title="OpsTwin Sample - Vulnerable API")

# Intentional SAST finding: hardcoded dummy secret for educational demo
DEMO_API_SECRET = "demo-insecure-hardcoded-value-98765"
START_TIME = time.time()
MEMORY_BALLAST = []


@app.get("/", response_class=HTMLResponse)
def home():
    uid = os.getuid() if hasattr(os, "getuid") else "n/a"
    uptime = round(time.time() - START_TIME, 1)
    return f"""
    <html>
      <body style="font-family: system-ui; background:#0f172a; color:#f8fafc; padding:2rem;">
        <div style="max-width:640px; margin:auto; background:#1e293b; padding:1.5rem; border-radius:12px; border:1px solid #ef4444;">
          <span style="background:#7f1d1d; color:#fecaca; padding:4px 10px; border-radius:999px; font-size:12px;">UNPATCHED TWIN</span>
          <h1 style="margin-top:12px;">Order Service (vulnerable-api)</h1>
          <p style="color:#cbd5e1;">Live running Docker container deployed by OpsTwin.</p>
          <ul>
            <li><b>Container Hostname:</b> {socket.gethostname()}</li>
            <li><b>Process UID:</b> {uid} (0 = root)</li>
            <li><b>Uptime:</b> {uptime}s</li>
          </ul>
        </div>
      </body>
    </html>
    """


@app.get("/health")
def health():
    return {"status": "ok", "service": "vulnerable-api", "uptime_s": round(time.time() - START_TIME, 1)}


@app.get("/calc")
def calc(expr: str = "2+2"):
    # Intentional SAST finding: unsafe eval()
    return {"result": eval(expr)}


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
    print("[FATAL] Unhandled ConnectionPoolExhaustedError: database pool exhausted on port 5432!", flush=True)
    def _die():
        time.sleep(0.4)
        os._exit(1)
    threading.Thread(target=_die, daemon=True).start()
    return {"status": "crashing"}
