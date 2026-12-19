import { Download, Loader2, RotateCcw, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';
import type { DatasetState, ThinkingStep } from '../types/data';
import { exportRowsToCsv } from '../lib/dataEngine';
import { ThinkingStepsPanel } from './ThinkingStepsPanel';

interface CleanDataTabProps {
  dataset: DatasetState;
  isCleaning: boolean;
  progressText?: string;
  error: string | null;
  thinkingSteps: ThinkingStep[];
  onAutoClean: () => void;
  onResetRaw: () => void;
}

export function CleanDataTab({
  dataset,
  isCleaning,
  progressText,
  error,
  thinkingSteps,
  onAutoClean,
  onResetRaw,
}: CleanDataTabProps) {
  const { originalStats, stats, changeLog, isCleaned, cleaningPlan } = dataset;

  const whitespaceIssues = stats.columns.reduce((sum, c) => sum + (c.whitespaceIssues ?? 0), 0);
  const typeFormatIssues = stats.columns.reduce((sum, c) => sum + (c.numericLikeStringCount ?? 0), 0);
  const totalIssues =
    stats.duplicateRowCount + stats.totalMissingCells + whitespaceIssues + typeFormatIssues;

  return (
    <div className="space-y-6">
      <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Autonomous data cleaning
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              Gemini inspects your schema, missing cells, duplicate count, and formatting issues (with PII auto-masked) to propose a safe cleaning plan, then executes it locally across every row.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isCleaned && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToCsv(
                      dataset.rows,
                      `${dataset.name.replace(/\.[^.]+$/, '')}_cleaned.csv`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download CSV
                </button>
                <button
                  type="button"
                  onClick={onResetRaw}
                  disabled={isCleaning}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset raw
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onAutoClean}
              disabled={isCleaning}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {isCleaning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {progressText || 'Cleaning…'}
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  {isCleaned ? 'Re-run Auto-Clean' : 'Auto-Clean'}
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-slate-500 dark:text-slate-400">Duplicates</span>
            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {stats.duplicateRowCount}
            </p>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Null cells</span>
            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {stats.totalMissingCells}
            </p>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Formatted numbers</span>
            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {typeFormatIssues}
            </p>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Whitespace padding</span>
            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {whitespaceIssues}
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 px-4 py-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p>{error}</p>
            <button
              type="button"
              onClick={onAutoClean}
              className="mt-1.5 font-semibold underline hover:no-underline"
            >
              Retry cleaning
            </button>
          </div>
        </div>
      )}

      {isCleaning && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-3 animate-pulse" aria-live="polite">
          <div className="h-3.5 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
          <div className="h-3 w-5/6 rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>
      )}

      {thinkingSteps.length > 0 && (
        <ThinkingStepsPanel steps={thinkingSteps} title="AI thinking steps — Cleaning plan" />
      )}

      {isCleaned && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-5 space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Before cleaning
              </h3>
              <div className="grid grid-cols-3 gap-3 text-xs pt-1">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Rows</div>
                  <div className="font-mono text-lg font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {originalStats.rowCount.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Null cells</div>
                  <div className="font-mono text-lg font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                    {originalStats.totalMissingCells}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Duplicates</div>
                  <div className="font-mono text-lg font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                    {originalStats.duplicateRowCount}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-5 space-y-2">
              <h3 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                After cleaning
              </h3>
              <div className="grid grid-cols-3 gap-3 text-xs pt-1">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Rows</div>
                  <div className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {stats.rowCount.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Null cells</div>
                  <div className="font-mono text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {stats.totalMissingCells}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Duplicates</div>
                  <div className="font-mono text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {stats.duplicateRowCount}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {cleaningPlan?.summary && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed px-1">
              <span className="font-semibold text-slate-900 dark:text-slate-100">Plan summary: </span>
              {cleaningPlan.summary}
            </p>
          )}
        </section>
      )}

      <section className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Before / after change log
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isCleaned
              ? `${changeLog.length} transformation step(s) applied`
              : totalIssues > 0
                ? `${totalIssues} potential quality issue(s) detected. Click Auto-Clean to fix them.`
                : 'No formatting or missing-value issues detected in this dataset.'}
          </p>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-x-auto">
          {changeLog.length > 0 ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                  <th className="py-2.5 px-4 font-semibold text-slate-700 dark:text-slate-200">Category</th>
                  <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">Action</th>
                  <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">Before</th>
                  <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">After</th>
                  <th className="py-2.5 px-4 font-semibold text-slate-700 dark:text-slate-200 text-right">Affected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {changeLog.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-slate-300 capitalize whitespace-nowrap">
                      {entry.category.replace('_', ' ')}
                    </td>
                    <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100">{entry.action}</td>
                    <td className="py-2.5 px-3 font-mono text-amber-700 dark:text-amber-400 whitespace-nowrap">
                      {entry.before}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {entry.after}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {entry.affectedRows.toLocaleString()} rows
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="px-6 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {isCleaned
                ? 'Dataset was already clean — no transformations were necessary.'
                : 'No cleaning actions have been run yet. Click "Auto-Clean" above to inspect and transform your dataset.'}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
