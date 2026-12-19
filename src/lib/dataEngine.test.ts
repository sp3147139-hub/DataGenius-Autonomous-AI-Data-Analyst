import { describe, expect, it } from 'vitest';
import type { ChartSpec, DataRow, StructuredQueryPlan } from '../types/data';
import {
  applyCleaningPlan,
  buildChartData,
  buildLocalHeuristicCleaningPlan,
  computePearsonCorrelation,
  executeStructuredQuery,
  isDateLike,
  isMissingValue,
  parseNumericLike,
  profileDataset,
} from './dataEngine';
import { maskSampleRowsForAI } from './piiMask';

describe('dataEngine core helpers', () => {
  it('detects missing values consistently', () => {
    expect(isMissingValue(null)).toBe(true);
    expect(isMissingValue(undefined)).toBe(true);
    expect(isMissingValue('')).toBe(true);
    expect(isMissingValue(' N/A ')).toBe(true);
    expect(isMissingValue('null')).toBe(true);
    expect(isMissingValue('-')).toBe(true);
    expect(isMissingValue(Number.NaN)).toBe(true);
    expect(isMissingValue(0)).toBe(false);
    expect(isMissingValue('East')).toBe(false);
  });

  it('parses currency, comma-formatted, and percentage strings into numbers', () => {
    expect(parseNumericLike('$12,450.75')).toBe(12450.75);
    expect(parseNumericLike('€3,000')).toBe(3000);
    expect(parseNumericLike('15%')).toBe(15);
    expect(parseNumericLike(' -42.5 ')).toBe(-42.5);
    expect(parseNumericLike('abc')).toBeNull();
  });

  it('detects ISO and common text date formats without flagging numbers', () => {
    expect(isDateLike('2026-04-15')).toBe(true);
    expect(isDateLike('Jan 12, 2026')).toBe(true);
    expect(isDateLike('123456')).toBe(false);
    expect(isDateLike(20260415)).toBe(false);
  });
});

describe('profileDataset and applyCleaningPlan', () => {
  const dirtyRows: DataRow[] = [
    { Region: ' North ', Product: 'Alpha', Revenue: '$1,000', Date: '2026-01-05' },
    { Region: 'North', Product: 'Alpha', Revenue: '$1,000', Date: '2026-01-05' },
    { Region: 'South', Product: 'Beta', Revenue: '$2,000', Date: '2026-01-12' },
    { Region: 'South', Product: 'Gamma', Revenue: null, Date: '2026-02-01' },
    { Region: null, Product: 'Alpha', Revenue: '$3,000', Date: '2026-02-20' },
  ];

  it('profiles duplicates, missing cells, whitespace issues, and numeric-like strings', () => {
    const stats = profileDataset(dirtyRows);
    expect(stats.rowCount).toBe(5);
    expect(stats.columnCount).toBe(4);
    expect(stats.duplicateRowCount).toBe(1);
    expect(stats.totalMissingCells).toBe(2);

    const region = stats.columns.find((c) => c.name === 'Region')!;
    expect(region.whitespaceIssues).toBe(1);
    expect(region.missingCount).toBe(1);

    const revenue = stats.columns.find((c) => c.name === 'Revenue')!;
    expect(revenue.type).toBe('number');
    expect(revenue.numericLikeStringCount).toBe(4);

    const dateCol = stats.columns.find((c) => c.name === 'Date')!;
    expect(dateCol.type).toBe('date');
  });

  it('deduplicates, trims whitespace, parses currency strings, and imputes nulls', () => {
    const before = profileDataset(dirtyRows);
    const plan = buildLocalHeuristicCleaningPlan(before);
    const { cleanedRows, changeLog, afterStats } = applyCleaningPlan(dirtyRows, before, plan);

    expect(cleanedRows.length).toBe(4);
    expect(afterStats.duplicateRowCount).toBe(0);
    expect(afterStats.totalMissingCells).toBe(0);
    expect(cleanedRows[0].Region).toBe('North');
    expect(typeof cleanedRows[0].Revenue).toBe('number');
    expect(cleanedRows[0].Revenue).toBe(1000);
    expect(changeLog.length).toBeGreaterThanOrEqual(4);
  });
});

describe('buildChartData date granularity', () => {
  const datedRows: DataRow[] = [
    { Date: '2025-01-05', Sales: 100 },
    { Date: '2025-01-19', Sales: 150 },
    { Date: '2025-02-02', Sales: 200 },
    { Date: '2026-01-10', Sales: 300 },
  ];

  const baseSpec: ChartSpec = {
    id: 'c1',
    title: 'Sales Trend',
    description: '',
    chartType: 'line',
    xColumn: 'Date',
    yColumn: 'Sales',
    aggregation: 'sum',
  };

  it('groups date series by day, month, and year', () => {
    const byDay = buildChartData(datedRows, { ...baseSpec, dateGranularity: 'day' });
    expect(byDay.map((d) => d.label)).toEqual(['2025-01-05', '2025-01-19', '2025-02-02', '2026-01-10']);

    const byMonth = buildChartData(datedRows, { ...baseSpec, dateGranularity: 'month' });
    expect(byMonth).toHaveLength(3);
    expect(byMonth[0]).toMatchObject({ label: '2025-01', value: 250 });

    const byYear = buildChartData(datedRows, { ...baseSpec, dateGranularity: 'year' });
    expect(byYear).toHaveLength(2);
    expect(byYear[0]).toMatchObject({ label: '2025', value: 450 });
    expect(byYear[1]).toMatchObject({ label: '2026', value: 300 });
  });
});

describe('executeStructuredQuery & correlation', () => {
  const salesRows: DataRow[] = [
    { Region: 'North', Product: 'Suite', Revenue: 500 },
    { Region: 'North', Product: 'Addon', Revenue: 150 },
    { Region: 'South', Product: 'Cloud', Revenue: 400 },
    { Region: 'South', Product: 'Suite', Revenue: 100 },
    { Region: 'East', Product: 'Addon', Revenue: 250 },
    { Region: 'West', Product: 'Cloud', Revenue: 50 },
  ];

  it('supports two-step top_n_then_best queries accurately', () => {
    const stats = profileDataset(salesRows);
    const plan: StructuredQueryPlan = {
      intent: 'Top 2 regions and their best product',
      responseMode: 'table',
      operation: 'top_n_then_best',
      groupBy: 'Region',
      secondaryGroupBy: 'Product',
      secondaryLimit: 1,
      metricColumn: 'Revenue',
      aggregation: 'sum',
      sortBy: 'value_desc',
      limit: 2,
    };

    const res = executeStructuredQuery(salesRows, stats, plan);
    expect(res.tableResult?.rows).toHaveLength(2);
    expect(res.tableResult?.rows[0]).toMatchObject({
      Region: 'North',
      Region_Total: 650,
      Product: 'Suite',
      SUM_Revenue: 500,
    });
    expect(res.tableResult?.rows[1]).toMatchObject({
      Region: 'South',
      Region_Total: 500,
      Product: 'Cloud',
      SUM_Revenue: 400,
    });
  });

  it('applies numeric and text filters deterministically', () => {
    const stats = profileDataset(salesRows);
    const res = executeStructuredQuery(salesRows, stats, {
      intent: 'Filter high-value North orders',
      responseMode: 'table',
      operation: 'filter_rows',
      filters: [
        { column: 'Region', operator: 'equals', value: 'north' },
        { column: 'Revenue', operator: 'gt', value: '200' },
      ],
      tableColumns: ['Region', 'Product', 'Revenue'],
    });
    expect(res.tableResult?.totalMatchedRows).toBe(1);
    expect(res.tableResult?.rows[0].Product).toBe('Suite');
  });

  it('computes exact Pearson correlation coefficient', () => {
    const linear: DataRow[] = [
      { X: 1, Y: 2 },
      { X: 2, Y: 4 },
      { X: 3, Y: 6 },
      { X: 4, Y: 8 },
    ];
    expect(computePearsonCorrelation(linear, 'X', 'Y')).toBe(1);
  });
});

describe('maskSampleRowsForAI PII protection', () => {
  it('masks emails, phone numbers, SSNs, long numeric IDs, and sensitive ID columns', () => {
    const raw = [
      {
        Order_ID: 'ORD-987654',
        Customer_Email: 'alice.smith@example.com',
        Notes: 'Call 415-555-0199 or SSN 123-45-6789 ref 123456789012',
        Region: 'North America',
        Revenue: 1200,
      },
    ];
    const { maskedRows, maskedCount } = maskSampleRowsForAI(raw);
    expect(maskedCount).toBe(3);
    expect(maskedRows[0].Order_ID).toBe('ORD-****54');
    expect(maskedRows[0].Customer_Email).toBe('a***@example.com');
    expect(maskedRows[0].Notes).not.toContain('415-555-0199');
    expect(maskedRows[0].Notes).not.toContain('123-45-6789');
    expect(maskedRows[0].Notes).not.toContain('123456789012');
    expect(maskedRows[0].Region).toBe('North America');
    expect(maskedRows[0].Revenue).toBe(1200);
  });
});
