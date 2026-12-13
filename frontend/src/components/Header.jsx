import {
  Activity,
  Bot,
  Coins,
  ExternalLink,
  GraduationCap,
  Layers,
  ShieldCheck,
} from "lucide-react";

const TABS = [
  { id: "pipeline", label: "Pipeline & IDP", icon: ShieldCheck, badge: "02 + 05" },
  { id: "chaos", label: "SRE Chaos", icon: Activity, badge: "03" },
  { id: "finops", label: "FinOps Sizing", icon: Coins, badge: "04" },
  { id: "mcp", label: "AI Guardrails", icon: Bot, badge: "01" },
];

export default function Header({
  activeTab,
  setActiveTab,
  learnMode,
  setLearnMode,
  telemetry,
}) {
  const isRunning = telemetry?.deployed && telemetry?.status === "running";
  const isCrashed = telemetry?.deployed && telemetry?.status === "exited";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Brand + Live Twin Status */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 shadow-lg shadow-sky-500/20">
              <Layers className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">OpsTwin</h1>
                <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                  Interactive Studio
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Real Docker Builds • OPA Policies • SRE Chaos • FinOps • MCP Guardrails
              </p>
            </div>
          </div>

          {/* Mobile controls */}
          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setLearnMode((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                learnMode
                  ? "border-sky-500/50 bg-sky-500/20 text-sky-200"
                  : "border-slate-700 bg-slate-900 text-slate-400"
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              Learn
            </button>
          </div>
        </div>

        {/* Navigation Pills */}
        <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? "bg-sky-500 text-slate-950 shadow-md shadow-sky-500/25"
                    : "bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                <span
                  className={`hidden rounded px-1.5 py-0.5 text-[10px] sm:inline ${
                    active ? "bg-slate-950/20 text-slate-950" : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Right Status & Learn Mode */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                isRunning
                  ? "animate-pulse bg-emerald-400"
                  : isCrashed
                    ? "bg-rose-500"
                    : "bg-slate-500"
              }`}
            />
            <span className="text-slate-300">
              Twin:{" "}
              <strong className="text-white">
                {isRunning
                  ? `${telemetry.app_name} (Up)`
                  : isCrashed
                    ? `${telemetry.app_name} (Crashed)`
                    : "Not deployed"}
              </strong>
            </span>
            {isRunning && telemetry?.live_url && (
              <a
                href={telemetry.live_url}
                target="_blank"
                rel="noreferrer"
                className="ml-1 inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                Open <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={() => setLearnMode((v) => !v)}
            title="Toggle inline DevOps concept explainers"
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              learnMode
                ? "border-sky-500/50 bg-sky-500/15 text-sky-300"
                : "border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            <GraduationCap className="h-4 w-4" />
            Learn Mode: {learnMode ? "ON" : "OFF"}
          </button>
        </div>
      </div>
    </header>
  );
}
