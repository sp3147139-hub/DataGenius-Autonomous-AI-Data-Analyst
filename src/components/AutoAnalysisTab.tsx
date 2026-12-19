import { useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  Download,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AggregationType,
  ChartSpec,
  ChartType,
  DatasetState,
  DateGranularity,
  ThinkingStep,
} from '../types/data';
import { downloadChartContainerAsPng } from '../lib/exportChartPng';
import { ChartRenderer } from './ChartRenderer';
import { ThinkingStepsPanel } from './ThinkingStepsPanel';

interface AutoAnalysisTabProps {
  dataset: DatasetState;
  analyses: ChartSpec[];
  isLoading: boolean;
  progressText?: string;
  error: string | null;
  thinkingSteps: ThinkingStep[];
  isDark: boolean;
  maxCharts: number;
  onRunAnalysis: () => void;
  onUpdateChart: (updated: ChartSpec) => void;
}

const CHART_TYPE_LABEL: Record<string, string> = {
  bar: 'Bar chart',
  line: 'Line chart',
  pie: 'Pie chart',
  histogram: 'Histogram',
  scatter: 'Scatter plot',
};

interface ChartCardProps {
  spec: ChartSpec;
  dataset: DatasetState;
  isDark: boolean;
  onUpdateChart: (updated: ChartSpec) => void;
}

function ChartCard({ spec, dataset, isDark, onUpdateChart }: ChartCardProps) {
  const chartBoxRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [draft, setDraft] = useState<ChartSpec>(spec);

  const columns = dataset.stats.columns;
  const xColProfile = columns.find((c) => c.name === draft.xColumn);
  const isDateX = columns.find((c) => c.name === spec.xColumn)?.type === 'date';

  const handleSave = () => {
    onUpdateChart(draft);
    setEditing(false);
  };

  const handleExportPng = async () => {
    setExporting(true);
    await downloadChartContainerAsPng(chartBoxRef.current, spec.title, isDark);
    setExporting(false);
  };

  return (
    <article className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span>{CHART_TYPE_LABEL[spec.chartType] || spec.chartType}</span>
            <span aria-hidden="true">·</span>
            <span>
              {spec.xColumn}
              {spec.yColumn ? ` vs ${spec.yColumn}` : ''}
            </span>
            {spec.aggregation !== 'none' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="uppercase">{spec.aggregation}</span>
              </>
            )}
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {spec.title}
          </h3>
          {spec.description && (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {spec.description}
            </p>
          )}
        </div>

        <div className="no-print flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraft(spec);
              setEditing((prev) => !prev);
            }}
            aria-label={`Customize chart ${spec.title}`}
            className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            title="Customize chart"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            disabled={exporting}
            aria-label={`Download ${spec.title} as PNG`}
            className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50"
            title="Download PNG"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Inline date granularity switch for date columns */}
      {isDateX && !editing && (
        <div className="no-print flex items-center gap-1 text-[11px]" role="group" aria-label="Date grouping">
          <span className="text-slate-500 dark:text-slate-400 mr-1">Group by:</span>
          {(['day', 'month', 'year'] as DateGranularity[]).map((g) => {
            const active = (spec.dateGranularity ?? 'month') === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => onUpdateChart({ ...spec, dateGranularity: g })}
                className={`px-2 py-0.5 rounded capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  active
                    ? 'bg-blue-600 text-white font-medium'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {g}
              </button>
            );
          })}
        </div>
      )}

      {/* Custom chart editor panel */}
      {editing && (
        <div className="no-print rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-3 text-xs">
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Chart title
            </label>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="space-y-1">
              <label className="block text-[11px] text-slate-600 dark:text-slate-400">Type</label>
              <select
                value={draft.chartType}
                onChange={(e) => setDraft({ ...draft, chartType: e.target.value as ChartType })}
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="bar">Bar</option>
                <option value="line">Line</option>
                <option value="pie">Pie</option>
                <option value="histogram">Histogram</option>
                <option value="scatter">Scatter</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-600 dark:text-slate-400">X axis</label>
              <select
                value={draft.xColumn}
                onChange={(e) => setDraft({ ...draft, xColumn: e.target.value })}
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                {columns.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-600 dark:text-slate-400">Y axis</label>
              <select
                value={draft.yColumn ?? ''}
                onChange={(e) => setDraft({ ...draft, yColumn: e.target.value || undefined })}
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="">(None / Count)</option>
                {columns
                  .filter((c) => c.type === 'number')
                  .map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-slate-600 dark:text-slate-400">Agg</label>
              <select
                value={draft.aggregation}
                onChange={(e) => setDraft({ ...draft, aggregation: e.target.value as AggregationType })}
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="sum">Sum</option>
                <option value="avg">Average</option>
                <option value="count">Count</option>
                <option value="min">Min</option>
                <option value="max">Max</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>

          {xColProfile?.type === 'date' && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-slate-600 dark:text-slate-400">Date grouping:</span>
              <select
                value={draft.dateGranularity ?? 'month'}
                onChange={(e) => setDraft({ ...draft, dateGranularity: e.target.value as DateGranularity })}
                className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="day">Day</option>
                <option value="month">Month</option>
                <option value="year">Year</option>
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-3 h-3" />
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium"
            >
              <Check className="w-3 h-3" />
              Apply
            </button>
          </div>
        </div>
      )}

      <div ref={chartBoxRef} className="min-h-[270px]">
        <ChartRenderer spec={spec} rows={dataset.rows} isDark={isDark} height={270} />
      </div>

      {spec.insight && (
        <p className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {spec.insight}
        </p>
      )}
    </article>
  );
}

export function AutoAnalysisTab({
  dataset,
  analyses,
  isLoading,
  progressText,
  error,
  thinkingSteps,
  isDark,
  maxCharts,
  onRunAnalysis,
  onUpdateChart,
}: AutoAnalysisTabProps) {
  return (
    <div className="space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Autonomous chart analysis
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Gemini selects {maxCharts} complementary charts (bar, line, pie, histogram, scatter) from your schema and stats. Customize any chart or export it as PNG.
          </p>
        </div>
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {progressText || 'Analyzing…'}
            </>
          ) : analyses.length > 0 ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              Regenerate charts
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              Run Auto Analysis
            </>
          )}
        </button>
      </section>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 px-4 py-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p>{error}</p>
            <button
              type="button"
              onClick={onRunAnalysis}
              className="mt-1.5 font-semibold underline hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
            >
              Retry analysis
            </button>
          </div>
        </div>
      )}

      {thinkingSteps.length > 0 && (
        <ThinkingStepsPanel steps={thinkingSteps} title="AI thinking steps — Chart planning" />
      )}

      {isLoading && analyses.length === 0 && (
        <div className="space-y-3" aria-live="polite">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {progressText || 'Planning diverse visualizations from schema and summary statistics…'}
          </p>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={`skeleton-${idx}`}
                className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4 animate-pulse"
              >
                <div className="space-y-2">
                  <div className="h-4 w-2/5 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-3/4 rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
                <div className="h-[260px] rounded bg-slate-100 dark:bg-slate-800/60" />
              </div>
            ))}
          </div>
        </div>
      )}

      {!isLoading && analyses.length === 0 && !error && (
        <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 px-6 py-16 text-center space-y-3">
          <BarChart3 className="w-8 h-8 mx-auto text-slate-400 dark:text-slate-500" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No visualizations generated yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Let DataGenius inspect your columns and propose a curated set of charts tailored to {dataset.name}.
            </p>
          </div>
          <button
            type="button"
            onClick={onRunAnalysis}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Run Auto Analysis
          </button>
        </div>
      )}

      {analyses.length > 0 && (
        <div className={`grid grid-cols-1 xl:grid-cols-2 gap-5 ${isLoading ? 'opacity-60 pointer-events-none transition-opacity' : ''}`}>
          {analyses.map((spec) => (
            <ChartCard
              key={spec.id}
              spec={spec}
              dataset={dataset}
              isDark={isDark}
              onUpdateChart={onUpdateChart}
            />
          ))}
        </div>
      )}
    </div>
  );
}
