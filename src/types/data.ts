export type ColumnType = 'number' | 'string' | 'date' | 'boolean';
export type DateGranularity = 'day' | 'month' | 'year';

export type DataRow = Record<string, string | number | boolean | null>;

export interface ColumnProfile {
  name: string;
  type: ColumnType;
  missingCount: number;
  missingPercent: number;
  uniqueCount: number;
  sampleValues: string[];
  // Numeric stats
  mean?: number;
  median?: number;
  min?: number;
  max?: number;
  stdDev?: number;
  // Date stats
  minDate?: string;
  maxDate?: string;
  // Categorical stats
  topValues?: Array<{ value: string; count: number }>;
  // Quality hints
  whitespaceIssues?: number;
  numericLikeStringCount?: number;
  outlierCount?: number;
}

export interface DatasetStats {
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  totalMissingCells: number;
  missingCellPercent: number;
  completenessPercent: number;
  columns: ColumnProfile[];
}

export interface DatasetState {
  name: string;
  source: 'upload' | 'sample-sales' | 'sample-hr';
  fileFormat: string;
  rawRows: DataRow[];
  rows: DataRow[];
  originalStats: DatasetStats;
  stats: DatasetStats;
  isCleaned: boolean;
  lastCleanedAt?: string;
  changeLog: CleaningLogEntry[];
  cleaningPlan?: CleaningPlan;
  sheetNames?: string[];
  activeSheet?: string;
  truncatedWarning?: string;
  maskedFieldCount?: number;
}

export interface CleaningColumnRule {
  column: string;
  targetType: ColumnType;
  nullStrategy: 'keep' | 'drop_row' | 'fill_mean' | 'fill_median' | 'fill_mode' | 'fill_unknown' | 'fill_zero';
  trimWhitespace: boolean;
  normalizeCase?: 'none' | 'title' | 'lower';
  rationale: string;
}

export interface CleaningPlan {
  removeDuplicates: boolean;
  summary: string;
  rules: CleaningColumnRule[];
}

export interface CleaningLogEntry {
  id: string;
  category: 'duplicates' | 'nulls' | 'type_fix' | 'formatting';
  column?: string;
  action: string;
  before: string;
  after: string;
  affectedRows: number;
}

export type ChartType = 'bar' | 'line' | 'pie' | 'histogram' | 'scatter';
export type AggregationType = 'sum' | 'avg' | 'count' | 'min' | 'max' | 'none';

export interface ChartSpec {
  id: string;
  title: string;
  description: string;
  chartType: ChartType;
  xColumn: string;
  yColumn?: string;
  aggregation: AggregationType;
  sortBy?: 'value_desc' | 'value_asc' | 'label_asc' | 'none';
  limit?: number;
  bins?: number;
  dateGranularity?: DateGranularity;
  insight?: string;
}

export interface ThinkingStep {
  phase: string;
  attempt: number;
  status: 'info' | 'warning' | 'success' | 'error';
  message: string;
  detail?: string;
  durationMs?: number;
}

export interface QueryFilter {
  column: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'gt' | 'gte' | 'lt' | 'lte';
  value: string;
}

export interface StructuredQueryPlan {
  intent: string;
  responseMode: 'text' | 'table' | 'chart';
  operation: 'aggregate' | 'filter_rows' | 'summary' | 'correlation' | 'top_n' | 'top_n_then_best';
  groupBy?: string;
  secondaryGroupBy?: string;
  secondaryLimit?: number;
  metricColumn?: string;
  aggregation?: AggregationType;
  sortBy?: 'value_desc' | 'value_asc' | 'label_asc' | 'none';
  limit?: number;
  dateGranularity?: DateGranularity;
  filters?: QueryFilter[];
  chartType?: ChartType;
  chartTitle?: string;
  tableColumns?: string[];
  reasoning?: string;
}

export interface ComputedTableResult {
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
  totalMatchedRows: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  responseMode?: 'text' | 'table' | 'chart';
  chartSpec?: ChartSpec;
  tableResult?: ComputedTableResult;
  queryPlan?: StructuredQueryPlan;
  thinkingSteps?: ThinkingStep[];
  followUps?: string[];
  error?: string;
  retryQuestion?: string;
}

export interface InsightReport {
  title: string;
  generatedAt: string;
  executiveSummary: string;
  keyTrends: Array<{ heading: string; detail: string; metric?: string }>;
  outliers: Array<{ heading: string; detail: string; severity: 'low' | 'medium' | 'high' }>;
  recommendations: Array<{ heading: string; action: string; impact: string }>;
  markdown: string;
  thinkingSteps: ThinkingStep[];
}

export type ActiveTab = 'overview' | 'clean' | 'analysis' | 'ask' | 'report';
export type ThinkingLevel = 'low' | 'medium' | 'high';

export interface AppSettings {
  thinkingLevel: ThinkingLevel;
  maxCharts: number;
  sampleRowLimit: number;
  showOutlierFlags: boolean;
}
