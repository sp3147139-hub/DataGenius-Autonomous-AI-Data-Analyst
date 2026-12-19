import { useRef, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings, DatasetState, ThinkingLevel } from '../types/data';

interface SidebarProps {
  dataset: DatasetState | null;
  settings: AppSettings;
  isDark: boolean;
  isUploading: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onToggleDark: () => void;
  onUploadFile: (file: File) => void;
  onSelectExcelSheet: (sheetName: string) => void;
  onLoadSample: (sample: 'sales' | 'hr') => void;
  onClearData: () => void;
  onUpdateSettings: (next: AppSettings) => void;
}

export function Sidebar({
  dataset,
  settings,
  isDark,
  isUploading,
  mobileOpen,
  onCloseMobile,
  onToggleDark,
  onUploadFile,
  onSelectExcelSheet,
  onLoadSample,
  onClearData,
  onUpdateSettings,
}: SidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadFile(files[0]);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <span className="font-display text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            DataGenius
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable controls */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
        {/* Upload section */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 px-1">
            Data source
          </h2>
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload CSV or Excel file"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`group rounded-lg border border-dashed px-3.5 py-5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              dragging
                ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 hover:border-blue-500 dark:hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-blue-950/20'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.xlsx,.xls,text/csv"
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <Upload className="w-5 h-5 mx-auto text-slate-500 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
            <p className="mt-2 text-xs font-medium text-slate-800 dark:text-slate-200">
              {isUploading ? 'Parsing file…' : 'Upload CSV or Excel'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Drop file or click to browse
            </p>
          </div>
          <p className="flex items-start gap-1.5 px-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <span>Your full file stays in your browser; PII in sample rows is auto-masked before AI calls.</span>
          </p>
        </section>

        {/* Built-in samples */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 px-1">
            Sample datasets
          </h2>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                onLoadSample('sales');
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left text-xs transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                dataset?.source === 'sample-sales'
                  ? 'border-blue-600/40 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <TrendingUp className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="truncate">Global Sales 2026</div>
                <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400 truncate">
                  Revenue, margin & regions
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onLoadSample('hr');
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left text-xs transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                dataset?.source === 'sample-hr'
                  ? 'border-blue-600/40 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <Briefcase className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="truncate">People & HR Analytics</div>
                <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400 truncate">
                  Salaries, tenure & attrition
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* Active dataset metadata */}
        {dataset && (
          <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 px-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Active dataset
              </h2>
              <button
                type="button"
                onClick={() => {
                  onClearData();
                  onCloseMobile();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 dark:text-rose-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
              >
                <Trash2 className="w-3 h-3" />
                Clear data
              </button>
            </div>
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate" title={dataset.name}>
              {dataset.name}
            </p>

            {/* Multi-sheet Excel selector */}
            {dataset.sheetNames && dataset.sheetNames.length > 1 && (
              <div className="space-y-1">
                <label htmlFor="excel-sheet-select" className="block text-[11px] text-slate-500 dark:text-slate-400">
                  Excel sheet
                </label>
                <select
                  id="excel-sheet-select"
                  value={dataset.activeSheet ?? dataset.sheetNames[0]}
                  onChange={(e) => onSelectExcelSheet(e.target.value)}
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                >
                  {dataset.sheetNames.map((sheet) => (
                    <option key={sheet} value={sheet}>
                      {sheet}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-y-2 gap-x-3 text-[11px] pt-1">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Rows</div>
                <div className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {dataset.stats.rowCount.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Columns</div>
                <div className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {dataset.stats.columnCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Completeness</div>
                <div className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {dataset.stats.completenessPercent.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Status</div>
                <div className={`font-medium ${dataset.isCleaned ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}`}>
                  {dataset.isCleaned ? 'Cleaned' : 'Raw'}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Settings */}
        <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3.5 px-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Analysis settings</span>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reasoning-depth" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
              AI reasoning depth
            </label>
            <select
              id="reasoning-depth"
              value={settings.thinkingLevel}
              onChange={(e) =>
                onUpdateSettings({ ...settings, thinkingLevel: e.target.value as ThinkingLevel })
              }
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              <option value="low">Fast (low latency)</option>
              <option value="medium">Balanced (recommended)</option>
              <option value="high">Deep (thorough)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="chart-count" className="font-medium text-slate-600 dark:text-slate-400">
                Suggested charts
              </label>
              <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                {settings.maxCharts}
              </span>
            </div>
            <input
              id="chart-count"
              type="range"
              min={4}
              max={6}
              step={1}
              value={settings.maxCharts}
              onChange={(e) =>
                onUpdateSettings({ ...settings, maxCharts: Number(e.target.value) })
              }
              className="w-full accent-blue-600"
            />
          </div>

          <label className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 select-none">
            <span>Highlight outliers</span>
            <input
              type="checkbox"
              checked={settings.showOutlierFlags}
              onChange={(e) =>
                onUpdateSettings({ ...settings, showOutlierFlags: e.target.checked })
              }
              className="w-4 h-4 rounded accent-blue-600"
            />
          </label>
        </section>
      </div>

      {/* Bottom theme toggle */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={onToggleDark}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <span className="flex items-center gap-2">
            {isDark ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{isDark ? 'Dark mode' : 'Light mode'}</span>
          </span>
          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
            Switch
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="no-print hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen" aria-label="Workspace sidebar">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-xl" aria-label="Mobile workspace menu">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
