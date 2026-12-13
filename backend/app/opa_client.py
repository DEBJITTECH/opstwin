import os
from typing import Any
import httpx

OPA_URL = os.getenv("OPA_URL", "http://opa:8181")


async def evaluate_deploy_policy(payload: dict[str, Any]) -> dict[str, Any]:
    """Evaluate deployment metadata against OPA deploy.rego."""
    url = f"{OPA_URL}/v1/data/opstwin/deploy/result"
    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.post(url, json={"input": payload})
        resp.raise_for_status()
        data = resp.json()
        return data.get("result", {"allow": False, "violation_count": 1, "violations": []})


async def evaluate_mcp_policy(payload: dict[str, Any]) -> dict[str, Any]:
    """Evaluate an AI agent MCP tool call against OPA mcp_guardrail.rego."""
    url = f"{OPA_URL}/v1/data/opstwin/mcp/result"
    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.post(url, json={"input": payload})
        resp.raise_for_status()
        data = resp.json()
        return data.get("result", {"decision": "deny", "reasons": ["No policy result returned."]})
