import {
  Activity,
  AlertOctagon,
  Cpu,
  Flame,
  HardDrive,
  RefreshCw,
  Skull,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import { CONCEPTS } from "../data/concepts";
import ConceptCard from "./ConceptCard";

function Sparkline({ points, color = "#38bdf8", maxValue = 100 }) {
  const width = 320;
  const height = 84;
  if (!points || points.length < 2) {
    return (
      <div className="flex h-[84px] items-center justify-center text-xs text-slate-500">
        Collecting live container samples...
      </div>
    );
  }
  const safeMax = Math.max(maxValue, ...points, 1);
  const coords = points.map((val, idx) => {
    const x = (idx / (points.length - 1)) * width;
    const y = height - (Math.min(val, safeMax) / safeMax) * (height - 10) - 4;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const pathD = `M ${coords.join(" L ")}`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-[84px] w-full overflow-visible">
      <path d={pathD} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function ChaosSreView({ learnMode, telemetry, history, onGoToPipeline }) {
  const [busyAction, setBusyAction] = useState(null);
  const [feedback, setFeedback] = useState("");

  const triggerChaos = async (action) => {
    setBusyAction(action);
    setFeedback("");
    try {
      const resp = await fetch(`/api/twin/chaos/${action}`, { method: "POST" });
      const data = await resp.json();
      if (!resp.ok) {
        setFeedback(data.detail || "Chaos request failed.");
      } else {
        setFeedback(`Triggered '${action}' on live Twin container.`);
      }
    } catch (err) {
      setFeedback(`Error: ${err.message}`);
    } finally {
      setBusyAction(null);
    }
  };

  const isDeployed = Boolean(telemetry?.deployed);
  const isRunning = telemetry?.status === "running";
  const incidents = telemetry?.incidents || [];
  const cpuSeries = history.map((h) => h.cpu);
  const memSeries = history.map((h) => h.mem);

  return (
    <div>
      <ConceptCard concept={CONCEPTS.chaos} learnMode={learnMode} />

      {!isDeployed ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <Activity className="mx-auto h-10 w-10 text-sky-400" />
          <h2 className="mt-3 text-lg font-bold text-white">No Live Twin Container Deployed Yet</h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            Deploy either sample microservice from the <strong>Pipeline & IDP</strong> tab first so you can inject real CPU, memory, and crash chaos into a live Docker container.
          </p>
          <button
            type="button"
            onClick={onGoToPipeline}
            className="mt-4 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
          >
            Go to Pipeline & Deploy Twin
          </button>
        </div>
      ) : (
        <>
          {/* Chaos Controls */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      isRunning ? "animate-pulse bg-emerald-400" : "bg-rose-500"
                    }`}
                  />
                  <h2 className="text-sm font-bold text-white">
                    Target Twin: {telemetry.app_name} ({telemetry.status})
                  </h2>
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                    {telemetry.container_id}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Click a fault below to stress the running container and observe real-time metrics + auto-triaged SRE alerts.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!isRunning || busyAction !== null}
                  onClick={() => triggerChaos("cpu")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-40"
                >
                  <Flame className="h-4 w-4" /> Inject CPU Spike
                </button>
                <button
                  type="button"
                  disabled={!isRunning || busyAction !== null}
                  onClick={() => triggerChaos("memory")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3.5 py-2 text-xs font-bold text-purple-300 hover:bg-purple-500/25 disabled:opacity-40"
                >
                  <HardDrive className="h-4 w-4" /> Inject Memory +48MB
                </button>
                <button
                  type="button"
                  disabled={!isRunning || busyAction !== null}
                  onClick={() => triggerChaos("crash")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/25 disabled:opacity-40"
                >
                  <Skull className="h-4 w-4" /> Trigger Crash
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => triggerChaos("restart")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                >
                  <RefreshCw className={`h-4 w-4 ${busyAction === "restart" ? "animate-spin" : ""}`} />
                  Heal / Restart Twin
                </button>
              </div>
            </div>
            {feedback && <p className="mt-2 text-xs text-sky-300">{feedback}</p>}
          </div>

          {/* Live Telemetry Sparklines */}
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                  <Cpu className="h-4 w-4 text-sky-400" />
                  Live CPU Utilization
                </div>
                <span className="font-mono text-lg font-bold text-white">
                  {telemetry.cpu_percent?.toFixed(1)}%
                </span>
              </div>
              <div className="mt-3 rounded-xl border border-slate-800/80 bg-slate-950/70 p-2">
                <Sparkline points={cpuSeries} color="#38bdf8" maxValue={120} />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                  <HardDrive className="h-4 w-4 text-purple-400" />
                  Live Memory Footprint
                </div>
                <span className="font-mono text-lg font-bold text-white">
                  {telemetry.memory_mb?.toFixed(1)} MB
                  <span className="ml-1 text-xs font-normal text-slate-400">
                    / {telemetry.memory_limit_mb?.toFixed(0)} MB cap
                  </span>
                </span>
              </div>
              <div className="mt-3 rounded-xl border border-slate-800/80 bg-slate-950/70 p-2">
                <Sparkline
                  points={memSeries}
                  color="#c084fc"
                  maxValue={Math.max(128, telemetry.memory_limit_mb || 256)}
                />
              </div>
            </div>
          </div>

          {/* Incidents & Live Logs */}
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-6">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertOctagon className="h-4 w-4 text-rose-400" />
                  <h3 className="text-sm font-semibold text-white">Autonomous SRE Incident Feed</h3>
                </div>
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                  {incidents.length} active
                </span>
              </div>

              {incidents.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-4 text-xs text-emerald-300">
                  All SLOs healthy. Inject a CPU spike, memory pressure, or crash above to watch automated incident correlation & Slack/Jira triage cards appear here.
                </div>
              ) : (
                <div className="space-y-3">
                  {incidents.map((inc) => (
                    <div
                      key={inc.id}
                      className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-rose-300">{inc.title}</span>
                        <div className="flex gap-1.5">
                          <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                            Slack: {inc.slack_channel}
                          </span>
                          <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                            Jira: {inc.jira_key}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1.5 text-slate-200">{inc.summary}</p>
                      <div className="mt-2 rounded-lg bg-slate-950/70 p-2.5 text-slate-300">
                        <div>
                          <strong className="text-sky-300">AI Root Cause:</strong> {inc.root_cause}
                        </div>
                        <div className="mt-1">
                          <strong className="text-emerald-300">Remediation:</strong> {inc.remediation}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-6">
              <div className="mb-3 flex items-center gap-2">
                <Terminal className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-white">Live Container Logs</h3>
              </div>
              <div className="h-64 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-300">
                {telemetry.logs?.length ? (
                  telemetry.logs.map((line, idx) => (
                    <div key={idx} className="whitespace-pre-wrap break-all">
                      {line}
                    </div>
                  ))
                ) : (
                  <span className="text-slate-500">Waiting for container logs...</span>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
