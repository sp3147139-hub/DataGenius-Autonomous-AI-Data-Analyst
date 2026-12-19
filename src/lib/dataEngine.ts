import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  AggregationType,
  ChartSpec,
  CleaningLogEntry,
  CleaningPlan,
  ColumnProfile,
  ColumnType,
  ComputedTableResult,
  DataRow,
  DatasetStats,
  DateGranularity,
  QueryFilter,
  StructuredQueryPlan,
} from '../types/data';

export const MAX_ROW_LIMIT = 100_000;

export function isMissingValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') {
    const trimmed = value.trim().toLowerCase();
    return trimmed === '' || trimmed === 'null' || trimmed === 'n/a' || trimmed === 'na' || trimmed === 'nan' || trimmed === '-';
  }
  if (typeof value === 'number' && Number.isNaN(value)) return true;
  return false;
}

export function parseNumericLike(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Handle currency ($1,234.56), commas, percents (15%)
  const cleaned = trimmed.replace(/[$,€£,\s%]/g, '');
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function isDateLike(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length < 6 || trimmed.length > 32) return false;
  // Require common date patterns so pure numbers aren't parsed as dates
  const datePattern = /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/;
  if (!datePattern.test(trimmed)) return false;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms);
}

export function isBooleanLike(value: unknown): boolean {
  if (typeof value === 'boolean') return true;
  if (typeof value !== 'string') return false;
  const t = value.trim().toLowerCase();
  return t === 'true' || t === 'false' || t === 'yes' || t === 'no';
}

function normalizeCellValue(raw: unknown): string | number | boolean | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date && Number.isFinite(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    return raw === '' ? null : raw;
  }
  return String(raw);
}

export async function getExcelSheetNames(file: File): Promise<string[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', bookSheets: true });
  return workbook.SheetNames;
}

export async function parseUploadedFile(
  file: File,
  selectedSheet?: string
): Promise<{
  rows: DataRow[];
  format: string;
  sheetNames?: string[];
  activeSheet?: string;
  truncatedWarning?: string;
}> {
  const nameLower = file.name.toLowerCase();

  if (nameLower.endsWith('.csv') || nameLower.endsWith('.tsv') || file.type === 'text/csv') {
    return new Promise((resolve, reject) => {
      Papa.parse<Record<string, unknown>>(file, {
        header: true,
        skipEmptyLines: true,
        dynamicTyping: false,
        complete: (results) => {
          if (results.errors.length > 0 && results.data.length === 0) {
            reject(new Error(`Unable to parse CSV file: ${results.errors[0].message}`));
            return;
          }
          const rawList = results.data.filter((r) => r && typeof r === 'object');
          let truncatedWarning: string | undefined;
          const slicedList =
            rawList.length > MAX_ROW_LIMIT
              ? ((truncatedWarning = `This file has ${rawList.length.toLocaleString()} rows. Loaded the first ${MAX_ROW_LIMIT.toLocaleString()} rows to keep your browser responsive.`),
                rawList.slice(0, MAX_ROW_LIMIT))
              : rawList;
          const rows: DataRow[] = slicedList.map((raw) => {
            const out: DataRow = {};
            for (const [k, v] of Object.entries(raw)) {
              const colName = k.trim();
              if (!colName) continue;
              out[colName] = normalizeCellValue(v);
            }
            return out;
          });
          if (rows.length === 0) {
            reject(new Error('The uploaded CSV file contains no data rows.'));
            return;
          }
          resolve({ rows, format: 'CSV', truncatedWarning });
        },
        error: (err) => {
          reject(new Error(`CSV parsing failed: ${err.message}`));
        },
      });
    });
  }

  if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
    if (workbook.SheetNames.length === 0) {
      throw new Error('The Excel workbook contains no sheets.');
    }
    const targetSheet =
      selectedSheet && workbook.SheetNames.includes(selectedSheet)
        ? selectedSheet
        : workbook.SheetNames[0];
    const worksheet = workbook.Sheets[targetSheet];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: null });
    let truncatedWarning: string | undefined;
    const slicedList =
      rawRows.length > MAX_ROW_LIMIT
        ? ((truncatedWarning = `Sheet "${targetSheet}" has ${rawRows.length.toLocaleString()} rows. Loaded the first ${MAX_ROW_LIMIT.toLocaleString()} rows to keep your browser responsive.`),
          rawRows.slice(0, MAX_ROW_LIMIT))
        : rawRows;
    const rows: DataRow[] = slicedList.map((raw) => {
      const out: DataRow = {};
      for (const [k, v] of Object.entries(raw)) {
        const colName = k.trim();
        if (!colName || colName.startsWith('__EMPTY')) continue;
        out[colName] = normalizeCellValue(v);
      }
      return out;
    });
    if (rows.length === 0) {
      throw new Error(`Sheet "${targetSheet}" contains no data rows.`);
    }
    return {
      rows,
      format: nameLower.endsWith('.xlsx') ? 'XLSX' : 'XLS',
      sheetNames: workbook.SheetNames,
      activeSheet: targetSheet,
      truncatedWarning,
    };
  }

  throw new Error('Unsupported file format. Please upload a .csv, .xlsx, or .xls file.');
}

function getColumnNames(rows: DataRow[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        ordered.push(key);
      }
    }
  }
  return ordered;
}

function computeMedian(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function rowSignature(row: DataRow, columns: string[]): string {
  return columns
    .map((c) => {
      const v = row[c];
      if (v === null || v === undefined) return '';
      return typeof v === 'string' ? v.trim() : String(v);
    })
    .join('\u0001');
}

export function profileDataset(rows: DataRow[]): DatasetStats {
  const columns = getColumnNames(rows);
  const rowCount = rows.length;
  const columnCount = columns.length;

  let totalMissingCells = 0;
  const signatures = new Set<string>();
  let duplicateRowCount = 0;

  for (const row of rows) {
    const sig = rowSignature(row, columns);
    if (signatures.has(sig)) {
      duplicateRowCount++;
    } else {
      signatures.add(sig);
    }
  }

  const profiles: ColumnProfile[] = columns.map((name) => {
    let missingCount = 0;
    let numericHits = 0;
    let dateHits = 0;
    let boolHits = 0;
    let whitespaceIssues = 0;
    let numericLikeStringCount = 0;
    const freqMap = new Map<string, number>();
    const nums: number[] = [];
    const dateStrings: string[] = [];

    for (const row of rows) {
      const val = row[name];
      if (isMissingValue(val)) {
        missingCount++;
        continue;
      }

      if (typeof val === 'string' && val !== val.trim()) {
        whitespaceIssues++;
      }

      const strKey = typeof val === 'string' ? val.trim() : String(val);
      freqMap.set(strKey, (freqMap.get(strKey) ?? 0) + 1);

      const parsedNum = parseNumericLike(val);
      if (parsedNum !== null) {
        numericHits++;
        nums.push(parsedNum);
        if (typeof val === 'string' && /[$,€£%]/.test(val)) {
          numericLikeStringCount++;
        }
      } else if (isDateLike(val)) {
        dateHits++;
        dateStrings.push(String(val).trim());
      } else if (isBooleanLike(val)) {
        boolHits++;
      }
    }

    totalMissingCells += missingCount;
    const nonNull = rowCount - missingCount;
    const ratioThreshold = 0.78;

    let type: ColumnType = 'string';
    if (nonNull > 0) {
      if (numericHits / nonNull >= ratioThreshold) type = 'number';
      else if (dateHits / nonNull >= ratioThreshold) type = 'date';
      else if (boolHits / nonNull >= ratioThreshold) type = 'boolean';
    }

    const sortedTop = Array.from(freqMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([value, count]) => ({ value, count }));

    const profile: ColumnProfile = {
      name,
      type,
      missingCount,
      missingPercent: rowCount > 0 ? Number(((missingCount / rowCount) * 100).toFixed(1)) : 0,
      uniqueCount: freqMap.size,
      sampleValues: sortedTop.slice(0, 4).map((x) => x.value),
      topValues: sortedTop,
      whitespaceIssues,
      numericLikeStringCount,
    };

    if (type === 'number' && nums.length > 0) {
      const sorted = [...nums].sort((a, b) => a - b);
      const sum = sorted.reduce((acc, v) => acc + v, 0);
      const mean = sum / sorted.length;
      const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / sorted.length;
      const stdDev = Math.sqrt(variance);
      const q1 = computeMedian(sorted.slice(0, Math.floor(sorted.length / 2)));
      const q3 = computeMedian(sorted.slice(Math.ceil(sorted.length / 2)));
      const iqr = q3 - q1;
      const lowFence = q1 - 1.5 * iqr;
      const highFence = q3 + 1.5 * iqr;
      const outlierCount = iqr > 0 ? sorted.filter((v) => v < lowFence || v > highFence).length : 0;

      profile.mean = Number(mean.toFixed(2));
      profile.median = Number(computeMedian(sorted).toFixed(2));
      profile.min = Number(sorted[0].toFixed(2));
      profile.max = Number(sorted[sorted.length - 1].toFixed(2));
      profile.stdDev = Number(stdDev.toFixed(2));
      profile.outlierCount = outlierCount;
    } else if (type === 'date' && dateStrings.length > 0) {
      const sortedDates = [...dateStrings].sort((a, b) => Date.parse(a) - Date.parse(b));
      profile.minDate = sortedDates[0];
      profile.maxDate = sortedDates[sortedDates.length - 1];
    }

    return profile;
  });

  const totalCells = rowCount * columnCount;
  const missingCellPercent = totalCells > 0 ? Number(((totalMissingCells / totalCells) * 100).toFixed(1)) : 0;

  return {
    rowCount,
    columnCount,
    duplicateRowCount,
    totalMissingCells,
    missingCellPercent,
    completenessPercent: Number((100 - missingCellPercent).toFixed(1)),
    columns: profiles,
  };
}

export function applyCleaningPlan(
  sourceRows: DataRow[],
  stats: DatasetStats,
  plan: CleaningPlan
): { cleanedRows: DataRow[]; changeLog: CleaningLogEntry[]; afterStats: DatasetStats } {
  const columns = stats.columns.map((c) => c.name);
  const changeLog: CleaningLogEntry[] = [];
  let workingRows: DataRow[] = sourceRows.map((row) => ({ ...row }));

  // 1. Duplicate removal
  if (plan.removeDuplicates && stats.duplicateRowCount > 0) {
    const seen = new Set<string>();
    const deduped: DataRow[] = [];
    for (const row of workingRows) {
      const sig = rowSignature(row, columns);
      if (!seen.has(sig)) {
        seen.add(sig);
        deduped.push(row);
      }
    }
    const removed = workingRows.length - deduped.length;
    if (removed > 0) {
      changeLog.push({
        id: 'dup-remove',
        category: 'duplicates',
        action: 'Removed exact duplicate rows',
        before: `${workingRows.length.toLocaleString()} rows`,
        after: `${deduped.length.toLocaleString()} rows`,
        affectedRows: removed,
      });
      workingRows = deduped;
    }
  }

  // 2. Column-level whitespace, type conversion, and null handling
  const ruleMap = new Map(plan.rules.map((r) => [r.column, r]));

  for (const colProfile of stats.columns) {
    const col = colProfile.name;
    const rule = ruleMap.get(col) ?? {
      column: col,
      targetType: colProfile.type,
      nullStrategy: colProfile.missingCount > 0 ? (colProfile.type === 'number' ? 'fill_median' : 'fill_mode') : 'keep',
      trimWhitespace: (colProfile.whitespaceIssues ?? 0) > 0,
      normalizeCase: 'none' as const,
      rationale: 'Standard hygiene rule',
    };

    // Whitespace trim
    let trimmedCount = 0;
    if (rule.trimWhitespace) {
      for (const row of workingRows) {
        const val = row[col];
        if (typeof val === 'string' && val !== val.trim()) {
          row[col] = val.trim();
          trimmedCount++;
        }
      }
      if (trimmedCount > 0) {
        changeLog.push({
          id: `trim-${col}`,
          category: 'formatting',
          column: col,
          action: `Trimmed leading/trailing whitespace in "${col}"`,
          before: `${trimmedCount} padded values`,
          after: 'Consistent trimmed strings',
          affectedRows: trimmedCount,
        });
      }
    }

    // Type normalization (e.g. "$12,500" -> 12500)
    let convertedCount = 0;
    let sampleBefore = '';
    let sampleAfter = '';
    if (rule.targetType === 'number') {
      for (const row of workingRows) {
        const val = row[col];
        if (typeof val === 'string' && !isMissingValue(val)) {
          const parsed = parseNumericLike(val);
          if (parsed !== null) {
            if (!sampleBefore) {
              sampleBefore = val;
              sampleAfter = String(parsed);
            }
            row[col] = parsed;
            convertedCount++;
          }
        }
      }
      if (convertedCount > 0) {
        changeLog.push({
          id: `type-num-${col}`,
          category: 'type_fix',
          column: col,
          action: `Parsed numeric strings in "${col}"`,
          before: `text (e.g. "${sampleBefore}")`,
          after: `number (e.g. ${sampleAfter})`,
          affectedRows: convertedCount,
        });
      }
    } else if (rule.targetType === 'boolean') {
      for (const row of workingRows) {
        const val = row[col];
        if (typeof val === 'string' && !isMissingValue(val)) {
          const lower = val.trim().toLowerCase();
          if (lower === 'true' || lower === 'yes') {
            row[col] = true;
            convertedCount++;
          } else if (lower === 'false' || lower === 'no') {
            row[col] = false;
            convertedCount++;
          }
        }
      }
      if (convertedCount > 0) {
        changeLog.push({
          id: `type-bool-${col}`,
          category: 'type_fix',
          column: col,
          action: `Normalized boolean values in "${col}"`,
          before: `${convertedCount} text flags`,
          after: 'boolean (true/false)',
          affectedRows: convertedCount,
        });
      }
    }

    // Null handling
    const missingBefore = workingRows.filter((r) => isMissingValue(r[col])).length;
    if (missingBefore > 0 && rule.nullStrategy !== 'keep') {
      if (rule.nullStrategy === 'drop_row') {
        const beforeLen = workingRows.length;
        workingRows = workingRows.filter((r) => !isMissingValue(r[col]));
        changeLog.push({
          id: `null-drop-${col}`,
          category: 'nulls',
          column: col,
          action: `Dropped rows missing "${col}"`,
          before: `${missingBefore} missing values`,
          after: `0 missing (${beforeLen - workingRows.length} rows dropped)`,
          affectedRows: beforeLen - workingRows.length,
        });
      } else {
        let fillValue: string | number | boolean = 'Unknown';
        let label = '"Unknown"';

        if (rule.nullStrategy === 'fill_mean' && colProfile.mean !== undefined) {
          fillValue = colProfile.mean;
          label = `mean (${formatNumberCompact(colProfile.mean)})`;
        } else if (rule.nullStrategy === 'fill_median' && colProfile.median !== undefined) {
          fillValue = colProfile.median;
          label = `median (${formatNumberCompact(colProfile.median)})`;
        } else if (rule.nullStrategy === 'fill_zero') {
          fillValue = 0;
          label = '0';
        } else if (rule.nullStrategy === 'fill_mode' && colProfile.topValues && colProfile.topValues.length > 0) {
          const modeStr = colProfile.topValues[0].value;
          fillValue = rule.targetType === 'number' ? parseNumericLike(modeStr) ?? 0 : modeStr;
          label = `mode ("${modeStr}")`;
        } else if (rule.targetType === 'number') {
          fillValue = colProfile.median ?? colProfile.mean ?? 0;
          label = `${formatNumberCompact(Number(fillValue))}`;
        }

        let filledCount = 0;
        for (const row of workingRows) {
          if (isMissingValue(row[col])) {
            row[col] = fillValue;
            filledCount++;
          }
        }
        changeLog.push({
          id: `null-fill-${col}`,
          category: 'nulls',
          column: col,
          action: `Filled missing values in "${col}" with ${label}`,
          before: `${missingBefore} null cells`,
          after: '0 null cells',
          affectedRows: filledCount,
        });
      }
    }
  }

  const afterStats = profileDataset(workingRows);
  return { cleanedRows: workingRows, changeLog, afterStats };
}

export function buildLocalHeuristicCleaningPlan(stats: DatasetStats): CleaningPlan {
  return {
    removeDuplicates: stats.duplicateRowCount > 0,
    summary: 'Deterministic data quality plan removing duplicates, trimming whitespace, converting formatted numeric strings, and imputing missing values with median/mode.',
    rules: stats.columns.map((col) => ({
      column: col.name,
      targetType: (col.numericLikeStringCount ?? 0) > 0 ? 'number' : col.type,
      nullStrategy:
        col.missingCount === 0
          ? 'keep'
          : col.type === 'number'
            ? (col.outlierCount ?? 0) > 0
              ? 'fill_median'
              : 'fill_mean'
            : 'fill_mode',
      trimWhitespace: (col.whitespaceIssues ?? 0) > 0,
      normalizeCase: 'none',
      rationale:
        col.missingCount > 0
          ? `Impute ${col.missingCount} missing value(s) safely`
          : (col.numericLikeStringCount ?? 0) > 0
            ? 'Convert formatted numeric text into numbers'
            : 'Keep valid values intact',
    })),
  };
}

export function formatNumberCompact(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return value.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (Number.isInteger(value)) return value.toLocaleString('en-US');
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatCellValue(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? value.toLocaleString('en-US') : value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  return value;
}

function getNumeric(value: unknown): number | null {
  return parseNumericLike(value);
}

function aggregateNumbers(values: number[], agg: AggregationType): number {
  if (values.length === 0) return 0;
  switch (agg) {
    case 'sum':
      return values.reduce((a, b) => a + b, 0);
    case 'avg':
      return values.reduce((a, b) => a + b, 0) / values.length;
    case 'min':
      return Math.min(...values);
    case 'max':
      return Math.max(...values);
    case 'count':
    default:
      return values.length;
  }
}

export interface ChartDatum {
  label: string;
  value: number;
  x?: number;
  y?: number;
  count?: number;
}

export function buildChartData(rows: DataRow[], spec: ChartSpec): ChartDatum[] {
  if (rows.length === 0) return [];

  if (spec.chartType === 'histogram') {
    const nums = rows.map((r) => getNumeric(r[spec.xColumn])).filter((v): v is number => v !== null);
    if (nums.length === 0) return [];
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const binCount = spec.bins ?? 10;
    if (min === max) return [{ label: formatNumberCompact(min), value: nums.length }];
    const step = (max - min) / binCount;
    const bins = Array.from({ length: binCount }, (_, idx) => ({
      start: min + idx * step,
      end: min + (idx + 1) * step,
      count: 0,
    }));
    for (const v of nums) {
      const rawIdx = Math.floor((v - min) / step);
      const idx = Math.min(binCount - 1, Math.max(0, rawIdx));
      bins[idx].count++;
    }
    return bins.map((b) => ({
      label: `${formatNumberCompact(b.start)}–${formatNumberCompact(b.end)}`,
      value: b.count,
    }));
  }

  if (spec.chartType === 'scatter') {
    if (!spec.yColumn) return [];
    const points: ChartDatum[] = [];
    for (const row of rows) {
      const x = getNumeric(row[spec.xColumn]);
      const y = getNumeric(row[spec.yColumn]);
      if (x !== null && y !== null) {
        points.push({
          label: `${formatNumberCompact(x)}, ${formatNumberCompact(y)}`,
          value: y,
          x,
          y,
        });
      }
    }
    return points.slice(0, 250);
  }

  // Grouped aggregation for bar / line / pie with day/month/year date bucketing
  const granularity: DateGranularity | undefined = spec.dateGranularity ?? (spec.chartType === 'line' ? 'month' : undefined);
  const groups = new Map<string, { nums: number[]; count: number }>();
  for (const row of rows) {
    const rawKey = row[spec.xColumn];
    let key = 'Unknown';
    if (!isMissingValue(rawKey)) {
      const rawStr = String(rawKey).trim();
      if (granularity && /^\d{4}-\d{2}-\d{2}/.test(rawStr)) {
        if (granularity === 'year') key = rawStr.slice(0, 4);
        else if (granularity === 'month') key = rawStr.slice(0, 7);
        else key = rawStr.slice(0, 10);
      } else if (granularity && isDateLike(rawStr)) {
        const dt = new Date(Date.parse(rawStr));
        const iso = Number.isFinite(dt.getTime()) ? dt.toISOString() : rawStr;
        if (granularity === 'year') key = iso.slice(0, 4);
        else if (granularity === 'month') key = iso.slice(0, 7);
        else key = iso.slice(0, 10);
      } else {
        key = rawStr;
      }
    }
    let bucket = groups.get(key);
    if (!bucket) {
      bucket = { nums: [], count: 0 };
      groups.set(key, bucket);
    }
    bucket.count++;
    if (spec.yColumn) {
      const n = getNumeric(row[spec.yColumn]);
      if (n !== null) bucket.nums.push(n);
    }
  }

  let data: ChartDatum[] = Array.from(groups.entries()).map(([label, bucket]) => ({
    label,
    value:
      spec.aggregation === 'count' || !spec.yColumn
        ? bucket.count
        : Number(aggregateNumbers(bucket.nums, spec.aggregation).toFixed(2)),
    count: bucket.count,
  }));

  if (spec.sortBy === 'label_asc' || spec.chartType === 'line') {
    data.sort((a, b) => a.label.localeCompare(b.label));
  } else if (spec.sortBy === 'value_asc') {
    data.sort((a, b) => a.value - b.value);
  } else if (spec.sortBy !== 'none') {
    data.sort((a, b) => b.value - a.value);
  }

  const limit = spec.limit ?? (spec.chartType === 'pie' ? 8 : 14);
  if (spec.chartType === 'line') {
    return data.slice(-(granularity === 'day' ? 45 : 24));
  }
  return data.slice(0, limit);
}

function rowMatchesFilter(row: DataRow, filter: QueryFilter): boolean {
  const raw = row[filter.column];
  if (isMissingValue(raw)) return false;
  const valStr = String(raw).trim().toLowerCase();
  const targetStr = filter.value.trim().toLowerCase();

  switch (filter.operator) {
    case 'equals':
      return valStr === targetStr;
    case 'not_equals':
      return valStr !== targetStr;
    case 'contains':
      return valStr.includes(targetStr);
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const a = getNumeric(raw);
      const b = getNumeric(filter.value);
      if (a === null || b === null) return false;
      if (filter.operator === 'gt') return a > b;
      if (filter.operator === 'gte') return a >= b;
      if (filter.operator === 'lt') return a < b;
      return a <= b;
    }
    default:
      return true;
  }
}

export function computePearsonCorrelation(rows: DataRow[], colX: string, colY: string): number | null {
  const pairs: Array<[number, number]> = [];
  for (const row of rows) {
    const x = getNumeric(row[colX]);
    const y = getNumeric(row[colY]);
    if (x !== null && y !== null) pairs.push([x, y]);
  }
  if (pairs.length < 3) return null;
  const meanX = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
  const meanY = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return 0;
  return Number((num / den).toFixed(3));
}

export function executeStructuredQuery(
  rows: DataRow[],
  stats: DatasetStats,
  plan: StructuredQueryPlan
): {
  chartSpec?: ChartSpec;
  tableResult?: ComputedTableResult;
  summaryForAi: Record<string, unknown>;
} {
  let filtered = rows;
  if (plan.filters && plan.filters.length > 0) {
    filtered = rows.filter((r) => plan.filters!.every((f) => rowMatchesFilter(r, f)));
  }

  const allCols = stats.columns.map((c) => c.name);
  const limit = plan.limit ?? 12;

  if (plan.operation === 'correlation' && plan.groupBy && plan.metricColumn) {
    const r = computePearsonCorrelation(filtered, plan.groupBy, plan.metricColumn);
    const chartSpec: ChartSpec = {
      id: `chat-corr-${Date.now()}`,
      title: plan.chartTitle || `${plan.metricColumn} vs. ${plan.groupBy}`,
      description: `Pearson correlation across ${filtered.length} rows (r = ${r ?? 'N/A'})`,
      chartType: 'scatter',
      xColumn: plan.groupBy,
      yColumn: plan.metricColumn,
      aggregation: 'none',
    };
    return {
      chartSpec,
      summaryForAi: {
        matchedRows: filtered.length,
        xColumn: plan.groupBy,
        yColumn: plan.metricColumn,
        pearsonCorrelation: r,
      },
    };
  }

  if (plan.operation === 'top_n_then_best' && plan.groupBy && plan.secondaryGroupBy) {
    const agg: AggregationType = plan.aggregation ?? (plan.metricColumn ? 'sum' : 'count');
    const parentLimit = Math.max(1, Math.min(10, plan.limit ?? 3));
    const childLimit = Math.max(1, Math.min(5, plan.secondaryLimit ?? 1));

    // Step 1: Rank parent groups by metric
    const parentSpec: ChartSpec = {
      id: `ms-parent-${Date.now()}`,
      title: '',
      description: '',
      chartType: 'bar',
      xColumn: plan.groupBy,
      yColumn: plan.metricColumn,
      aggregation: agg,
      sortBy: plan.sortBy === 'value_asc' ? 'value_asc' : 'value_desc',
      limit: parentLimit,
    };
    const topParents = buildChartData(filtered, parentSpec);

    // Step 2: For each top parent, find top child groups by same metric
    const valueCol = agg === 'count' || !plan.metricColumn ? 'Count' : `${agg.toUpperCase()}_${plan.metricColumn}`;
    const parentTotalCol = `${plan.groupBy}_Total`;
    const tableRows: Array<Record<string, string | number | boolean | null>> = [];

    for (const parent of topParents) {
      const subset = filtered.filter((r) => String(r[plan.groupBy!] ?? '').trim() === parent.label);
      const childSpec: ChartSpec = {
        id: `ms-child-${parent.label}`,
        title: '',
        description: '',
        chartType: 'bar',
        xColumn: plan.secondaryGroupBy,
        yColumn: plan.metricColumn,
        aggregation: agg,
        sortBy: plan.sortBy === 'value_asc' ? 'value_asc' : 'value_desc',
        limit: childLimit,
      };
      const topChildren = buildChartData(subset, childSpec);
      for (const child of topChildren) {
        tableRows.push({
          [plan.groupBy]: parent.label,
          [parentTotalCol]: parent.value,
          [plan.secondaryGroupBy]: child.label,
          [valueCol]: child.value,
          Rows: child.count ?? child.value,
        });
      }
    }

    const tableResult: ComputedTableResult = {
      columns: [plan.groupBy, parentTotalCol, plan.secondaryGroupBy, valueCol, 'Rows'],
      rows: tableRows,
      totalMatchedRows: filtered.length,
    };
    const chartSpec: ChartSpec = {
      id: `chat-ms-${Date.now()}`,
      title: plan.chartTitle || `Top ${parentLimit} ${plan.groupBy} & best ${plan.secondaryGroupBy}`,
      description: `Two-step breakdown across ${filtered.length.toLocaleString()} matching rows`,
      chartType: 'bar',
      xColumn: plan.groupBy,
      yColumn: plan.metricColumn,
      aggregation: agg,
      sortBy: plan.sortBy ?? 'value_desc',
      limit: parentLimit,
    };
    return {
      chartSpec: plan.responseMode === 'chart' ? chartSpec : undefined,
      tableResult,
      summaryForAi: {
        matchedRows: filtered.length,
        operation: 'top_n_then_best',
        parentGroup: plan.groupBy,
        childGroup: plan.secondaryGroupBy,
        metricColumn: plan.metricColumn ?? null,
        aggregation: agg,
        results: tableRows,
      },
    };
  }

  if (plan.operation === 'aggregate' && plan.groupBy) {
    const agg: AggregationType = plan.aggregation ?? (plan.metricColumn ? 'sum' : 'count');
    const chartType = plan.chartType ?? 'bar';
    const chartSpec: ChartSpec = {
      id: `chat-agg-${Date.now()}`,
      title:
        plan.chartTitle ||
        (agg === 'count'
          ? `Count by ${plan.groupBy}`
          : `${agg.toUpperCase()} of ${plan.metricColumn} by ${plan.groupBy}`),
      description: `Computed across ${filtered.length.toLocaleString()} matching rows`,
      chartType,
      xColumn: plan.groupBy,
      yColumn: plan.metricColumn,
      aggregation: agg,
      sortBy: plan.sortBy ?? 'value_desc',
      limit,
      dateGranularity: plan.dateGranularity,
    };

    const data = buildChartData(filtered, chartSpec);
    const valueCol = agg === 'count' || !plan.metricColumn ? 'Count' : `${agg.toUpperCase()}_${plan.metricColumn}`;
    const tableResult: ComputedTableResult = {
      columns: [plan.groupBy, valueCol, 'Rows'],
      rows: data.map((d) => ({
        [plan.groupBy!]: d.label,
        [valueCol]: d.value,
        Rows: d.count ?? d.value,
      })),
      totalMatchedRows: filtered.length,
    };

    return {
      chartSpec: plan.responseMode === 'chart' ? chartSpec : undefined,
      tableResult: plan.responseMode === 'table' || plan.responseMode === 'chart' ? tableResult : undefined,
      summaryForAi: {
        matchedRows: filtered.length,
        groupBy: plan.groupBy,
        metricColumn: plan.metricColumn ?? null,
        aggregation: agg,
        dateGranularity: plan.dateGranularity ?? null,
        results: data,
      },
    };
  }

  if (plan.operation === 'top_n' || plan.operation === 'filter_rows') {
    const sortCol = plan.metricColumn;
    const sorted = [...filtered];
    if (sortCol) {
      sorted.sort((a, b) => {
        const na = getNumeric(a[sortCol]);
        const nb = getNumeric(b[sortCol]);
        if (na !== null && nb !== null) {
          return plan.sortBy === 'value_asc' ? na - nb : nb - na;
        }
        return String(a[sortCol] ?? '').localeCompare(String(b[sortCol] ?? ''));
      });
    }
    const displayCols =
      plan.tableColumns && plan.tableColumns.length > 0 ? plan.tableColumns : allCols.slice(0, 6);
    const sliced = sorted.slice(0, limit).map((row) => {
      const out: Record<string, string | number | boolean | null> = {};
      for (const col of displayCols) {
        out[col] = row[col] ?? null;
      }
      return out;
    });

    const tableResult: ComputedTableResult = {
      columns: displayCols,
      rows: sliced,
      totalMatchedRows: filtered.length,
    };
    return {
      tableResult,
      summaryForAi: {
        matchedRows: filtered.length,
        returnedRows: sliced.length,
        rows: sliced,
      },
    };
  }

  // Fallback: summary statistics across matched rows
  const matchedStats = profileDataset(filtered);
  return {
    summaryForAi: {
      matchedRows: matchedStats.rowCount,
      duplicateRows: matchedStats.duplicateRowCount,
      completenessPercent: matchedStats.completenessPercent,
      columns: matchedStats.columns.map((c) => ({
        name: c.name,
        type: c.type,
        missingCount: c.missingCount,
        mean: c.mean,
        median: c.median,
        min: c.min,
        max: c.max,
        topValue: c.topValues?.[0] ?? null,
      })),
    },
  };
}

export function buildComputedHighlights(rows: DataRow[], stats: DatasetStats): Array<Record<string, unknown>> {
  const highlights: Array<Record<string, unknown>> = [];
  const catCols = stats.columns.filter((c) => c.type === 'string' && c.uniqueCount >= 2 && c.uniqueCount <= 12);
  const numCols = stats.columns.filter((c) => c.type === 'number');

  for (const cat of catCols.slice(0, 2)) {
    for (const num of numCols.slice(0, 2)) {
      const spec: ChartSpec = {
        id: `hl-${cat.name}-${num.name}`,
        title: `${num.name} by ${cat.name}`,
        description: '',
        chartType: 'bar',
        xColumn: cat.name,
        yColumn: num.name,
        aggregation: 'sum',
        sortBy: 'value_desc',
        limit: 5,
      };
      const aggData = buildChartData(rows, spec);
      if (aggData.length > 0) {
        highlights.push({
          breakdown: `${num.name} (sum) by ${cat.name}`,
          top: aggData.slice(0, 3),
          bottom: aggData[aggData.length - 1],
        });
      }
    }
  }

  // Correlations between first few numeric columns
  for (let i = 0; i < Math.min(numCols.length, 3); i++) {
    for (let j = i + 1; j < Math.min(numCols.length, 4); j++) {
      const r = computePearsonCorrelation(rows, numCols[i].name, numCols[j].name);
      if (r !== null && Math.abs(r) >= 0.35) {
        highlights.push({
          correlation: `${numCols[i].name} vs ${numCols[j].name}`,
          pearsonR: r,
        });
      }
    }
  }

  return highlights;
}

export function exportRowsToCsv(rows: DataRow[], filename: string) {
  const csv = Papa.unparse(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
