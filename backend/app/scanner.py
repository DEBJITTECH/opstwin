import ast
import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


SECRET_NAME_RE = re.compile(r"(secret|api_key|apikey|password|passwd|token|private_key)", re.IGNORECASE)


def inspect_dockerfile(dockerfile_path: Path) -> dict[str, Any]:
    """Inspect a Dockerfile for security and reliability anti-patterns."""
    content = dockerfile_path.read_text(encoding="utf-8")
    lines = [line.strip() for line in content.splitlines() if line.strip() and not line.strip().startswith("#")]

    base_images: list[str] = []
    users: list[str] = []
    has_healthcheck = False

    for line in lines:
        upper = line.upper()
        if upper.startswith("FROM "):
            img = line.split()[1]
            base_images.append(img)
        elif upper.startswith("USER "):
            users.append(line.split(None, 1)[1].strip())
        elif upper.startswith("HEALTHCHECK "):
            has_healthcheck = True

    uses_latest_tag = False
    for img in base_images:
        if ":" not in img:
            uses_latest_tag = True
        else:
            tag = img.split(":", 1)[1]
            # Catch ':latest' or unpinned major-only floating tags like '3-slim'
            if tag == "latest" or "." not in tag:
                uses_latest_tag = True

    runs_as_root = len(users) == 0 or users[-1].lower() in {"root", "0"}

    findings = []
    if uses_latest_tag:
        findings.append({
            "rule": "DOCKER_PINNED_TAG",
            "severity": "HIGH",
            "message": f"Base image '{base_images[0] if base_images else 'unknown'}' uses an unpinned/floating tag.",
        })
    if runs_as_root:
        findings.append({
            "rule": "DOCKER_NON_ROOT",
            "severity": "CRITICAL",
            "message": "Container defaults to root user (UID 0). Add a dedicated non-root USER.",
        })
    if not has_healthcheck:
        findings.append({
            "rule": "DOCKER_HEALTHCHECK",
            "severity": "MEDIUM",
            "message": "No HEALTHCHECK instruction found in Dockerfile.",
        })

    return {
        "base_images": base_images,
        "uses_latest_tag": uses_latest_tag,
        "runs_as_root": runs_as_root,
        "has_healthcheck": has_healthcheck,
        "findings": findings,
        "raw": content,
    }


def run_sast(app_dir: Path) -> dict[str, Any]:
    """Run AST-based Python SAST checks for unsafe execution and hardcoded secrets."""
    issues: list[dict[str, Any]] = []

    for py_file in sorted(app_dir.glob("*.py")):
        source = py_file.read_text(encoding="utf-8")
        try:
            tree = ast.parse(source, filename=py_file.name)
        except SyntaxError as exc:
            issues.append({
                "file": py_file.name,
                "line": exc.lineno or 1,
                "severity": "HIGH",
                "rule": "SYNTAX_ERROR",
                "message": str(exc),
            })
            continue

        for node in ast.walk(tree):
            if isinstance(node, ast.Call):
                func_name = ""
                if isinstance(node.func, ast.Name):
                    func_name = node.func.id
                elif isinstance(node.func, ast.Attribute):
                    func_name = node.func.attr
                if func_name in {"eval", "exec"}:
                    issues.append({
                        "file": py_file.name,
                        "line": node.lineno,
                        "severity": "HIGH",
                        "rule": "UNSAFE_CODE_EXEC",
                        "message": f"Unsafe '{func_name}()' call allows arbitrary code execution.",
                    })
                for kw in node.keywords:
                    if kw.arg == "shell" and isinstance(kw.value, ast.Constant) and kw.value.value is True:
                        issues.append({
                            "file": py_file.name,
                            "line": node.lineno,
                            "severity": "HIGH",
                            "rule": "SHELL_INJECTION_RISK",
                            "message": "subprocess call with shell=True risks command injection.",
                        })

            if isinstance(node, ast.Assign):
                for target in node.targets:
                    if isinstance(target, ast.Name) and SECRET_NAME_RE.search(target.id):
                        if isinstance(node.value, ast.Constant) and isinstance(node.value.value, str):
                            if len(node.value.value) >= 8:
                                issues.append({
                                    "file": py_file.name,
                                    "line": node.lineno,
                                    "severity": "HIGH",
                                    "rule": "HARDCODED_SECRET",
                                    "message": f"Hardcoded credential in variable '{target.id}'. Inject secrets via runtime env or secret manager.",
                                })

    high_count = sum(1 for item in issues if item["severity"] in {"HIGH", "CRITICAL"})
    return {
        "scanned_files": [p.name for p in sorted(app_dir.glob("*.py"))],
        "issue_count": len(issues),
        "high_severity_count": high_count,
        "issues": issues,
    }


def generate_sbom(app_dir: Path, image_tag: str, image_attrs: dict[str, Any] | None = None) -> dict[str, Any]:
    """Generate a CycloneDX 1.5 style SBOM from requirements.txt and built Docker image metadata."""
    components: list[dict[str, Any]] = []
    req_file = app_dir / "requirements.txt"
    if req_file.exists():
        for raw_line in req_file.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            if "==" in line:
                name, version = line.split("==", 1)
            else:
                name, version = line, "unpinned"
            components.append({
                "type": "library",
                "name": name.strip(),
                "version": version.strip(),
                "purl": f"pkg:pypi/{name.strip()}@{version.strip()}",
            })

    dockerfile = inspect_dockerfile(app_dir / "Dockerfile")
    for base in dockerfile["base_images"]:
        if ":" in base:
            b_name, b_ver = base.split(":", 1)
        else:
            b_name, b_ver = base, "latest"
        components.append({
            "type": "container",
            "name": b_name,
            "version": b_ver,
            "purl": f"pkg:oci/{b_name}@{b_ver}",
        })

    size_mb = 0.0
    image_id = "unbuilt"
    if image_attrs:
        size_mb = round(image_attrs.get("Size", 0) / (1024 * 1024), 1)
        image_id = str(image_attrs.get("Id", ""))[:19]

    return {
        "bomFormat": "CycloneDX",
        "specVersion": "1.5",
        "serialNumber": f"urn:uuid:{uuid.uuid4()}",
        "metadata": {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "component": {
                "type": "application",
                "name": image_tag,
                "imageId": image_id,
                "sizeMb": size_mb,
            },
        },
        "components": components,
    }


def load_app_manifest(app_dir: Path) -> dict[str, Any]:
    manifest_path = app_dir / "opstwin.json"
    if manifest_path.exists():
        return json.loads(manifest_path.read_text(encoding="utf-8"))
    return {
        "name": app_dir.name,
        "display_name": app_dir.name,
        "description": "",
        "resources": {"cpu_cores": 0.5, "memory_mb": 256, "replicas": 1},
    }
