import { BookOpen, ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";

export default function ConceptCard({ concept, learnMode }) {
  const [expanded, setExpanded] = useState(true);

  if (!learnMode || !concept) return null;

  return (
    <div className="mb-6 rounded-2xl border border-sky-500/30 bg-sky-950/25 p-4 backdrop-blur-sm transition-all">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
            <BookOpen className="h-4 w-4" />
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              Concept Explainer
            </span>
            <h3 className="text-sm font-semibold text-slate-100">{concept.title}</h3>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        )}
      </button>

      {expanded && (
        <div className="mt-3 space-y-3 border-t border-sky-500/20 pt-3">
          <p className="text-sm leading-relaxed text-slate-300">{concept.summary}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {concept.items.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"
              >
                <div className="text-xs font-semibold text-sky-300">{item.label}</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
