import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  FileCode2,
  Loader2,
  Package,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CONCEPTS } from "../data/concepts";
import ConceptCard from "./ConceptCard";

const STAGES = [
  { id: "inspect", label: "Dockerfile & Manifest" },
  { id: "sast", label: "SAST Code Scan" },
  { id: "build", label: "Docker Build" },
  { id: "sbom", label: "CycloneDX SBOM" },
  { id: "opa", label: "OPA Policy Gate" },
  { id: "deploy", label: "Live Twin URL" },
];

function StatusBadge({ status }) {
  if (status === "running") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
        <Loader2 className="h-3 w-3 animate-spin" /> Running
      </span>
    );
  }
  if (status === "passed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
        <CheckCircle2 className="h-3 w-3" /> Passed
      </span>
    );
  }
  if (status === "warning") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
        <AlertTriangle className="h-3 w-3" /> Warning
      </span>
    );
  }
  if (status === "failed" || status === "blocked") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
        <XCircle className="h-3 w-3" /> {status === "blocked" ? "Blocked" : "Failed"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-400">
      Pending
    </span>
  );
}

export default function PipelineView({ learnMode, onGoToChaos }) {
  const [apps, setApps] = useState([]);
  const [diffData, setDiffData] = useState(null);
  const [selectedApp, setSelectedApp] = useState("vulnerable-api");
  const [forceDeploy, setForceDeploy] = useState(false);
  const [running, setRunning] = useState(false);
  const [stages, setStages] = useState({});
  const [buildLogs, setBuildLogs] = useState([]);
  const [detailTab, setDetailTab] = useState("findings");
  const [pipelineResult, setPipelineResult] = useState(null);

  const wsRef = useRef(null);
  const logBoxRef = useRef(null);

  useEffect(() => {
    fetch("/api/apps")
      .then((r) => r.json())
      .then((d) => setApps(d.apps || []))
      .catch(() => {});
    fetch("/api/apps/diff")
      .then((r) => r.json())
      .then((d) => setDiffData(d))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [buildLogs]);

  const runPipeline = (overrideAppName = null, overrideForce = null) => {
    const targetApp = overrideAppName || selectedApp;
    const force = overrideForce !== null ? overrideForce : forceDeploy;
    if (overrideAppName) setSelectedApp(overrideAppName);

    setRunning(true);
    setStages({});
    setBuildLogs([]);
    setPipelineResult(null);

    if (wsRef.current) {
      wsRef.current.close();
    }

    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${window.location.host}/ws/pipeline`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ app_name: targetApp, force_deploy: force }));
    };

    ws.onmessage = (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.type === "stage") {
        setStages((prev) => ({
          ...prev,
          [msg.stage]: {
            status: msg.status,
            data: msg.data,
            manifest: msg.manifest,
            message: msg.message,
          },
        }));
      } else if (msg.type === "build_log") {
        setBuildLogs((prev) => [...prev.slice(-120), msg.line]);
      } else if (msg.type === "pipeline_complete") {
        setRunning(false);
        setPipelineResult(msg);
      } else if (msg.type === "error") {
        setRunning(false);
        setBuildLogs((prev) => [...prev, `[ERROR] ${msg.message}`]);
      }
    };

    ws.onerror = () => {
      setRunning(false);
      setBuildLogs((prev) => [...prev, "[ERROR] WebSocket connection failed."]);
    };
  };

  const downloadSbom = () => {
    const sbom = stages.sbom?.data;
    if (!sbom) return;
    const blob = new Blob([JSON.stringify(sbom, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedApp}-sbom-cyclonedx.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const opaData = stages.opa?.data;
  const sastData = stages.sast?.data;
  const inspectData = stages.inspect?.data;
  const sbomData = stages.sbom?.data;
  const deployData = stages.deploy?.data;
  const activeAppObj = apps.find((a) => a.name === selectedApp);

  return (
    <div>
      <ConceptCard concept={CONCEPTS.pipeline} learnMode={learnMode} />

      {/* Top Action Bar */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Sample App Selector */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">1. Choose a Sample Microservice</h2>
            <span className="text-xs text-slate-400">Real Python + FastAPI Docker builds</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {apps.map((app) => {
              const isSelected = selectedApp === app.name;
              const isHardened = app.name.includes("hardened");
              return (
                <button
                  key={app.name}
                  type="button"
                  onClick={() => setSelectedApp(app.name)}
                  className={`rounded-xl border p-3.5 text-left transition ${
                    isSelected
                      ? isHardened
                        ? "border-emerald-500 bg-emerald-500/10 shadow-lg shadow-emerald-500/10"
                        : "border-rose-500 bg-rose-500/10 shadow-lg shadow-rose-500/10"
                      : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">
                      {app.manifest?.display_name || app.name}
                    </span>
                    {isHardened ? (
                      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    {app.manifest?.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Run Controls */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-5">
          <div>
            <h2 className="text-sm font-semibold text-white">2. Execute Pre-Flight Twin</h2>
            <p className="mt-1 text-xs text-slate-400">
              Runs AST SAST, Dockerfile audit, real Docker image build, CycloneDX SBOM, and OPA policy gate.
            </p>
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={forceDeploy}
                onChange={(e) => setForceDeploy(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-sky-500 focus:ring-sky-500"
              />
              Override OPA block (still deploy Twin to test Chaos)
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() => runPipeline()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {running ? "Running Pipeline..." : "Run Pre-Flight Pipeline"}
            </button>

            {selectedApp === "vulnerable-api" && (
              <button
                type="button"
                disabled={running}
                onClick={() => runPipeline("hardened-api", false)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                Apply Hardened Fix
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 6-Stage Animated Stepper */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {STAGES.map((stage, idx) => {
          const st = stages[stage.id];
          const status = st?.status || "pending";
          return (
            <div
              key={stage.id}
              className={`rounded-2xl border p-3.5 transition-all ${
                status === "running"
                  ? "border-sky-500/60 bg-sky-950/30"
                  : status === "passed"
                    ? "border-emerald-500/40 bg-emerald-950/20"
                    : status === "failed" || status === "blocked"
                      ? "border-rose-500/40 bg-rose-950/20"
                      : status === "warning"
                        ? "border-amber-500/40 bg-amber-950/20"
                        : "border-slate-800 bg-slate-900/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-400">STEP 0{idx + 1}</span>
                <StatusBadge status={status} />
              </div>
              <div className="mt-2 text-sm font-semibold text-white">{stage.label}</div>
              {stage.id === "build" && st?.data?.size_mb && (
                <div className="mt-1 text-xs text-slate-400">Image: {st.data.size_mb} MB</div>
              )}
              {stage.id === "sbom" && st?.data?.components && (
                <div className="mt-1 text-xs text-slate-400">
                  {st.data.components.length} components
                </div>
              )}
              {stage.id === "opa" && st?.data && (
                <div className="mt-1 text-xs text-slate-400">
                  {st.data.violation_count} policy violation(s)
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Twin Result Banner */}
      {stages.deploy && (
        <div
          className={`mt-5 flex flex-col justify-between gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center ${
            stages.deploy.status === "blocked"
              ? "border-rose-500/40 bg-rose-950/25"
              : "border-emerald-500/40 bg-emerald-950/25"
          }`}
        >
          <div>
            {stages.deploy.status === "blocked" ? (
              <>
                <h3 className="text-sm font-bold text-rose-300">
                  Deployment Blocked by OPA Policy Gate
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  {deployData?.reason} Click <strong>Apply Hardened Fix</strong> to remediate all violations automatically.
                </p>
              </>
            ) : (
              <>
                <h3 className="text-sm font-bold text-emerald-300">
                  Live Ephemeral Twin Running ({deployData?.app_name})
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  Container <code className="rounded bg-slate-900 px-1.5 py-0.5">{deployData?.container_id}</code> is live with a {deployData?.memory_limit_mb} MB memory cap.
                </p>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {stages.deploy.status === "blocked" ? (
              <button
                type="button"
                onClick={() => runPipeline("hardened-api", false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Sparkles className="h-4 w-4" /> Apply Hardened Fix & Deploy
              </button>
            ) : (
              <>
                <a
                  href={deployData?.live_url || "http://localhost:8091"}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  Open Live App <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={onGoToChaos}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Test SRE Chaos <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Lower Split: Build Logs + Interactive Inspector */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Real Docker Build Log Terminal */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">Live Docker Build Stream</h3>
            </div>
            <span className="text-[11px] text-slate-400">{buildLogs.length} lines</span>
          </div>
          <div
            ref={logBoxRef}
            className="h-72 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-300"
          >
            {buildLogs.length === 0 ? (
              <span className="text-slate-500">
                Click "Run Pre-Flight Pipeline" to watch real Docker Engine build output here...
              </span>
            ) : (
              buildLogs.map((line, i) => (
                <div key={i} className="whitespace-pre-wrap break-all">
                  <span className="mr-2 select-none text-slate-600">{String(i + 1).padStart(2, "0")}</span>
                  {line}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Findings / SBOM / Diff / Source */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-7">
          <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-800 pb-3">
            {[
              { id: "findings", label: "Security & OPA Findings", icon: ShieldAlert },
              { id: "sbom", label: "SBOM Components", icon: Package },
              { id: "diff", label: "Before vs. After Diff", icon: Code2 },
              { id: "dockerfile", label: "Dockerfile", icon: FileCode2 },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDetailTab(t.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    detailTab === t.id
                      ? "bg-slate-800 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {detailTab === "findings" && (
            <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
              {!opaData && !sastData && !inspectData ? (
                <p className="text-xs text-slate-400">
                  Run the pipeline to inspect real SAST, Dockerfile, and OPA policy evaluations.
                </p>
              ) : (
                <>
                  {opaData?.violations?.length > 0 && (
                    <div>
                      <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-rose-400">
                        OPA Policy Gate Violations ({opaData.violations.length})
                      </h4>
                      <div className="space-y-2">
                        {opaData.violations.map((v, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-rose-300">{v.rule}</span>
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                                {v.severity}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-300">{v.message}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {sastData?.issues?.length > 0 && (
                    <div>
                      <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                        Python AST SAST Issues ({sastData.issues.length})
                      </h4>
                      <div className="space-y-2">
                        {sastData.issues.map((issue, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-amber-300">
                                {issue.file}:{issue.line} — {issue.rule}
                              </span>
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                {issue.severity}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-300">{issue.message}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {opaData?.allow && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4 text-xs text-emerald-200">
                      <strong>All OPA & SAST gates passed!</strong> No hardcoded secrets, unsafe execution, root user, or unpinned image tags detected.
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {detailTab === "sbom" && (
            <div className="max-h-72 space-y-3 overflow-y-auto">
              {!sbomData ? (
                <p className="text-xs text-slate-400">Run the pipeline to generate a CycloneDX 1.5 SBOM.</p>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-300">
                      Format: <strong>{sbomData.bomFormat} {sbomData.specVersion}</strong> •{" "}
                      {sbomData.components.length} components
                    </span>
                    <button
                      type="button"
                      onClick={downloadSbom}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-700"
                    >
                      <Download className="h-3.5 w-3.5" /> Export JSON
                    </button>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-950 text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Component</th>
                          <th className="px-3 py-2">Version</th>
                          <th className="px-3 py-2">Type</th>
                          <th className="px-3 py-2 hidden sm:table-cell">PURL</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 bg-slate-900/40">
                        {sbomData.components.map((c, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 font-semibold text-white">{c.name}</td>
                            <td className="px-3 py-2 font-mono text-sky-300">{c.version}</td>
                            <td className="px-3 py-2 text-slate-400">{c.type}</td>
                            <td className="px-3 py-2 hidden font-mono text-[11px] text-slate-500 sm:table-cell">
                              {c.purl}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {detailTab === "diff" && diffData && (
            <div className="max-h-72 space-y-3 overflow-y-auto">
              <ul className="space-y-1.5 text-xs text-emerald-300">
                {diffData.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-[11px] font-bold uppercase text-rose-400">
                    Before (vulnerable-api)
                  </div>
                  <pre className="overflow-x-auto rounded-xl border border-rose-500/20 bg-slate-950 p-2.5 text-[11px] text-slate-300">
                    {diffData.vulnerable.dockerfile}
                  </pre>
                </div>
                <div>
                  <div className="mb-1 text-[11px] font-bold uppercase text-emerald-400">
                    After (hardened-api)
                  </div>
                  <pre className="overflow-x-auto rounded-xl border border-emerald-500/20 bg-slate-950 p-2.5 text-[11px] text-slate-300">
                    {diffData.hardened.dockerfile}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {detailTab === "dockerfile" && (
            <pre className="max-h-72 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-300">
              {activeAppObj?.dockerfile || "Loading..."}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
