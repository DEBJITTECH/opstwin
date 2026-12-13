# Security Policy

## Scope & Educational Sample Apps

OpsTwin includes an intentionally insecure sample microservice under `sample-apps/vulnerable-api/` for **local DevSecOps training and demonstration only**.

- `vulnerable-api` intentionally contains anti-patterns (floating base tag, root `USER`, missing `HEALTHCHECK`, unsafe `eval()`, and a dummy placeholder secret string) so the OpsTwin SAST and OPA gates can demonstrate blocking non-compliant deployments.
- Never deploy `sample-apps/vulnerable-api/` to a public network or production cluster.

## Supported Practices in Core Services

- **Policy Enforcement:** All deployment and AI Agent MCP decisions are evaluated by Open Policy Agent (`policies/deploy.rego`, `policies/mcp_guardrail.rego`).
- **Local-Only Docker Socket:** `opstwin-orchestrator` mounts `/var/run/docker.sock` solely for local Docker Desktop simulation. Do not expose the orchestrator API (`8000`) publicly without authentication and mTLS/RBAC.

## Reporting a Vulnerability

If you discover a security vulnerability in `backend/`, `frontend/`, or `policies/`, please open a private security advisory on GitHub rather than filing a public issue with exploit details.
