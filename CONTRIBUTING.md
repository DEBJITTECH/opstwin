# Contributing to OpsTwin

Thank you for contributing to **OpsTwin**! To keep the simulator safe, reproducible, and beginner-friendly, please follow these repository standards:

## Repository Rules & Standards

1. **Dockerfiles (`backend/`, `frontend/`, `sample-apps/hardened-api/`)**
   - Always pin explicit image tags (no `:latest` or floating tags).
   - Include a `HEALTHCHECK` instruction.
   - Keep production/hardened workloads running as a non-root `USER`.
2. **OPA Rego Policies (`policies/`)**
   - All `.rego` files must use `import rego.v1` and pass `opa check policies/`.
   - Include clear, human-readable `message` / `reasons` fields so beginners understand *why* a rule fired.
3. **Code Quality & Security**
   - Never commit real API keys, tokens, or `.env` files.
   - Run the CI checks locally before opening a PR:
     - `python -m compileall backend/app sample-apps/hardened-api`
     - `cd frontend && npm ci && npm run build`
     - `docker compose config`

## Pull Request Checklist

- [ ] Code builds cleanly with `docker compose up -d --build`
- [ ] Frontend responsive layout verified on desktop and mobile widths
- [ ] New DevOps features include a plain-English explainer entry in `frontend/src/data/concepts.js`
- [ ] GitHub Actions CI passes without warnings or errors
