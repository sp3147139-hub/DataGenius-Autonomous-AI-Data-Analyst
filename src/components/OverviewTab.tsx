import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { DatasetState } from '../types/data';
import { formatCellValue, formatNumberCompact } from '../lib/dataEngine';

interface OverviewTabProps {
  dataset: DatasetState;
  showOutlierFlags: boolean;
}

export function OverviewTab({ dataset, showOutlierFlags }: OverviewTabProps) {
  const [columnFilter, setColumnFilter] = useState('');
  const { stats, rows } = dataset;

  const previewRows = useMemo(() => rows.slice(0, 10), [rows]);
  const numericColumns = useMemo(
    () => stats.columns.filter((c) => c.type === 'number'),
    [stats.columns]
  );

  const filteredColumns = useMemo(() => {
    const q = columnFilter.trim().toLowerCase();
    if (!q) return stats.columns;
    return stats.columns.filter(
      (c) => c.name.toLowerCase().includes(q) || c.type.toLowerCase().includes(q)
    );
  }, [stats.columns, columnFilter]);

  return (
    <div className="space-y-8">
      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="px-5 py-4 border-r border-slate-200 dark:border-slate-800 lg:border-r-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total rows</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.rowCount.toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {dataset.fileFormat} source · {dataset.isCleaned ? 'Cleaned view' : 'Raw view'}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total columns</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.columnCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {numericColumns.length} numeric · {stats.columnCount - numericColumns.length} categorical/date
          </p>
        </div>

        <div className="px-5 py-4 border-r border-slate-200 dark:border-slate-800 lg:border-r-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Missing cells</p>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              stats.totalMissingCells > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {stats.totalMissingCells.toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.missingCellPercent.toFixed(1)}% of all cells · {stats.completenessPercent.toFixed(1)}% complete
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Duplicate rows</p>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              stats.duplicateRowCount > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {stats.duplicateRowCount.toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {stats.duplicateRowCount > 0 ? 'Ready for removal in Clean Data' : 'All records are unique'}
          </p>
        </div>
      </section>

      {/* First 10 Rows Preview */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Data preview
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              Showing first {previewRows.length} of {stats.rowCount.toLocaleString()} rows
            </p>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                <th className="py-2.5 px-3 font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap w-10">
                  #
                </th>
                {stats.columns.map((col) => (
                  <th
                    key={col.name}
                    className={`py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap ${
                      col.type === 'number' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <div>{col.name}</div>
                    <div className="font-normal text-[10px] text-slate-400 dark:text-slate-500">
                      {col.type}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {previewRows.map((row, rIdx) => (
                <tr
                  key={`preview-${rIdx}`}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2.5 px-3 font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                    {rIdx + 1}
                  </td>
                  {stats.columns.map((col) => {
                    const val = row[col.name];
                    const isEmpty = val === null || val === undefined || val === '';
                    return (
                      <td
                        key={`${rIdx}-${col.name}`}
                        className={`py-2.5 px-3 whitespace-nowrap ${
                          col.type === 'number' ? 'text-right font-mono tabular-nums' : 'text-left'
                        } ${
                          isEmpty
                            ? 'text-amber-700 dark:text-amber-400 italic'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {isEmpty ? 'null' : formatCellValue(val)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Column Schema & Missing Values */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Column profile & missing values
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Inferred data types, uniqueness, and completeness per column
            </p>
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={columnFilter}
              onChange={(e) => setColumnFilter(e.target.value)}
              placeholder="Filter columns…"
              aria-label="Filter columns by name or type"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                <th className="py-2.5 px-4 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  Column
                </th>
                <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  Type
                </th>
                <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap text-right">
                  Unique
                </th>
                <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap text-right">
                  Missing
                </th>
                <th className="py-2.5 px-4 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  Quality notes
                </th>
                <th className="py-2.5 px-4 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  Sample values
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredColumns.map((col) => {
                const notes: string[] = [];
                if ((col.numericLikeStringCount ?? 0) > 0) {
                  notes.push(`${col.numericLikeStringCount} formatted numbers`);
                }
                if ((col.whitespaceIssues ?? 0) > 0) {
                  notes.push(`${col.whitespaceIssues} whitespace issues`);
                }
                if (showOutlierFlags && (col.outlierCount ?? 0) > 0) {
                  notes.push(`${col.outlierCount} outlier(s)`);
                }

                return (
                  <tr key={col.name} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {col.name}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 font-mono whitespace-nowrap">
                      {col.type}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {col.uniqueCount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {col.missingCount > 0 ? (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          {col.missingCount} ({col.missingPercent}%)
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">0</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {notes.length > 0 ? notes.join(' · ') : 'Nominal'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 max-w-[240px] truncate">
                      {col.sampleValues.join(', ') || '—'}
                    </td>
                  </tr>
                );
              })}
              {filteredColumns.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    No columns match "{columnFilter}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Numeric Summary Statistics */}
      {numericColumns.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Summary statistics
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Mean, median, min, max, and dispersion for numeric columns
            </p>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                  <th className="py-2.5 px-4 font-semibold text-slate-700 dark:text-slate-200">
                    Column
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">
                    Mean
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">
                    Median
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">
                    Min
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">
                    Max
                  </th>
                  <th className="py-2.5 px-4 font-semibold text-slate-700 dark:text-slate-200 text-right">
                    Std. Dev
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {numericColumns.map((col) => (
                  <tr key={col.name} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {col.name}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                      {col.mean !== undefined ? formatNumberCompact(col.mean) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {col.median !== undefined ? formatNumberCompact(col.median) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {col.min !== undefined ? formatNumberCompact(col.min) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {col.max !== undefined ? formatNumberCompact(col.max) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {col.stdDev !== undefined ? formatNumberCompact(col.stdDev) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
