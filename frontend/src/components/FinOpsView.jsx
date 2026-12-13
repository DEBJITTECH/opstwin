import { Check, Coins, Copy, Sliders, Sparkles } from "lucide-react";
import { useState } from "react";
import { CONCEPTS } from "../data/concepts";
import ConceptCard from "./ConceptCard";

function calcMonthlyCost(cpuCores, memoryMb, replicas) {
  // Transparent Fargate/EKS-style unit pricing for educational simulation
  const cpuCost = cpuCores * 29.0;
  const memCost = (memoryMb / 1024) * 3.5;
  return (cpuCost + memCost) * replicas;
}

export default function FinOpsView({ learnMode, telemetry }) {
  const [cpuCores, setCpuCores] = useState(0.25);
  const [memoryMb, setMemoryMb] = useState(256);
  const [replicas, setReplicas] = useState(2);
  const [copied, setCopied] = useState(false);

  const liveMem = telemetry?.deployed && telemetry?.memory_mb > 0 ? telemetry.memory_mb : 42.0;
  const isLiveTelemetry = Boolean(telemetry?.deployed && telemetry?.memory_mb > 0);

  const baselineCost = calcMonthlyCost(1.0, 1024, replicas);
  const tunedCost = calcMonthlyCost(cpuCores, memoryMb, replicas);
  const monthlySavings = Math.max(0, baselineCost - tunedCost);
  const savingsPct = baselineCost > 0 ? Math.round((monthlySavings / baselineCost) * 100) : 0;

  const yamlPatch = `resources:
  requests:
    cpu: "${Math.round(cpuCores * 500)}m"
    memory: "${Math.max(128, Math.round(memoryMb * 0.5))}Mi"
  limits:
    cpu: "${Math.round(cpuCores * 1000)}m"
    memory: "${memoryMb}Mi"
replicas: ${replicas}`;

  const copyYaml = () => {
    navigator.clipboard.writeText(yamlPatch);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const applyRecommended = () => {
    const recMem = Math.min(512, Math.max(256, Math.ceil((liveMem * 3) / 64) * 64));
    setCpuCores(0.25);
    setMemoryMb(recMem);
  };

  return (
    <div>
      <ConceptCard concept={CONCEPTS.finops} learnMode={learnMode} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Interactive Sliders */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-bold text-white">Interactive Right-Sizing Simulator</h2>
            </div>
            <button
              type="button"
              onClick={applyRecommended}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" /> Snap to AI Recommendation
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">
                {isLiveTelemetry ? "Live Observed Container RAM:" : "Reference Microservice RAM:"}
              </span>
              <span className="font-mono font-bold text-sky-300">{liveMem.toFixed(1)} MB</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${
                  liveMem / memoryMb > 0.75 ? "bg-rose-500" : "bg-emerald-400"
                }`}
                style={{ width: `${Math.min(100, (liveMem / memoryMb) * 100)}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
              <span>Headroom: {Math.max(0, memoryMb - liveMem).toFixed(0)} MB free</span>
              <span>Limit: {memoryMb} MB</span>
            </div>
          </div>

          <div className="mt-5 space-y-5">
            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="font-semibold text-slate-200">CPU Allocation per Pod</span>
                <span className="font-mono font-bold text-sky-300">{cpuCores.toFixed(2)} vCPU</span>
              </div>
              <input
                type="range"
                min="0.25"
                max="2.0"
                step="0.25"
                value={cpuCores}
                onChange={(e) => setCpuCores(parseFloat(e.target.value))}
                className="w-full accent-sky-500"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="font-semibold text-slate-200">Memory Limit per Pod</span>
                <span
                  className={`font-mono font-bold ${
                    memoryMb > 512 ? "text-amber-300" : "text-emerald-300"
                  }`}
                >
                  {memoryMb} MB {memoryMb > 512 ? "(Exceeds 512 MB OPA FinOps Cap)" : "(OPA Compliant)"}
                </span>
              </div>
              <input
                type="range"
                min="128"
                max="2048"
                step="64"
                value={memoryMb}
                onChange={(e) => setMemoryMb(parseInt(e.target.value, 10))}
                className="w-full accent-sky-500"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="font-semibold text-slate-200">Replica Count</span>
                <span className="font-mono font-bold text-white">{replicas} pods</span>
              </div>
              <input
                type="range"
                min="1"
                max="10"
                step="1"
                value={replicas}
                onChange={(e) => setReplicas(parseInt(e.target.value, 10))}
                className="w-full accent-sky-500"
              />
            </div>
          </div>
        </div>

        {/* Right: Savings Scorecard & Patch */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <Coins className="h-4 w-4" /> Estimated Cloud Cost Impact
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="text-[11px] text-slate-400">Unpatched Baseline</div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-300 line-through">
                  ${baselineCost.toFixed(2)}/mo
                </div>
              </div>
              <div className="rounded-xl border border-emerald-500/40 bg-slate-950/70 p-3">
                <div className="text-[11px] text-emerald-300">Right-Sized Estimate</div>
                <div className="mt-1 font-mono text-xl font-bold text-white">
                  ${tunedCost.toFixed(2)}/mo
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-emerald-500/15 px-4 py-3">
              <div>
                <div className="text-xs text-emerald-200">Projected Annual Savings</div>
                <div className="font-mono text-2xl font-extrabold text-emerald-300">
                  ${(monthlySavings * 12).toFixed(0)}/yr
                </div>
              </div>
              <span className="rounded-full bg-emerald-500 px-3 py-1 text-sm font-extrabold text-slate-950">
                -{savingsPct}%
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Generated Kubernetes / Compose Spec
              </h3>
              <button
                type="button"
                onClick={copyYaml}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-700"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy YAML"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-sky-300">
              {yamlPatch}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
