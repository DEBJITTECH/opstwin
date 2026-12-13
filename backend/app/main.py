import asyncio
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .docker_mgr import (
    TWIN_CONTAINER_NAME,
    build_image_sync,
    deploy_twin_sync,
    get_twin_telemetry_sync,
    restart_twin_sync,
)
from .opa_client import evaluate_deploy_policy, evaluate_mcp_policy
from .scanner import generate_sbom, inspect_dockerfile, load_app_manifest, run_sast

SAMPLE_APPS_DIR = Path(os.getenv("SAMPLE_APPS_DIR", "/workspace/sample-apps"))

app = FastAPI(title="OpsTwin Orchestrator API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory state for interactive MCP Agent Playground & SRE Incident Feed
MCP_STATE: dict[str, Any] = {
    "token_budget": 10000,
    "tokens_used_today": 1800,
    "audit_log": [],
}


class McpRequest(BaseModel):
    tool: str
    environment: str = "production"
    estimated_tokens: int = 450
    params: dict[str, Any] = {}
    params_contain_secret: bool = False


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S")


def _detect_incidents(telemetry: dict[str, Any]) -> list[dict[str, Any]]:
    """Correlate container status, resource spikes, and logs into SRE incident reports."""
    incidents: list[dict[str, Any]] = []
    if not telemetry.get("deployed"):
        return incidents

    status = telemetry.get("status")
    exit_code = telemetry.get("exit_code")
    cpu = telemetry.get("cpu_percent", 0.0)
    mem = telemetry.get("memory_mb", 0.0)
    mem_lim = telemetry.get("memory_limit_mb", 0.0)
    logs = telemetry.get("logs", [])
    log_tail = "\n".join(logs[-6:])

    if status == "exited" and exit_code != 0:
        matched_line = next((l for l in reversed(logs) if "FATAL" in l or "Error" in l), "Process terminated abnormally.")
        incidents.append({
            "id": "inc-crash",
            "severity": "CRITICAL",
            "title": f"Container CrashLoop Detected (Exit Code {exit_code})",
            "summary": matched_line,
            "root_cause": "Application process exited with a non-zero status. Check unhandled exceptions or database connection pool exhaustion.",
            "remediation": "Click 'Heal / Restart Twin' to recover service, then inspect recent stack traces and add readiness/health probes.",
            "slack_channel": "#sre-incidents",
            "jira_key": "OPS-402",
        })

    if cpu >= 75.0:
        incidents.append({
            "id": "inc-cpu",
            "severity": "HIGH",
            "title": f"High CPU Saturation ({cpu:.1f}%)",
            "summary": "Container CPU usage crossed the 75% alert threshold.",
            "root_cause": "Compute-intensive loop or unthrottled worker threads saturating vCPU quota.",
            "remediation": "Set CPU limits, profile hot endpoints, or enable horizontal autoscaling.",
            "slack_channel": "#sre-alerts",
            "jira_key": "OPS-405",
        })

    if mem_lim > 0 and (mem / mem_lim) >= 0.45 and mem >= 55:
        incidents.append({
            "id": "inc-mem",
            "severity": "MEDIUM",
            "title": f"Memory Pressure Alert ({mem:.1f} MB / {mem_lim:.0f} MB)",
            "summary": "Rapid heap allocation observed in container telemetry.",
            "root_cause": "In-memory buffer growth or unclosed request allocations risking an OOMKill.",
            "remediation": "Bound buffer sizes and verify memory limits via the FinOps Right-Sizing tab.",
            "slack_channel": "#sre-alerts",
            "jira_key": "OPS-409",
        })

    if incidents and log_tail:
        incidents[0]["log_excerpt"] = log_tail

    return incidents


@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "opstwin-orchestrator"}


@app.get("/api/apps")
async def list_apps():
    apps = []
    if SAMPLE_APPS_DIR.exists():
        for app_dir in sorted(SAMPLE_APPS_DIR.iterdir()):
            if app_dir.is_dir() and (app_dir / "Dockerfile").exists():
                manifest = load_app_manifest(app_dir)
                apps.append({
                    "name": app_dir.name,
                    "manifest": manifest,
                    "dockerfile": (app_dir / "Dockerfile").read_text(encoding="utf-8"),
                    "code": (app_dir / "app.py").read_text(encoding="utf-8") if (app_dir / "app.py").exists() else "",
                })
    return {"apps": apps}


@app.get("/api/apps/diff")
async def apps_diff():
    vuln_dir = SAMPLE_APPS_DIR / "vulnerable-api"
    hard_dir = SAMPLE_APPS_DIR / "hardened-api"
    return {
        "vulnerable": {
            "dockerfile": (vuln_dir / "Dockerfile").read_text(encoding="utf-8"),
            "manifest": load_app_manifest(vuln_dir),
        },
        "hardened": {
            "dockerfile": (hard_dir / "Dockerfile").read_text(encoding="utf-8"),
            "manifest": load_app_manifest(hard_dir),
        },
        "highlights": [
            "Pinned base image: python:3-slim -> python:3.12-slim",
            "Least privilege: root (UID 0) -> dedicated non-root USER appuser",
            "Reliability: Added native HEALTHCHECK probe on /health",
            "SAST fixes: Removed hardcoded secret & replaced eval() with safe AST parser",
            "FinOps right-sizing: Reduced memory allocation from 1024 MB -> 256 MB",
        ],
    }


@app.get("/api/twin/status")
async def twin_status():
    telemetry = await asyncio.to_thread(get_twin_telemetry_sync)
    telemetry["incidents"] = _detect_incidents(telemetry)
    return telemetry


@app.post("/api/twin/chaos/{action}")
async def trigger_chaos(action: str):
    if action == "restart":
        res = await asyncio.to_thread(restart_twin_sync)
        return {"action": "restart", "result": res}

    endpoint_map = {
        "cpu": "/chaos/cpu",
        "memory": "/chaos/memory",
        "crash": "/chaos/crash",
    }
    if action not in endpoint_map:
        raise HTTPException(status_code=400, detail=f"Unknown chaos action '{action}'")

    url = f"http://{TWIN_CONTAINER_NAME}:8000{endpoint_map[action]}"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(url)
            resp.raise_for_status()
            return {"action": action, "result": resp.json()}
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail=f"Twin container unreachable: {exc}. Deploy a twin first.")


@app.get("/api/mcp/audit")
async def get_mcp_audit():
    return {
        "token_budget": MCP_STATE["token_budget"],
        "tokens_used_today": MCP_STATE["tokens_used_today"],
        "audit_log": MCP_STATE["audit_log"],
    }


@app.post("/api/mcp/evaluate")
async def evaluate_mcp(req: McpRequest):
    payload = {
        "tool": req.tool,
        "environment": req.environment,
        "estimated_tokens": req.estimated_tokens,
        "tokens_used_today": MCP_STATE["tokens_used_today"],
        "token_budget": MCP_STATE["token_budget"],
        "params": req.params,
        "params_contain_secret": req.params_contain_secret,
    }
    policy_res = await evaluate_mcp_policy(payload)
    decision = policy_res.get("decision", "deny")

    if decision in {"allow", "require_approval"}:
        MCP_STATE["tokens_used_today"] += req.estimated_tokens

    entry = {
        "id": str(uuid.uuid4())[:8],
        "timestamp": _now_iso(),
        "tool": req.tool,
        "environment": req.environment,
        "estimated_tokens": req.estimated_tokens,
        "decision": decision,
        "reasons": policy_res.get("reasons", []),
        "approved": True if decision == "allow" else (False if decision == "deny" else None),
    }
    MCP_STATE["audit_log"].insert(0, entry)
    MCP_STATE["audit_log"] = MCP_STATE["audit_log"][:25]

    return {
        "entry": entry,
        "token_budget": MCP_STATE["token_budget"],
        "tokens_used_today": MCP_STATE["tokens_used_today"],
    }


@app.post("/api/mcp/approve/{entry_id}")
async def resolve_mcp_approval(entry_id: str, approved: bool = True):
    for entry in MCP_STATE["audit_log"]:
        if entry["id"] == entry_id:
            entry["approved"] = approved
            entry["decision"] = "approved_by_human" if approved else "rejected_by_human"
            return {"entry": entry}
    raise HTTPException(status_code=404, detail="Audit entry not found")


@app.post("/api/mcp/reset")
async def reset_mcp_state():
    MCP_STATE["tokens_used_today"] = 1800
    MCP_STATE["audit_log"] = []
    return {"status": "reset", "tokens_used_today": MCP_STATE["tokens_used_today"]}


@app.websocket("/ws/pipeline")
async def ws_pipeline(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            msg = await websocket.receive_json()
            app_name = msg.get("app_name", "vulnerable-api")
            force_deploy = bool(msg.get("force_deploy", False))

            app_dir = SAMPLE_APPS_DIR / app_name
            if not app_dir.exists():
                await websocket.send_json({"type": "error", "message": f"Sample app '{app_name}' not found."})
                continue

            await websocket.send_json({"type": "pipeline_start", "app_name": app_name})

            # Stage 1: Inspect Dockerfile & Manifest
            await websocket.send_json({"type": "stage", "stage": "inspect", "status": "running", "message": "Inspecting Dockerfile and resource manifest..."})
            await asyncio.sleep(0.25)
            dockerfile_report = inspect_dockerfile(app_dir / "Dockerfile")
            manifest = load_app_manifest(app_dir)
            await websocket.send_json({
                "type": "stage",
                "stage": "inspect",
                "status": "warning" if dockerfile_report["findings"] else "passed",
                "data": dockerfile_report,
                "manifest": manifest,
            })

            # Stage 2: SAST Scan
            await websocket.send_json({"type": "stage", "stage": "sast", "status": "running", "message": "Running Python AST SAST & secret detection..."})
            await asyncio.sleep(0.25)
            sast_report = run_sast(app_dir)
            await websocket.send_json({
                "type": "stage",
                "stage": "sast",
                "status": "failed" if sast_report["high_severity_count"] > 0 else "passed",
                "data": sast_report,
            })

            # Stage 3: Real Docker Image Build
            image_tag = f"opstwin/{app_name}:v1"
            await websocket.send_json({"type": "stage", "stage": "build", "status": "running", "message": f"Building real Docker image '{image_tag}'..."})
            loop = asyncio.get_running_loop()
            log_queue: asyncio.Queue[str | None] = asyncio.Queue()

            def _on_log(line: str):
                loop.call_soon_threadsafe(log_queue.put_nowait, line)

            async def _drain_logs():
                while True:
                    item = await log_queue.get()
                    if item is None:
                        break
                    await websocket.send_json({"type": "build_log", "line": item})

            drain_task = asyncio.create_task(_drain_logs())
            try:
                image_attrs = await asyncio.to_thread(build_image_sync, app_dir, image_tag, _on_log)
            finally:
                await log_queue.put(None)
                await drain_task

            await websocket.send_json({
                "type": "stage",
                "stage": "build",
                "status": "passed",
                "data": {
                    "tag": image_tag,
                    "size_mb": round(image_attrs.get("Size", 0) / (1024 * 1024), 1),
                    "image_id": str(image_attrs.get("Id", ""))[:19],
                },
            })

            # Stage 4: SBOM Generation
            await websocket.send_json({"type": "stage", "stage": "sbom", "status": "running", "message": "Generating CycloneDX 1.5 SBOM..."})
            await asyncio.sleep(0.2)
            sbom_doc = generate_sbom(app_dir, image_tag, image_attrs)
            await websocket.send_json({
                "type": "stage",
                "stage": "sbom",
                "status": "passed",
                "data": sbom_doc,
            })

            # Stage 5: Real OPA Policy Gate
            await websocket.send_json({"type": "stage", "stage": "opa", "status": "running", "message": "Evaluating OPA Rego security & FinOps policies..."})
            await asyncio.sleep(0.2)
            opa_input = {
                "app": app_name,
                "dockerfile": {
                    "uses_latest_tag": dockerfile_report["uses_latest_tag"],
                    "runs_as_root": dockerfile_report["runs_as_root"],
                    "has_healthcheck": dockerfile_report["has_healthcheck"],
                },
                "sast": {
                    "high_severity_count": sast_report["high_severity_count"],
                },
                "resources": manifest.get("resources", {"memory_mb": 256}),
            }
            opa_result = await evaluate_deploy_policy(opa_input)
            allow = bool(opa_result.get("allow", False))
            await websocket.send_json({
                "type": "stage",
                "stage": "opa",
                "status": "passed" if allow else "failed",
                "data": opa_result,
            })

            # Stage 6: Live Twin Deployment
            if allow or force_deploy:
                await websocket.send_json({"type": "stage", "stage": "deploy", "status": "running", "message": "Launching ephemeral Docker Twin container..."})
                mem_mb = int(manifest.get("resources", {}).get("memory_mb", 256))
                deploy_info = await asyncio.to_thread(deploy_twin_sync, image_tag, app_name, mem_mb)
                await asyncio.sleep(0.8)
                await websocket.send_json({
                    "type": "stage",
                    "stage": "deploy",
                    "status": "passed" if allow else "warning",
                    "data": {**deploy_info, "override": not allow},
                })
            else:
                await websocket.send_json({
                    "type": "stage",
                    "stage": "deploy",
                    "status": "blocked",
                    "data": {
                        "reason": "Blocked by OPA Policy Gate. Fix issues with 'Apply Hardened Fix' or use override to test Chaos anyway."
                    },
                })

            await websocket.send_json({"type": "pipeline_complete", "app_name": app_name, "allowed": allow})

    except WebSocketDisconnect:
        return
    except Exception as exc:
        await websocket.send_json({"type": "error", "message": str(exc)})


@app.websocket("/ws/telemetry")
async def ws_telemetry(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            telemetry = await asyncio.to_thread(get_twin_telemetry_sync)
            telemetry["incidents"] = _detect_incidents(telemetry)
            telemetry["timestamp"] = _now_iso()
            await websocket.send_json(telemetry)
            await asyncio.sleep(1.2)
    except WebSocketDisconnect:
        return
