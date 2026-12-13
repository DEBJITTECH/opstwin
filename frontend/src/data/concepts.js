export const CONCEPTS = {
  pipeline: {
    title: "How a Pre-Flight DevSecOps Twin Works",
    summary:
      "Instead of discovering security flaws or broken configs in production, every code change runs through automated static checks, builds a real container, creates a Software Bill of Materials (SBOM), passes Policy-as-Code rules, and boots an isolated Twin.",
    items: [
      {
        label: "SAST & Dockerfile Lint",
        text: "Scans source code AST and container recipes before building so hardcoded secrets, eval(), or root users are caught in seconds.",
      },
      {
        label: "CycloneDX SBOM",
        text: "Lists every Python package and base OS image inside your container so security teams can instantly check exposure when a new CVE drops.",
      },
      {
        label: "OPA Policy Gate",
        text: "Open Policy Agent evaluates Rego rules against build metadata and blocks non-compliant deployments before they ever touch production.",
      },
    ],
  },
  chaos: {
    title: "SRE Observability, Chaos Engineering & Auto-Triage",
    summary:
      "Waiting for real outages to test alerts is risky. Chaos Engineering intentionally injects controlled CPU, memory, or crash faults into a safe Twin so you can verify alerts, telemetry, and automated root-cause playbooks.",
    items: [
      {
        label: "Live Docker Telemetry",
        text: "Streams real CPU % and Memory MB directly from the Docker Engine API—no fake static charts.",
      },
      {
        label: "Automated Incident Correlation",
        text: "When a container exits non-zero or spikes CPU/RAM, the SRE engine correlates container logs with metrics to draft Slack & Jira triage reports.",
      },
    ],
  },
  finops: {
    title: "FinOps Right-Sizing & Cost Governance",
    summary:
      "Most Kubernetes & container workloads are over-provisioned by 2x–4x 'just in case.' Right-sizing compares actual memory/CPU usage against requested limits to cut cloud waste without hurting reliability.",
    items: [
      {
        label: "Request vs. Actual",
        text: "If an app reserves 1024 MB RAM but peaks at ~60 MB, you pay for idle capacity. Setting 256 MB leaves safe headroom while cutting waste.",
      },
      {
        label: "Policy-Backed Guardrails",
        text: "OPA enforces FinOps memory caps in CI/CD so oversized configs get flagged before deployment.",
      },
    ],
  },
  mcp: {
    title: "Zero-Trust Control Plane for AI Agents (MCP)",
    summary:
      "AI SRE/DevOps agents call infrastructure tools via MCP (Model Context Protocol). Without a policy gateway, a hallucinated prompt or prompt injection could delete volumes or leak secrets.",
    items: [
      {
        label: "Three-Tier Guardrails",
        text: "Read-only observability tools auto-ALLOW; mutating actions REQUIRE HUMAN APPROVAL; secret exfiltration or destructive deletes are strictly DENIED by OPA.",
      },
      {
        label: "Token FinOps Budget",
        text: "Tracks daily agent token consumption and blocks runaway retry loops once the budget ceiling is reached.",
      },
    ],
  },
};
