import { AlertCircle, Download, FileText, Loader2, Printer, RefreshCw, Sparkles } from 'lucide-react';
import type { ChartSpec, DatasetState, InsightReport } from '../types/data';
import { ChartRenderer } from './ChartRenderer';
import { ThinkingStepsPanel } from './ThinkingStepsPanel';

interface ReportTabProps {
  dataset: DatasetState;
  report: InsightReport | null;
  analyses: ChartSpec[];
  isDark: boolean;
  isLoading: boolean;
  progressText?: string;
  error: string | null;
  onGenerateReport: () => void;
}

export function ReportTab({
  dataset,
  report,
  analyses,
  isDark,
  isLoading,
  progressText,
  error,
  onGenerateReport,
}: ReportTabProps) {
  const handleDownloadMarkdown = () => {
    if (!report) return;
    const blob = new Blob([report.markdown], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${dataset.name.replace(/\.[^.]+$/, '')}_report.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <section className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Executive insights report
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Structured summary with key trends, outliers, recommendations, and any generated charts included in the PDF print view.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {report && (
            <>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Download className="w-3.5 h-3.5" />
                Download Markdown
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / PDF
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onGenerateReport}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {progressText || 'Writing report…'}
              </>
            ) : report ? (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Generate report
              </>
            )}
          </button>
        </div>
      </section>

      {error && (
        <div role="alert" className="no-print flex items-start gap-2.5 px-4 py-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p>{error}</p>
            <button
              type="button"
              onClick={onGenerateReport}
              className="mt-1.5 font-semibold underline hover:no-underline"
            >
              Retry report
            </button>
          </div>
        </div>
      )}

      {report && report.thinkingSteps.length > 0 && (
        <ThinkingStepsPanel steps={report.thinkingSteps} title="AI thinking steps — Executive report" />
      )}

      {isLoading && !report && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-8 space-y-5 animate-pulse" aria-live="polite">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {progressText || 'Computing highlights and drafting executive insights…'}
          </p>
          <div className="h-6 w-2/5 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-4 w-1/3 rounded bg-slate-100 dark:bg-slate-800/70" />
          <div className="space-y-2 pt-2">
            <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-3.5 w-11/12 rounded bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-3.5 w-4/5 rounded bg-slate-100 dark:bg-slate-800/70" />
          </div>
        </div>
      )}

      {!isLoading && !report && !error && (
        <div className="no-print border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 px-6 py-16 text-center space-y-3">
          <FileText className="w-8 h-8 mx-auto text-slate-400 dark:text-slate-500" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Ready to write your executive report
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Generate a shareable Markdown and printable PDF briefing grounded in your dataset's computed metrics and charts.
            </p>
          </div>
          <button
            type="button"
            onClick={onGenerateReport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Generate report
          </button>
        </div>
      )}

      {report && (
        <article className="print-surface border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-6 sm:p-10 space-y-8 max-w-4xl">
          <div className="hidden print-only-header text-xs font-medium text-slate-500 pb-3 border-b border-slate-200">
            DataGenius — Autonomous AI Data Analyst Report
          </div>

          <header className="space-y-2 pb-6 border-b border-slate-200 dark:border-slate-800">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {report.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{dataset.name}</span>
              <span aria-hidden="true">·</span>
              <span>{dataset.stats.rowCount.toLocaleString()} rows</span>
              <span aria-hidden="true">·</span>
              <span>{dataset.stats.columnCount} columns</span>
              <span aria-hidden="true">·</span>
              <span>{dataset.stats.completenessPercent.toFixed(1)}% complete</span>
              <span aria-hidden="true">·</span>
              <span>{new Date(report.generatedAt).toLocaleDateString()}</span>
            </div>
          </header>

          <section className="space-y-2 print-avoid-break">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Executive summary
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {report.executiveSummary}
            </p>
          </section>

          <section className="space-y-3 print-avoid-break">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Key trends
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              {report.keyTrends.map((trend, idx) => (
                <div key={`trend-${idx}`} className="py-3.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <div className="space-y-0.5 max-w-2xl">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {String(idx + 1).padStart(2, '0')}. {trend.heading}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {trend.detail}
                    </p>
                  </div>
                  {trend.metric && (
                    <span className="font-mono text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap shrink-0 tabular-nums">
                      {trend.metric}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>

          {report.outliers.length > 0 && (
            <section className="space-y-3 print-avoid-break">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Outliers & anomalies
              </h2>
              <div className="space-y-3">
                {report.outliers.map((item, idx) => (
                  <div
                    key={`outlier-${idx}`}
                    className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.heading}
                      </h3>
                      <span
                        className={`text-[11px] font-medium capitalize ${
                          item.severity === 'high'
                            ? 'text-rose-700 dark:text-rose-400'
                            : item.severity === 'medium'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {item.severity} severity
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3 print-avoid-break">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recommendations
            </h2>
            <ol className="space-y-3">
              {report.recommendations.map((rec, idx) => (
                <li
                  key={`rec-${idx}`}
                  className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1.5"
                >
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {idx + 1}. {rec.heading}
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {rec.action}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Expected impact: {rec.impact}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          {/* Charts Appendix included in Print / PDF */}
          {analyses.length > 0 && (
            <section className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Visual charts appendix
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {analyses.slice(0, 6).map((spec) => (
                  <div
                    key={`pdf-${spec.id}`}
                    className="print-avoid-break border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-1.5"
                  >
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {spec.title}
                    </h3>
                    <ChartRenderer spec={spec} rows={dataset.rows} isDark={isDark} height={210} />
                  </div>
                ))}
              </div>
            </section>
          )}

          <footer className="pt-5 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
            <p>
              Data quality status: {dataset.isCleaned ? `Cleaned (${dataset.changeLog.length} transformations applied)` : 'Raw uncleaned dataset'}
            </p>
          </footer>
        </article>
      )}
    </div>
  );
}
