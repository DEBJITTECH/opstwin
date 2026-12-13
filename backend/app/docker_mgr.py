import os
from pathlib import Path
from typing import Any, Callable
import docker
from docker.errors import DockerException, NotFound

OPSTWIN_NETWORK = os.getenv("OPSTWIN_NETWORK", "opstwin_net")
TWIN_CONTAINER_NAME = os.getenv("TWIN_CONTAINER_NAME", "opstwin-twin")
TWIN_HOST_PORT = int(os.getenv("TWIN_HOST_PORT", "8091"))


def get_client() -> docker.DockerClient:
    return docker.from_env()


def build_image_sync(app_dir: Path, tag: str, on_log: Callable[[str], None]) -> dict[str, Any]:
    """Build a Docker image using the host Docker Engine and stream logs."""
    client = get_client()
    low_level = client.api
    for chunk in low_level.build(path=str(app_dir), tag=tag, rm=True, decode=True):
        if "stream" in chunk:
            text = chunk["stream"].strip()
            if text:
                on_log(text)
        elif "errorDetail" in chunk:
            err = chunk["errorDetail"].get("message", "Docker build failed")
            raise RuntimeError(err)
        elif "status" in chunk:
            status = chunk["status"]
            if status and not status.startswith("Downloading") and not status.startswith("Extracting"):
                on_log(status)

    image = client.images.get(tag)
    return image.attrs


def deploy_twin_sync(tag: str, app_name: str, memory_mb: int) -> dict[str, Any]:
    """Stop any previous twin container and start the newly built image on opstwin_net."""
    client = get_client()
    try:
        existing = client.containers.get(TWIN_CONTAINER_NAME)
        existing.remove(force=True)
    except NotFound:
        pass

    container = client.containers.run(
        image=tag,
        name=TWIN_CONTAINER_NAME,
        detach=True,
        network=OPSTWIN_NETWORK,
        ports={"8000/tcp": TWIN_HOST_PORT},
        mem_limit=f"{max(128, memory_mb)}m",
        labels={"opstwin.app": app_name, "opstwin.managed": "true"},
        restart_policy={"Name": "no"},
    )
    container.reload()
    return {
        "container_id": container.short_id,
        "name": container.name,
        "status": container.status,
        "live_url": f"http://localhost:{TWIN_HOST_PORT}",
        "memory_limit_mb": memory_mb,
        "app_name": app_name,
    }


def _calc_cpu_percent(stats: dict[str, Any]) -> float:
    cpu_stats = stats.get("cpu_stats", {})
    precpu_stats = stats.get("precpu_stats", {})
    cpu_delta = cpu_stats.get("cpu_usage", {}).get("total_usage", 0) - precpu_stats.get("cpu_usage", {}).get("total_usage", 0)
    system_delta = cpu_stats.get("system_cpu_usage", 0) - precpu_stats.get("system_cpu_usage", 0)
    online_cpus = cpu_stats.get("online_cpus") or len(cpu_stats.get("cpu_usage", {}).get("percpu_usage", []) or [1])
    if system_delta > 0 and cpu_delta > 0:
        return round((cpu_delta / system_delta) * online_cpus * 100.0, 2)
    return 0.0


def get_twin_telemetry_sync() -> dict[str, Any]:
    """Read live status, CPU/RAM stats, and logs for the deployed twin container."""
    try:
        client = get_client()
        container = client.containers.get(TWIN_CONTAINER_NAME)
        container.reload()
    except NotFound:
        return {
            "deployed": False,
            "status": "not_deployed",
            "app_name": None,
            "cpu_percent": 0.0,
            "memory_mb": 0.0,
            "memory_limit_mb": 0.0,
            "exit_code": None,
            "logs": [],
            "live_url": f"http://localhost:{TWIN_HOST_PORT}",
        }
    except DockerException as exc:
        return {
            "deployed": False,
            "status": "docker_error",
            "error": str(exc),
            "cpu_percent": 0.0,
            "memory_mb": 0.0,
            "memory_limit_mb": 0.0,
            "logs": [],
        }

    state = container.attrs.get("State", {})
    status = state.get("Status", container.status)
    exit_code = state.get("ExitCode")
    app_name = container.labels.get("opstwin.app", "unknown")

    raw_logs = container.logs(tail=30).decode("utf-8", errors="replace").splitlines()
    cpu_pct = 0.0
    mem_mb = 0.0
    mem_limit_mb = 0.0

    if status == "running":
        stats = container.stats(stream=False)
        cpu_pct = _calc_cpu_percent(stats)
        mem_stats = stats.get("memory_stats", {})
        usage = mem_stats.get("usage", 0)
        cache = mem_stats.get("stats", {}).get("inactive_file", 0)
        mem_mb = round(max(0, usage - cache) / (1024 * 1024), 2)
        mem_limit_mb = round(mem_stats.get("limit", 0) / (1024 * 1024), 1)

    return {
        "deployed": True,
        "container_id": container.short_id,
        "name": container.name,
        "app_name": app_name,
        "status": status,
        "exit_code": exit_code,
        "cpu_percent": cpu_pct,
        "memory_mb": mem_mb,
        "memory_limit_mb": mem_limit_mb,
        "logs": raw_logs,
        "live_url": f"http://localhost:{TWIN_HOST_PORT}",
    }


def restart_twin_sync() -> dict[str, Any]:
    client = get_client()
    container = client.containers.get(TWIN_CONTAINER_NAME)
    container.restart(timeout=5)
    container.reload()
    return {"status": container.status, "container_id": container.short_id}
