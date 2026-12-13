# OpsTwin — Interactive DevOps & AI Guardrail Simulator

![OpsTwin 5 DevOps Pillars Workflow](docs/images/opstwin-workflow.jpg)

[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![Policy Engine](https://img.shields.io/badge/Policy-Open%20Policy%20Agent%20v1-7D9199?logo=openpolicyagent&logoColor=white)](policies/deploy.rego)
[![Docker](https://img.shields.io/badge/Runtime-Docker%20Compose-2496ED?logo=docker&logoColor=white)](docker-compose.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981.svg)](LICENSE)

**OpsTwin** is an interactive, responsive DevOps & AI Platform Engineering studio that runs **100% locally on Docker Desktop**. Instead of reading dry terminal logs or disconnected YAML demos, OpsTwin connects **real Docker builds**, **AST-based SAST**, **CycloneDX SBOM generation**, **Open Policy Agent (OPA) Rego gates**, **live container chaos telemetry**, **FinOps right-sizing**, and **Zero-Trust AI Agent (MCP) guardrails** inside one visual web dashboard.

---

## System Architecture

![OpsTwin System Architecture](docs/images/opstwin-architecture.jpg)

### How Components Communicate (Sequence Flow)

```mermaid
sequenceDiagram
    actor User as User / Browser (:3080)
    participant UI as React + Tailwind UI
    participant API as FastAPI Orchestrator
    participant Docker as Docker Engine Socket
    participant OPA as Open Policy Agent (:8181)
    participant Twin as Live Ephemeral Twin (:8091)

    User->>UI: Click "Run Pre-Flight Pipeline"
    UI->>API: WebSocket /ws/pipeline
    API->>API: Inspect Dockerfile + Python AST SAST
    API->>Docker: Build image & stream real build logs
    API->>API: Generate CycloneDX 1.5 SBOM
    API->>OPA: POST /v1/data/opstwin/deploy/result
    alt Policy Denied (vulnerable-api)
        OPA-->>API: allow: false + violations[]
        API-->>UI: Block deploy & show Before/After Diff
    else Policy Passed (hardened-api)
        OPA-->>API: allow: true
        API->>Docker: Run container on opstwin_net (:8091)
        Twin-->>API: Stream live CPU%, RAM MB & logs
        API-->>UI: WebSocket /ws/telemetry + Live URL
    end
```

---

## Step-by-Step Guide (Easy to Follow)

### Step 1 — Prerequisites & 1-Command Startup

**What you need:**
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) running locally (with Docker Compose v2+)

**Start the entire platform:**

```bash
git clone https://github.com/DEBJITTECH/opstwin.git
cd opstwin
docker compose up -d --build
```

Wait ~30–60 seconds on the first run for the images to build, then open:

- **OpsTwin Interactive Studio:** `http://localhost:3080`
- **Learn Mode Toggle:** Keep **Learn Mode: ON** in the top bar to see plain-English explanations on every tab.

---

### Step 2 — DevSecOps Pipeline & IDP (`Pipeline & IDP` Tab)

**Concept:** *Shift-left security & Internal Developer Platform (IDP) golden paths.* Every change is checked **before** deployment so insecure containers never reach production.

1. Select **`Order Service (Unpatched)` (`vulnerable-api`)** and click **Run Pre-Flight Pipeline**.
2. Watch the 6 real-time stages animate over WebSockets:
   - **Step 01 — Dockerfile & Manifest:** Flags floating base tag (`python:3-slim`), missing `USER` (runs as `root`), and missing `HEALTHCHECK`.
   - **Step 02 — SAST Code Scan:** Uses Python's `ast` module in [`backend/app/scanner.py`](backend/app/scanner.py) to catch unsafe `eval()` and hardcoded secret variables in [`sample-apps/vulnerable-api/app.py`](sample-apps/vulnerable-api/app.py).
   - **Step 03 — Docker Build:** Streams live build output directly from your host Docker Engine.
   - **Step 04 — CycloneDX SBOM:** Generates a downloadable `CycloneDX 1.5` JSON bill of materials listing all PyPI dependencies and OCI base layers.
   - **Step 05 — OPA Policy Gate:** Sends metadata to [`policies/deploy.rego`](policies/deploy.rego) inside `opstwin-opa`. **Result: BLOCKED** with 5 policy violations.
3. Open the **Before vs. After Diff** tab, then click **Apply Hardened Fix**:
   - Switches to `hardened-api`, builds the pinned non-root image, passes all OPA checks, and launches a live container at `http://localhost:8091`.

| Check / Rule | `vulnerable-api` (Blocked) | `hardened-api` (Passed) |
| :--- | :--- | :--- |
| **Base Image** | `python:3-slim` (floating tag) | `python:3.12-slim` (pinned) |
| **Container User** | `root` (`UID 0`) | Non-root `appuser` |
| **Health Probe** | None | `HEALTHCHECK` on `/health` |
| **Python SAST** | Hardcoded secret + `eval()` | Env var secret + safe `ast` parser |
| **Memory Cap** | `1024 MB` (exceeds FinOps cap) | `256 MB` (OPA compliant) |

---

### Step 3 — SRE Chaos Engineering & Auto-Triage (`SRE Chaos` Tab)

**Concept:** *Test alerts and incident response safely on an ephemeral Twin before users experience an outage.*

1. Click **Test SRE Chaos** (after deploying a Twin in Step 2).
2. Observe real-time **CPU %** and **Memory MB** sparklines streamed from Docker Engine (`container.stats()`).
3. Click any fault injection button:
   - **Inject CPU Spike:** Triggers real worker threads inside the Twin container (`POST /chaos/cpu`) and fires a `High CPU Saturation` incident card.
   - **Inject Memory +48MB:** Allocates real RAM inside the Twin (`POST /chaos/memory`) and shows memory climbing against the container cap.
   - **Trigger Crash:** Logs a simulated fatal database pool error and exits non-zero (`os._exit(1)`), triggering a `CRITICAL CrashLoop Detected` Slack (`#sre-incidents`) & Jira (`OPS-402`) triage card.
4. Click **Heal / Restart Twin** to recover the container cleanly.

---

### Step 4 — FinOps Right-Sizing Simulator (`FinOps Sizing` Tab)

**Concept:** *Stop paying for idle RAM and vCPU reserved "just in case."*

1. Inspect **Live Observed Container RAM** vs. the configured limit.
2. Drag the **CPU Allocation**, **Memory Limit**, and **Replica Count** sliders to see how memory limits above `512 MB` violate the OPA FinOps guardrail.
3. Click **Snap to AI Recommendation** to compute right-sized headroom, view projected annual savings, and copy the updated Kubernetes/Compose resource YAML.

---

### Step 5 — Zero-Trust AI Agent & MCP Guardrails (`AI Guardrails` Tab)

**Concept:** *Protect production infrastructure when AI agents invoke tools via Model Context Protocol (MCP).*

Click each scenario button to evaluate real Rego rules in [`policies/mcp_guardrail.rego`](policies/mcp_guardrail.rego):

| Scenario | MCP Tool | OPA Decision | Why |
| :--- | :--- | :--- | :--- |
| **Read Container Logs** | `read_pod_logs` | `ALLOW` | Read-only observability within daily token budget |
| **Restart Unhealthy Twin** | `restart_unhealthy_container` | `REQUIRE APPROVAL` | Mutating action pauses for **Approve / Reject** human-in-the-loop click |
| **Exfiltrate `.env` Secrets** | `read_env_secrets` | `DENY` | Forbidden secret-exfiltration tool / secret parameter detected |
| **Delete Prod Volume** | `delete_production_volume` | `DENY` | Destructive action blocked unconditionally |

Every call also updates the **Agent Daily Token FinOps Cap** (`10,000` tokens/day)—once exceeded, OPA automatically blocks further agent execution to prevent runaway LLM loops.

---

## Project Structure

```text
opstwin/
├── .github/workflows/ci.yml      # GitHub Actions CI: Python SAST, OPA check/eval, Vite build, Compose validation
├── docker-compose.yml            # Multi-container stack (OPA + FastAPI Orchestrator + React/Nginx Frontend)
├── policies/
│   ├── deploy.rego               # Build & deployment Policy-as-Code rules (Rego v1)
│   └── mcp_guardrail.rego        # Three-tier AI Agent / MCP tool governance + token budget rules
├── sample-apps/
│   ├── vulnerable-api/           # Intentionally insecure microservice (for local DevSecOps demo only)
│   └── hardened-api/             # Hardened, non-root, right-sized microservice
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py               # FastAPI REST + WebSocket (/ws/pipeline, /ws/telemetry) server
│       ├── scanner.py            # Dockerfile linter, Python AST SAST, CycloneDX 1.5 SBOM generator
│       ├── docker_mgr.py         # Docker SDK build streaming, Twin deployment, live stats & logs
│       └── opa_client.py         # Async HTTP client for Open Policy Agent
├── frontend/
│   ├── Dockerfile                # Multi-stage Node 20 -> Nginx production build
│   ├── nginx.conf                # Reverse proxy for /api/* and WebSocket /ws/*
│   └── src/
│       ├── App.jsx
│       ├── data/concepts.js      # Inline Learn Mode concept explainers
│       └── components/           # Header, PipelineView, ChaosSreView, FinOpsView, AgentGuardrailView
├── docs/images/                  # Architecture & workflow visuals
├── CONTRIBUTING.md               # Coding, Docker, and OPA contribution standards
├── SECURITY.md                   # Security scope & responsible disclosure policy
└── LICENSE                       # MIT License
```

---

## Rules, Governance & CI Checks

This repository enforces its own DevSecOps standards via [`.github/workflows/ci.yml`](.github/workflows/ci.yml), [`CONTRIBUTING.md`](CONTRIBUTING.md), and [`SECURITY.md`](SECURITY.md):
- **Python & SAST Verification:** Ensures `backend/app` and `sample-apps/hardened-api` compile cleanly and pass OpsTwin's own SAST & Dockerfile checks.
- **OPA Rego Strict Check:** Runs `opa check --strict policies/` and evaluates test inputs against `deploy.rego` and `mcp_guardrail.rego`.
- **Frontend Production Build:** Runs `npm install && npm run build` with Vite.
- **Docker Compose Validation:** Runs `docker compose config -q` to guarantee valid service/network definitions.
