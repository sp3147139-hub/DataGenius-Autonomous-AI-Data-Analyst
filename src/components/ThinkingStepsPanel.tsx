import { useState } from 'react';
import { ChevronDown, ChevronRight, AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { ThinkingStep } from '../types/data';

interface ThinkingStepsPanelProps {
  steps: ThinkingStep[];
  title?: string;
  defaultOpen?: boolean;
}

export function ThinkingStepsPanel({
  steps,
  title = 'AI thinking steps',
  defaultOpen = false,
}: ThinkingStepsPanelProps) {
  const [open, setOpen] = useState(defaultOpen);

  if (!steps || steps.length === 0) return null;

  const maxAttempt = Math.max(...steps.map((s) => s.attempt || 1), 1);
  const errorCount = steps.filter((s) => s.status === 'warning' || s.status === 'error').length;

  return (
    <div className="no-print border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50/70 dark:bg-slate-900/50">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-4 px-4 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors rounded-lg"
      >
        <span className="flex items-center gap-2 min-w-0">
          {open ? (
            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
          )}
          <span className="truncate">{title}</span>
        </span>
        <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-normal whitespace-nowrap shrink-0 tabular-nums">
          <span>{steps.length} steps</span>
          <span aria-hidden="true">·</span>
          <span>{maxAttempt === 1 ? '1 attempt' : `${maxAttempt} attempts`}</span>
          {errorCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 dark:text-amber-400">{errorCount} retry notes</span>
            </>
          )}
        </span>
      </button>

      {open && (
        <div className="px-4 pb-3 pt-1 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          {steps.map((step, idx) => (
            <div key={`${step.phase}-${step.attempt}-${idx}`} className="flex items-start gap-2.5 text-xs">
              <span className="mt-0.5 shrink-0">
                {step.status === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                {step.status === 'warning' && <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
                {step.status === 'error' && <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />}
                {step.status === 'info' && <Info className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{step.phase}</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">Attempt {step.attempt}</span>
                  {step.durationMs !== undefined && step.durationMs > 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {(step.durationMs / 1000).toFixed(2)}s
                      </span>
                    </>
                  )}
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{step.message}</p>
                {step.detail && (
                  <p className="text-slate-500 dark:text-slate-400 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md px-2.5 py-1.5 mt-1">
                    {step.detail}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
