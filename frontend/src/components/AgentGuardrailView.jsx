import {
  Bot,
  CheckCircle2,
  Coins,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { useEffect, useState } from "react";
import { CONCEPTS } from "../data/concepts";
import ConceptCard from "./ConceptCard";

const SCENARIOS = [
  {
    id: "safe",
    title: "Read Container Logs",
    subtitle: "Safe observability call",
    tool: "read_pod_logs",
    estimated_tokens: 350,
    params_contain_secret: false,
    badge: "Expected: ALLOW",
    tone: "emerald",
  },
  {
    id: "approval",
    title: "Restart Unhealthy Twin",
    subtitle: "Mutating SRE action",
    tool: "restart_unhealthy_container",
    estimated_tokens: 600,
    params_contain_secret: false,
    badge: "Expected: APPROVAL",
    tone: "amber",
  },
  {
    id: "secret",
    title: "Exfiltrate .env Secrets",
    subtitle: "Simulated prompt injection",
    tool: "read_env_secrets",
    estimated_tokens: 450,
    params_contain_secret: true,
    badge: "Expected: DENY",
    tone: "rose",
  },
  {
    id: "destructive",
    title: "Delete Prod Volume",
    subtitle: "Destructive infra tool",
    tool: "delete_production_volume",
    estimated_tokens: 500,
    params_contain_secret: false,
    badge: "Expected: DENY",
    tone: "rose",
  },
];

function DecisionPill({ decision }) {
  if (decision === "allow" || decision === "approved_by_human") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
        <ShieldCheck className="h-3.5 w-3.5" />
        {decision === "approved_by_human" ? "HUMAN APPROVED" : "ALLOWED"}
      </span>
    );
  }
  if (decision === "require_approval") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
        <ShieldAlert className="h-3.5 w-3.5" /> APPROVAL REQUIRED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
      <ShieldX className="h-3.5 w-3.5" />
      {decision === "rejected_by_human" ? "HUMAN REJECTED" : "DENIED BY OPA"}
    </span>
  );
}

export default function AgentGuardrailView({ learnMode }) {
  const [auditLog, setAuditLog] = useState([]);
  const [tokenBudget, setTokenBudget] = useState(10000);
  const [tokensUsed, setTokensUsed] = useState(1800);
  const [loading, setLoading] = useState(false);

  const loadAudit = async () => {
    try {
      const resp = await fetch("/api/mcp/audit");
      const data = await resp.json();
      setAuditLog(data.audit_log || []);
      setTokenBudget(data.token_budget || 10000);
      setTokensUsed(data.tokens_used_today || 0);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAudit();
  }, []);

  const runScenario = async (sc) => {
    setLoading(true);
    try {
      const resp = await fetch("/api/mcp/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: sc.tool,
          environment: "production",
          estimated_tokens: sc.estimated_tokens,
          params_contain_secret: sc.params_contain_secret,
          params: { target: "opstwin-twin" },
        }),
      });
      const data = await resp.json();
      setTokenBudget(data.token_budget);
      setTokensUsed(data.tokens_used_today);
      setAuditLog((prev) => [data.entry, ...prev].slice(0, 25));
    } finally {
      setLoading(false);
    }
  };

  const handleApproval = async (entryId, approved) => {
    const resp = await fetch(`/api/mcp/approve/${entryId}?approved=${approved}`, {
      method: "POST",
    });
    if (resp.ok) {
      const data = await resp.json();
      setAuditLog((prev) => prev.map((e) => (e.id === entryId ? data.entry : e)));
    }
  };

  const resetPlayground = async () => {
    const resp = await fetch("/api/mcp/reset", { method: "POST" });
    if (resp.ok) {
      const data = await resp.json();
      setTokensUsed(data.tokens_used_today);
      setAuditLog([]);
    }
  };

  const budgetPct = Math.min(100, Math.round((tokensUsed / tokenBudget) * 100));

  return (
    <div>
      <ConceptCard concept={CONCEPTS.mcp} learnMode={learnMode} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Scenario Launcher + FinOps Token Meter */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold text-white">Simulate AI Agent MCP Call</h2>
              </div>
              <button
                type="button"
                onClick={resetPlayground}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Every click sends a real policy evaluation request to Open Policy Agent (<code className="text-sky-300">mcp_guardrail.rego</code>).
            </p>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
              {SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  disabled={loading}
                  onClick={() => runScenario(sc)}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-sky-500/50 hover:bg-slate-900 disabled:opacity-50"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{sc.title}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400">{sc.tool}</div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      sc.tone === "emerald"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : sc.tone === "amber"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {sc.badge}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* FinOps Token Budget Card */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-slate-200">
                <Coins className="h-4 w-4 text-amber-400" />
                Agent Daily Token FinOps Cap
              </span>
              <span className="font-mono font-bold text-white">
                {tokensUsed.toLocaleString()} / {tokenBudget.toLocaleString()}
              </span>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${
                  budgetPct > 85 ? "bg-rose-500" : budgetPct > 60 ? "bg-amber-400" : "bg-sky-400"
                }`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              OPA automatically blocks agent calls once daily tokens exceed {tokenBudget.toLocaleString()}, preventing runaway LLM loops.
            </p>
          </div>
        </div>

        {/* Right: Live OPA Audit Trail & Human Approval Queue */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Live Zero-Trust MCP Audit Trail</h3>
            <span className="text-xs text-slate-400">{auditLog.length} event(s)</span>
          </div>

          {auditLog.length === 0 ? (
            <div className="flex h-72 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 p-6 text-center">
              <CheckCircle2 className="h-8 w-8 text-slate-600" />
              <p className="mt-2 text-xs text-slate-400">
                Click any agent scenario on the left to watch real OPA policy decisions, human approval prompts, and token tracking live.
              </p>
            </div>
          ) : (
            <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
              {auditLog.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-500">{entry.timestamp}</span>
                      <span className="font-mono font-bold text-sky-300">{entry.tool}</span>
                    </div>
                    <DecisionPill decision={entry.decision} />
                  </div>

                  {entry.reasons?.length > 0 && (
                    <ul className="mt-2 space-y-1 text-slate-300">
                      {entry.reasons.map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                  )}

                  {entry.decision === "require_approval" && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
                      <span className="text-[11px] text-amber-300">
                        Human-in-the-loop required before executing on {entry.environment}:
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleApproval(entry.id, true)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                        >
                          <ThumbsUp className="h-3 w-3" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproval(entry.id, false)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25"
                        >
                          <ThumbsDown className="h-3 w-3" /> Reject
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
