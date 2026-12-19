import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { maskSampleRowsForAI } from './src/lib/piiMask.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = (process.env.GEMINI_MODEL || 'gemini-helium').trim();
const FALLBACK_MODEL_NAME = (process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite').trim();
const MAX_ATTEMPTS = 3;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface ThinkingStepPayload {
  phase: string;
  attempt: number;
  status: 'info' | 'warning' | 'success' | 'error';
  message: string;
  detail?: string;
  durationMs?: number;
}

interface ColumnSummaryInput {
  name: string;
  type: 'number' | 'string' | 'date' | 'boolean';
  missingCount: number;
  missingPercent: number;
  uniqueCount: number;
  sampleValues: string[];
  mean?: number;
  median?: number;
  min?: number;
  max?: number;
  stdDev?: number;
  minDate?: string;
  maxDate?: string;
  topValues?: Array<{ value: string; count: number }>;
  whitespaceIssues?: number;
  numericLikeStringCount?: number;
  outlierCount?: number;
}

interface DatasetPayload {
  datasetName: string;
  schema: ColumnSummaryInput[];
  sampleRows: Array<Record<string, unknown>>;
  stats: {
    rowCount: number;
    columnCount: number;
    duplicateRowCount: number;
    totalMissingCells: number;
    missingCellPercent: number;
    completenessPercent: number;
  };
  thinkingLevel?: 'low' | 'medium' | 'high';
}

function getSafeThinkingLevel(level: unknown): 'low' | 'medium' | 'high' {
  if (level === 'low' || level === 'medium' || level === 'high') return level;
  return 'medium';
}

function sanitizeDatasetPayload(body: Record<string, unknown>): DatasetPayload | null {
  const datasetName = typeof body.datasetName === 'string' ? body.datasetName.slice(0, 120) : 'Dataset';
  const rawSchema = Array.isArray(body.schema) ? body.schema : null;
  const rawSamples = Array.isArray(body.sampleRows) ? body.sampleRows : null;
  const rawStats = body.stats && typeof body.stats === 'object' ? (body.stats as Record<string, unknown>) : null;

  if (!rawSchema || rawSchema.length === 0 || !rawStats) {
    return null;
  }

  const schema: ColumnSummaryInput[] = rawSchema.slice(0, 80).map((col) => {
    const c = col as Record<string, unknown>;
    const typeVal = c.type === 'number' || c.type === 'date' || c.type === 'boolean' ? c.type : 'string';
    return {
      name: String(c.name ?? '').slice(0, 120),
      type: typeVal,
      missingCount: Number(c.missingCount ?? 0),
      missingPercent: Number(c.missingPercent ?? 0),
      uniqueCount: Number(c.uniqueCount ?? 0),
      sampleValues: Array.isArray(c.sampleValues) ? c.sampleValues.slice(0, 6).map((v) => String(v).slice(0, 80)) : [],
      ...(typeof c.mean === 'number' ? { mean: c.mean } : {}),
      ...(typeof c.median === 'number' ? { median: c.median } : {}),
      ...(typeof c.min === 'number' ? { min: c.min } : {}),
      ...(typeof c.max === 'number' ? { max: c.max } : {}),
      ...(typeof c.stdDev === 'number' ? { stdDev: c.stdDev } : {}),
      ...(typeof c.minDate === 'string' ? { minDate: c.minDate } : {}),
      ...(typeof c.maxDate === 'string' ? { maxDate: c.maxDate } : {}),
      ...(Array.isArray(c.topValues)
        ? {
            topValues: c.topValues.slice(0, 6).map((tv) => {
              const t = tv as Record<string, unknown>;
              return { value: String(t.value ?? '').slice(0, 60), count: Number(t.count ?? 0) };
            }),
          }
        : {}),
      ...(typeof c.whitespaceIssues === 'number' ? { whitespaceIssues: c.whitespaceIssues } : {}),
      ...(typeof c.numericLikeStringCount === 'number'
        ? { numericLikeStringCount: c.numericLikeStringCount }
        : {}),
      ...(typeof c.outlierCount === 'number' ? { outlierCount: c.outlierCount } : {}),
    };
  });

  // Always cap sample rows sent to Gemini at 20 and auto-mask PII (defense-in-depth)
  const cappedSamples = (rawSamples ?? []).slice(0, 20).map((r) => {
    if (!r || typeof r !== 'object') return {};
    const out: Record<string, unknown> = {};
    for (const col of schema) {
      const val = (r as Record<string, unknown>)[col.name];
      out[col.name] = typeof val === 'string' ? val.slice(0, 120) : val ?? null;
    }
    return out;
  });
  const { maskedRows: sampleRows } = maskSampleRowsForAI(cappedSamples);

  return {
    datasetName,
    schema,
    sampleRows,
    stats: {
      rowCount: Number(rawStats.rowCount ?? 0),
      columnCount: Number(rawStats.columnCount ?? schema.length),
      duplicateRowCount: Number(rawStats.duplicateRowCount ?? 0),
      totalMissingCells: Number(rawStats.totalMissingCells ?? 0),
      missingCellPercent: Number(rawStats.missingCellPercent ?? 0),
      completenessPercent: Number(rawStats.completenessPercent ?? 100),
    },
    thinkingLevel: getSafeThinkingLevel(body.thinkingLevel),
  };
}

function buildCompactContext(payload: DatasetPayload): string {
  return JSON.stringify(
    {
      dataset: payload.datasetName,
      summary: payload.stats,
      columns: payload.schema,
      sampleRows: payload.sampleRows,
    },
    null,
    2
  );
}

function extractThoughtSummary(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const parts: string[] = [];
  for (const step of steps) {
    const s = step as { type?: string; summary?: Array<{ type?: string; text?: string }> };
    if (s?.type === 'thought' && Array.isArray(s.summary)) {
      const text = s.summary
        .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join('')
        .trim();
      if (text) parts.push(text);
    }
  }
  return parts.join('\n').trim();
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  return trimmed;
}

function isModelUnavailableError(err: unknown): boolean {
  const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return lower.includes('not_found') || lower.includes('404') || lower.includes('model not found') || lower.includes('not supported');
}

function formatApiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'The Gemini API key is not configured. Please verify your key in Settings > Secrets.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('401')) {
    return {
      status: 403,
      message: 'Authentication failed with Gemini. Please check your API key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API quota or rate limit reached. Wait a moment and click Retry, or check billing in Settings > Secrets.',
    };
  }
  if (lower.includes('fetch failed') || lower.includes('enotfound') || lower.includes('econnreset') || lower.includes('timeout')) {
    return {
      status: 503,
      message: 'Network error reaching the Gemini service. Please check your connection and click Retry.',
    };
  }
  return {
    status: 500,
    message: rawMessage || 'Unexpected error communicating with Gemini.',
  };
}

async function runStructuredWithRetry<T>(options: {
  phaseLabel: string;
  systemInstruction: string;
  initialPrompt: string;
  schema: Record<string, unknown>;
  thinkingLevel: 'low' | 'medium' | 'high';
  validate: (parsed: unknown) => { valid: true; data: T } | { valid: false; error: string };
}): Promise<{ data: T; thinkingSteps: ThinkingStepPayload[]; attempts: number }> {
  const thinkingSteps: ThinkingStepPayload[] = [];
  let lastError = '';

  let activeModel = MODEL_NAME;
  let usedFallback = false;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const startMs = Date.now();
    const prompt =
      attempt === 1
        ? options.initialPrompt
        : `${options.initialPrompt}\n\nPREVIOUS ATTEMPT ${attempt - 1} FAILED VALIDATION.\nError: ${lastError}\nPlease fix this exact issue and return strictly valid JSON matching the schema.`;

    thinkingSteps.push({
      phase: options.phaseLabel,
      attempt,
      status: 'info',
      message:
        attempt === 1
          ? `Calling Gemini (${activeModel}) with compact schema & masked sample context`
          : `Retrying attempt ${attempt}/${MAX_ATTEMPTS} (${activeModel}) with validation feedback`,
      detail: attempt > 1 ? `Previous error: ${lastError}` : undefined,
    });

    try {
      let interaction;
      try {
        interaction = await ai.interactions.create({
          model: activeModel,
          input: prompt,
          system_instruction: options.systemInstruction,
          generation_config: {
            thinking_level: options.thinkingLevel,
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: options.schema,
          },
          store: false,
        });
      } catch (primaryErr) {
        if (!usedFallback && FALLBACK_MODEL_NAME && FALLBACK_MODEL_NAME !== activeModel && isModelUnavailableError(primaryErr)) {
          usedFallback = true;
          const prevModel = activeModel;
          activeModel = FALLBACK_MODEL_NAME;
          thinkingSteps.push({
            phase: options.phaseLabel,
            attempt,
            status: 'warning',
            message: `Primary model "${prevModel}" unavailable; falling back to "${activeModel}"`,
          });
          interaction = await ai.interactions.create({
            model: activeModel,
            input: prompt,
            system_instruction: options.systemInstruction,
            generation_config: {
              thinking_level: options.thinkingLevel,
            },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: options.schema,
            },
            store: false,
          });
        } else {
          throw primaryErr;
        }
      }

      const durationMs = Date.now() - startMs;
      const thoughtSummary = extractThoughtSummary(interaction.steps);
      if (thoughtSummary) {
        thinkingSteps.push({
          phase: options.phaseLabel,
          attempt,
          status: 'info',
          message: 'Model reasoning summary',
          detail: thoughtSummary.slice(0, 900),
          durationMs,
        });
      }

      const rawOutput = interaction.output_text ?? '';
      if (!rawOutput.trim()) {
        lastError = 'Gemini returned an empty response.';
        thinkingSteps.push({
          phase: options.phaseLabel,
          attempt,
          status: 'warning',
          message: `Attempt ${attempt} failed: empty JSON response`,
          durationMs,
        });
        continue;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(extractJsonText(rawOutput));
      } catch (parseErr) {
        lastError = `Invalid JSON syntax: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`;
        thinkingSteps.push({
          phase: options.phaseLabel,
          attempt,
          status: 'warning',
          message: `Attempt ${attempt} produced invalid JSON`,
          detail: lastError,
          durationMs,
        });
        continue;
      }

      const validation = options.validate(parsed);
      if (!validation.valid) {
        lastError = validation.error;
        thinkingSteps.push({
          phase: options.phaseLabel,
          attempt,
          status: 'warning',
          message: `Attempt ${attempt} failed schema validation`,
          detail: lastError,
          durationMs,
        });
        continue;
      }

      thinkingSteps.push({
        phase: options.phaseLabel,
        attempt,
        status: 'success',
        message: `Validated structured output on attempt ${attempt}`,
        durationMs,
      });

      return { data: validation.data, thinkingSteps, attempts: attempt };
    } catch (apiErr) {
      const durationMs = Date.now() - startMs;
      const formatted = formatApiError(apiErr);
      // Do not retry auth or missing key errors
      if (formatted.status === 403 || !process.env.GEMINI_API_KEY) {
        thinkingSteps.push({
          phase: options.phaseLabel,
          attempt,
          status: 'error',
          message: formatted.message,
          durationMs,
        });
        throw apiErr;
      }
      lastError = formatted.message;
      thinkingSteps.push({
        phase: options.phaseLabel,
        attempt,
        status: 'warning',
        message: `Attempt ${attempt} encountered an API error`,
        detail: formatted.message,
        durationMs,
      });
      if (attempt === MAX_ATTEMPTS) {
        throw apiErr;
      }
    }
  }

  throw new Error(`Failed after ${MAX_ATTEMPTS} attempts: ${lastError}`);
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Lightweight per-IP sliding-window rate limiter for AI endpoints (30 req / min).
// Note: In-memory storage resets whenever the server process restarts.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const ipRequestLog = new Map<string, number[]>();

app.use('/api', (req: Request, res: Response, next) => {
  if (req.path === '/health') {
    next();
    return;
  }
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const timestamps = (ipRequestLog.get(key) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
    });
    return;
  }
  timestamps.push(now);
  ipRequestLog.set(key, timestamps);
  // Periodically prune stale IPs to avoid unbounded memory growth
  if (ipRequestLog.size > 500) {
    for (const [ip, list] of ipRequestLog.entries()) {
      const fresh = list.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) ipRequestLog.delete(ip);
      else ipRequestLog.set(ip, fresh);
    }
  }
  next();
});

// Ensure report files are always served with explicit UTF-8 charset
app.use((req: Request, res: Response, next) => {
  if (req.path.endsWith('.md')) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  } else if (req.path.endsWith('.html')) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
  }
  next();
});

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// 1. Auto-Clean Plan Endpoint
app.post('/api/clean-plan', async (req: Request, res: Response) => {
  const payload = sanitizeDatasetPayload(req.body ?? {});
  if (!payload) {
    res.status(400).json({ error: 'Invalid dataset summary payload.' });
    return;
  }

  const colNames = new Set(payload.schema.map((c) => c.name));
  const systemInstruction = [
    'You are DataGenius, a senior data quality engineer.',
    'Analyze the compact schema, missing counts, whitespace issues, numeric-like strings, duplicate count, and 20 sample rows.',
    'Recommend a safe, practical cleaning plan that improves data quality without discarding valid records unnecessarily.',
    'Rules:',
    '- Use exact column names from the provided schema.',
    '- Set removeDuplicates to true if duplicateRowCount > 0.',
    '- For numeric columns with missing values, prefer fill_median when outlierCount > 0 or fill_mean otherwise (or drop_row only if >0 and <3% missing and critical).',
    '- For categorical/string columns with missing values, prefer fill_mode or fill_unknown.',
    '- If numericLikeStringCount > 0, set targetType to "number" so currency/comma-formatted numbers are parsed.',
    '- Set trimWhitespace to true if whitespaceIssues > 0.',
    '- Keep summary and rationale concise, factual, and plain-language.',
  ].join('\n');

  const responseSchema = {
    type: 'object',
    properties: {
      removeDuplicates: { type: 'boolean' },
      summary: { type: 'string' },
      rules: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            column: { type: 'string' },
            targetType: { type: 'string', enum: ['number', 'string', 'date', 'boolean'] },
            nullStrategy: {
              type: 'string',
              enum: ['keep', 'drop_row', 'fill_mean', 'fill_median', 'fill_mode', 'fill_unknown', 'fill_zero'],
            },
            trimWhitespace: { type: 'boolean' },
            normalizeCase: { type: 'string', enum: ['none', 'title', 'lower'] },
            rationale: { type: 'string' },
          },
          required: ['column', 'targetType', 'nullStrategy', 'trimWhitespace', 'rationale'],
        },
      },
    },
    required: ['removeDuplicates', 'summary', 'rules'],
  };

  try {
    const result = await runStructuredWithRetry({
      phaseLabel: 'Data Cleaning Plan',
      systemInstruction,
      initialPrompt: `Inspect this dataset summary and produce a cleaning plan JSON:\n${buildCompactContext(payload)}`,
      schema: responseSchema,
      thinkingLevel: payload.thinkingLevel ?? 'medium',
      validate: (parsed) => {
        const obj = parsed as { removeDuplicates?: unknown; summary?: unknown; rules?: unknown };
        if (typeof obj?.removeDuplicates !== 'boolean' || typeof obj?.summary !== 'string' || !Array.isArray(obj?.rules)) {
          return { valid: false, error: 'Response must contain boolean removeDuplicates, string summary, and rules array.' };
        }
        const validStrategies = new Set(['keep', 'drop_row', 'fill_mean', 'fill_median', 'fill_mode', 'fill_unknown', 'fill_zero']);
        const validTypes = new Set(['number', 'string', 'date', 'boolean']);
        const cleanedRules = [];
        for (const r of obj.rules) {
          const rule = r as Record<string, unknown>;
          const col = String(rule.column ?? '');
          if (!colNames.has(col)) {
            return { valid: false, error: `Unknown column "${col}". Allowed columns: ${Array.from(colNames).join(', ')}` };
          }
          if (!validStrategies.has(String(rule.nullStrategy))) {
            return { valid: false, error: `Invalid nullStrategy "${String(rule.nullStrategy)}" for column "${col}".` };
          }
          if (!validTypes.has(String(rule.targetType))) {
            return { valid: false, error: `Invalid targetType "${String(rule.targetType)}" for column "${col}".` };
          }
          cleanedRules.push({
            column: col,
            targetType: rule.targetType as 'number' | 'string' | 'date' | 'boolean',
            nullStrategy: rule.nullStrategy as
              | 'keep'
              | 'drop_row'
              | 'fill_mean'
              | 'fill_median'
              | 'fill_mode'
              | 'fill_unknown'
              | 'fill_zero',
            trimWhitespace: Boolean(rule.trimWhitespace),
            normalizeCase:
              rule.normalizeCase === 'title' || rule.normalizeCase === 'lower' ? rule.normalizeCase : 'none',
            rationale: String(rule.rationale ?? '').slice(0, 220),
          });
        }
        return {
          valid: true,
          data: {
            removeDuplicates: obj.removeDuplicates,
            summary: obj.summary.slice(0, 500),
            rules: cleanedRules,
          },
        };
      },
    });

    res.json({ plan: result.data, thinkingSteps: result.thinkingSteps, attempts: result.attempts });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Auto Analysis Endpoint (4-6 charts)
app.post('/api/analyze', async (req: Request, res: Response) => {
  const payload = sanitizeDatasetPayload(req.body ?? {});
  if (!payload) {
    res.status(400).json({ error: 'Invalid dataset summary payload.' });
    return;
  }

  const maxCharts = Math.min(6, Math.max(4, Number(req.body?.maxCharts ?? 5)));
  const colMap = new Map(payload.schema.map((c) => [c.name, c]));
  const colNames = Array.from(colMap.keys());
  const numericCols = payload.schema.filter((c) => c.type === 'number').map((c) => c.name);
  const dateCols = payload.schema.filter((c) => c.type === 'date').map((c) => c.name);

  const systemInstruction = [
    'You are DataGenius, an autonomous business intelligence analyst.',
    `Propose between 4 and ${maxCharts} high-value, diverse visual analyses for this dataset.`,
    'You must return structured chart specifications using ONLY exact column names from the schema.',
    'Never output code. Use diverse chart types when appropriate: bar, line, pie, histogram, scatter.',
    'Strict chart rules:',
    '- "bar": categorical or date xColumn, numeric yColumn with sum/avg/min/max OR count aggregation (yColumn optional for count).',
    '- "line": date or ordered categorical xColumn, numeric yColumn with sum/avg aggregation.',
    '- "pie": low-cardinality categorical xColumn (ideally <= 8 unique values), sum/avg/count aggregation.',
    '- "histogram": numeric xColumn, aggregation "count", no yColumn needed, bins between 6 and 16.',
    '- "scatter": numeric xColumn AND numeric yColumn, aggregation "none".',
    '- Include a clear, non-generic business title, short description, and concise insight hypothesis.',
  ].join('\n');

  const responseSchema = {
    type: 'object',
    properties: {
      analyses: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            chartType: { type: 'string', enum: ['bar', 'line', 'pie', 'histogram', 'scatter'] },
            xColumn: { type: 'string' },
            yColumn: { type: 'string' },
            aggregation: { type: 'string', enum: ['sum', 'avg', 'count', 'min', 'max', 'none'] },
            sortBy: { type: 'string', enum: ['value_desc', 'value_asc', 'label_asc', 'none'] },
            limit: { type: 'integer' },
            bins: { type: 'integer' },
            dateGranularity: { type: 'string', enum: ['day', 'month', 'year'] },
            insight: { type: 'string' },
          },
          required: ['title', 'description', 'chartType', 'xColumn', 'aggregation', 'insight'],
        },
      },
    },
    required: ['analyses'],
  };

  try {
    const result = await runStructuredWithRetry({
      phaseLabel: 'Auto Analysis Planning',
      systemInstruction,
      initialPrompt: `Dataset summary (available columns: ${colNames.join(', ')}; numeric columns: ${numericCols.join(', ') || 'none'}; date columns: ${dateCols.join(', ') || 'none'}):\n${buildCompactContext(payload)}\n\nSuggest ${maxCharts} diverse chart analyses (aim for variety across bar, line, pie, histogram, scatter whenever the column types allow).`,
      schema: responseSchema,
      thinkingLevel: payload.thinkingLevel ?? 'medium',
      validate: (parsed) => {
        const obj = parsed as { analyses?: unknown };
        if (!Array.isArray(obj?.analyses) || obj.analyses.length < 4) {
          return { valid: false, error: 'analyses array must contain at least 4 valid chart specifications.' };
        }
        const validated = [];
        const allowedTypes = new Set(['bar', 'line', 'pie', 'histogram', 'scatter']);
        const allowedAggs = new Set(['sum', 'avg', 'count', 'min', 'max', 'none']);

        for (let i = 0; i < Math.min(obj.analyses.length, 6); i++) {
          const item = obj.analyses[i] as Record<string, unknown>;
          const chartType = String(item.chartType ?? '');
          const xColumn = String(item.xColumn ?? '');
          const yColumn = typeof item.yColumn === 'string' && item.yColumn.trim() ? item.yColumn.trim() : undefined;
          const aggregation = String(item.aggregation ?? 'sum');

          if (!allowedTypes.has(chartType)) {
            return { valid: false, error: `Chart #${i + 1} has invalid chartType "${chartType}".` };
          }
          if (!colMap.has(xColumn)) {
            return { valid: false, error: `Chart #${i + 1} references unknown xColumn "${xColumn}". Available: ${colNames.join(', ')}` };
          }
          if (yColumn && !colMap.has(yColumn)) {
            return { valid: false, error: `Chart #${i + 1} references unknown yColumn "${yColumn}". Available: ${colNames.join(', ')}` };
          }
          if (!allowedAggs.has(aggregation)) {
            return { valid: false, error: `Chart #${i + 1} has invalid aggregation "${aggregation}".` };
          }
          if (chartType === 'histogram' && colMap.get(xColumn)?.type !== 'number') {
            return { valid: false, error: `Histogram chart #${i + 1} requires a numeric xColumn. "${xColumn}" is ${colMap.get(xColumn)?.type}.` };
          }
          if (chartType === 'scatter') {
            if (!yColumn || colMap.get(xColumn)?.type !== 'number' || colMap.get(yColumn)?.type !== 'number') {
              return { valid: false, error: `Scatter chart #${i + 1} requires numeric xColumn and numeric yColumn.` };
            }
          }
          if ((chartType === 'bar' || chartType === 'line' || chartType === 'pie') && aggregation !== 'count' && (!yColumn || colMap.get(yColumn)?.type !== 'number')) {
            return { valid: false, error: `Chart #${i + 1} (${chartType}) with aggregation "${aggregation}" requires a numeric yColumn.` };
          }

          validated.push({
            id: `analysis-${i + 1}-${xColumn.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`,
            title: String(item.title ?? `Analysis ${i + 1}`).slice(0, 100),
            description: String(item.description ?? '').slice(0, 200),
            chartType: chartType as 'bar' | 'line' | 'pie' | 'histogram' | 'scatter',
            xColumn,
            yColumn,
            aggregation: (chartType === 'scatter' ? 'none' : chartType === 'histogram' ? 'count' : aggregation) as
              | 'sum'
              | 'avg'
              | 'count'
              | 'min'
              | 'max'
              | 'none',
            sortBy:
              item.sortBy === 'value_desc' || item.sortBy === 'value_asc' || item.sortBy === 'label_asc' || item.sortBy === 'none'
                ? item.sortBy
                : chartType === 'line'
                  ? 'label_asc'
                  : 'value_desc',
            limit: typeof item.limit === 'number' ? Math.max(3, Math.min(25, Math.round(item.limit))) : chartType === 'pie' ? 8 : 12,
            bins: typeof item.bins === 'number' ? Math.max(5, Math.min(20, Math.round(item.bins))) : 10,
            ...(item.dateGranularity === 'day' || item.dateGranularity === 'month' || item.dateGranularity === 'year'
              ? { dateGranularity: item.dateGranularity }
              : chartType === 'line'
                ? { dateGranularity: 'month' }
                : {}),
            insight: String(item.insight ?? '').slice(0, 260),
          });
        }

        return { valid: true, data: validated };
      },
    });

    res.json({ analyses: result.data, thinkingSteps: result.thinkingSteps, attempts: result.attempts });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Ask Your Data - Phase 1: Structured Query Plan (browser computes exact results over 100% of rows)
app.post('/api/ask/plan', async (req: Request, res: Response) => {
  const payload = sanitizeDatasetPayload(req.body ?? {});
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 600) : '';
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];

  if (!payload || !question) {
    res.status(400).json({ error: 'Please provide a question and dataset summary.' });
    return;
  }

  const colMap = new Map(payload.schema.map((c) => [c.name, c]));
  const colNames = Array.from(colMap.keys());

  const systemInstruction = [
    'You are DataGenius, a precise data query planner.',
    'You only see the schema, computed summary statistics, and 20 sample rows—never the full dataset.',
    'Your job is to translate the user question into a safe, declarative query plan JSON that the browser will execute accurately over ALL rows.',
    'Never output JavaScript, SQL, or code. Never invent column names.',
    'Choose responseMode:',
    '- "chart": when comparing groups, trends, distributions, or relationships (e.g., "highest sales by region", "trend over time", "relationship between X and Y").',
    '- "table": when listing top rows, filtered records, or detailed multi-column breakdowns.',
    '- "text": when asking a single summary or explanatory question.',
    'Rules:',
    '- If operation is "aggregate", set groupBy to an existing column and metricColumn (numeric) if aggregation != "count".',
    '- If chartType is "scatter", both groupBy (as x-axis) and metricColumn (as y-axis) must be numeric.',
    '- If chartType is "histogram", groupBy must be numeric and aggregation must be "count".',
    '- If the user asks "which X has the highest Y", use operation="aggregate", groupBy=X, metricColumn=Y, aggregation="sum" (or "avg" for rates/salaries/scores), sortBy="value_desc", limit=10, responseMode="chart", chartType="bar".',
    '- If the user asks a multi-step question like "top 3 regions, then their best product", use operation="top_n_then_best", groupBy=parent column (e.g. Region), limit=3, secondaryGroupBy=child column (e.g. Product_Category), secondaryLimit=1 (or 2-3 if asked for top N per group), metricColumn=metric, aggregation="sum" (or "avg"), responseMode="table".',
    '- For trend questions over date columns, set dateGranularity to "day", "month", or "year" matching the user request (default "month").',
    '- Only add filters when the user explicitly requests filtering by a value.',
  ].join('\n');

  const responseSchema = {
    type: 'object',
    properties: {
      intent: { type: 'string' },
      responseMode: { type: 'string', enum: ['text', 'table', 'chart'] },
      operation: { type: 'string', enum: ['aggregate', 'filter_rows', 'summary', 'correlation', 'top_n', 'top_n_then_best'] },
      groupBy: { type: 'string' },
      secondaryGroupBy: { type: 'string' },
      secondaryLimit: { type: 'integer' },
      metricColumn: { type: 'string' },
      aggregation: { type: 'string', enum: ['sum', 'avg', 'count', 'min', 'max', 'none'] },
      sortBy: { type: 'string', enum: ['value_desc', 'value_asc', 'label_asc', 'none'] },
      limit: { type: 'integer' },
      dateGranularity: { type: 'string', enum: ['day', 'month', 'year'] },
      filters: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            column: { type: 'string' },
            operator: { type: 'string', enum: ['equals', 'not_equals', 'contains', 'gt', 'gte', 'lt', 'lte'] },
            value: { type: 'string' },
          },
          required: ['column', 'operator', 'value'],
        },
      },
      chartType: { type: 'string', enum: ['bar', 'line', 'pie', 'histogram', 'scatter'] },
      chartTitle: { type: 'string' },
      tableColumns: { type: 'array', items: { type: 'string' } },
      reasoning: { type: 'string' },
    },
    required: ['intent', 'responseMode', 'operation', 'reasoning'],
  };

  const historyText = history
    .map((m: unknown) => {
      const msg = m as { role?: string; content?: string };
      return `${msg.role === 'user' ? 'User' : 'Analyst'}: ${String(msg.content ?? '').slice(0, 260)}`;
    })
    .join('\n');

  try {
    const result = await runStructuredWithRetry({
      phaseLabel: 'Query Planning',
      systemInstruction,
      initialPrompt: `Dataset context (allowed columns: ${colNames.join(', ')}):\n${buildCompactContext(payload)}\n\n${historyText ? `Recent conversation:\n${historyText}\n\n` : ''}User question: "${question}"`,
      schema: responseSchema,
      thinkingLevel: payload.thinkingLevel ?? 'medium',
      validate: (parsed) => {
        const q = parsed as Record<string, unknown>;
        const responseMode = q.responseMode === 'chart' || q.responseMode === 'table' || q.responseMode === 'text' ? q.responseMode : null;
        const operation =
          q.operation === 'aggregate' ||
          q.operation === 'filter_rows' ||
          q.operation === 'summary' ||
          q.operation === 'correlation' ||
          q.operation === 'top_n' ||
          q.operation === 'top_n_then_best'
            ? q.operation
            : null;
        if (!responseMode || !operation) {
          return { valid: false, error: 'Missing valid responseMode or operation.' };
        }
        const groupBy = typeof q.groupBy === 'string' && q.groupBy.trim() ? q.groupBy.trim() : undefined;
        const secondaryGroupBy =
          typeof q.secondaryGroupBy === 'string' && q.secondaryGroupBy.trim() ? q.secondaryGroupBy.trim() : undefined;
        const metricColumn = typeof q.metricColumn === 'string' && q.metricColumn.trim() ? q.metricColumn.trim() : undefined;

        if (groupBy && !colMap.has(groupBy)) {
          return { valid: false, error: `Unknown groupBy column "${groupBy}". Available: ${colNames.join(', ')}` };
        }
        if (secondaryGroupBy && !colMap.has(secondaryGroupBy)) {
          return { valid: false, error: `Unknown secondaryGroupBy column "${secondaryGroupBy}". Available: ${colNames.join(', ')}` };
        }
        if (metricColumn && !colMap.has(metricColumn)) {
          return { valid: false, error: `Unknown metricColumn "${metricColumn}". Available: ${colNames.join(', ')}` };
        }
        if (Array.isArray(q.filters)) {
          for (const f of q.filters) {
            const filterObj = f as Record<string, unknown>;
            const col = String(filterObj.column ?? '');
            if (!colMap.has(col)) {
              return { valid: false, error: `Unknown filter column "${col}". Available: ${colNames.join(', ')}` };
            }
          }
        }
        if ((operation === 'aggregate' || operation === 'top_n_then_best') && !groupBy) {
          return { valid: false, error: `operation "${operation}" requires a valid groupBy column.` };
        }
        if (operation === 'top_n_then_best' && !secondaryGroupBy) {
          return { valid: false, error: 'operation "top_n_then_best" requires a valid secondaryGroupBy column.' };
        }
        if ((operation === 'aggregate' || operation === 'top_n_then_best') && q.aggregation !== 'count' && (!metricColumn || colMap.get(metricColumn)?.type !== 'number')) {
          return { valid: false, error: `${operation} with aggregation "${String(q.aggregation)}" requires a numeric metricColumn.` };
        }
        if (operation === 'correlation' && (!groupBy || !metricColumn || colMap.get(groupBy)?.type !== 'number' || colMap.get(metricColumn)?.type !== 'number')) {
          return { valid: false, error: 'Correlation operation requires both groupBy and metricColumn to be numeric.' };
        }

        const tableColumns = Array.isArray(q.tableColumns)
          ? q.tableColumns.map((c) => String(c)).filter((c) => colMap.has(c)).slice(0, 8)
          : undefined;

        return {
          valid: true,
          data: {
            intent: String(q.intent ?? question).slice(0, 180),
            responseMode,
            operation,
            groupBy,
            secondaryGroupBy,
            secondaryLimit: typeof q.secondaryLimit === 'number' ? Math.max(1, Math.min(5, Math.round(q.secondaryLimit))) : 1,
            metricColumn,
            aggregation:
              q.aggregation === 'sum' ||
              q.aggregation === 'avg' ||
              q.aggregation === 'count' ||
              q.aggregation === 'min' ||
              q.aggregation === 'max' ||
              q.aggregation === 'none'
                ? q.aggregation
                : 'sum',
            sortBy:
              q.sortBy === 'value_desc' || q.sortBy === 'value_asc' || q.sortBy === 'label_asc' || q.sortBy === 'none'
                ? q.sortBy
                : 'value_desc',
            limit: typeof q.limit === 'number' ? Math.max(1, Math.min(30, Math.round(q.limit))) : 12,
            dateGranularity:
              q.dateGranularity === 'day' || q.dateGranularity === 'month' || q.dateGranularity === 'year'
                ? q.dateGranularity
                : undefined,
            filters: Array.isArray(q.filters)
              ? q.filters.slice(0, 5).map((f) => {
                  const fo = f as Record<string, unknown>;
                  return {
                    column: String(fo.column),
                    operator: String(fo.operator) as 'equals' | 'not_equals' | 'contains' | 'gt' | 'gte' | 'lt' | 'lte',
                    value: String(fo.value ?? '').slice(0, 100),
                  };
                })
              : [],
            chartType:
              q.chartType === 'bar' ||
              q.chartType === 'line' ||
              q.chartType === 'pie' ||
              q.chartType === 'histogram' ||
              q.chartType === 'scatter'
                ? q.chartType
                : 'bar',
            chartTitle: typeof q.chartTitle === 'string' ? q.chartTitle.slice(0, 100) : undefined,
            tableColumns,
            reasoning: String(q.reasoning ?? '').slice(0, 300),
          },
        };
      },
    });

    res.json({ plan: result.data, thinkingSteps: result.thinkingSteps, attempts: result.attempts });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Ask Your Data - Phase 2: Grounded Answer Synthesis using exact computed table from full dataset
app.post('/api/ask/answer', async (req: Request, res: Response) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 600) : '';
  const datasetName = typeof req.body?.datasetName === 'string' ? req.body.datasetName.slice(0, 120) : 'Dataset';
  const rowCount = Number(req.body?.rowCount ?? 0);
  const queryPlan = req.body?.queryPlan ?? {};
  const computedResult = req.body?.computedResult ?? {};
  const thinkingLevel = getSafeThinkingLevel(req.body?.thinkingLevel);

  if (!question) {
    res.status(400).json({ error: 'Missing question.' });
    return;
  }

  const systemInstruction = [
    'You are DataGenius, an executive data analyst answering a user question.',
    'Write a crisp, accurate, directly helpful answer grounded strictly in the computed full-dataset results provided below.',
    'Cite exact numbers from the computed result (do not invent or round away critical distinctions).',
    'Include 2-3 concise follow-up question suggestions tailored to the same dataset.',
  ].join('\n');

  const responseSchema = {
    type: 'object',
    properties: {
      answer: { type: 'string' },
      followUps: { type: 'array', items: { type: 'string' } },
    },
    required: ['answer', 'followUps'],
  };

  try {
    const result = await runStructuredWithRetry({
      phaseLabel: 'Answer Synthesis',
      systemInstruction,
      initialPrompt: `Dataset: "${datasetName}" (${rowCount} total rows)\nUser Question: "${question}"\nExecuted Query Plan: ${JSON.stringify(queryPlan)}\nExact Computed Result from ALL rows: ${JSON.stringify(computedResult).slice(0, 12000)}`,
      schema: responseSchema,
      thinkingLevel: thinkingLevel === 'high' ? 'medium' : 'low',
      validate: (parsed) => {
        const obj = parsed as { answer?: unknown; followUps?: unknown };
        if (typeof obj?.answer !== 'string' || !obj.answer.trim()) {
          return { valid: false, error: 'answer must be a non-empty string.' };
        }
        const followUps = Array.isArray(obj.followUps)
          ? obj.followUps.map((q) => String(q).slice(0, 120)).filter(Boolean).slice(0, 3)
          : [];
        return { valid: true, data: { answer: obj.answer.trim(), followUps } };
      },
    });

    res.json({
      answer: result.data.answer,
      followUps: result.data.followUps,
      thinkingSteps: result.thinkingSteps,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Executive Insights Report Endpoint
app.post('/api/report', async (req: Request, res: Response) => {
  const payload = sanitizeDatasetPayload(req.body ?? {});
  if (!payload) {
    res.status(400).json({ error: 'Invalid dataset summary payload.' });
    return;
  }

  const cleaningSummary = typeof req.body?.cleaningSummary === 'string' ? req.body.cleaningSummary.slice(0, 800) : 'No cleaning applied yet.';
  const computedHighlights = Array.isArray(req.body?.computedHighlights) ? req.body.computedHighlights.slice(0, 12) : [];

  const systemInstruction = [
    'You are DataGenius, writing an executive data analytics report.',
    'Produce grounded insights strictly from the provided schema, statistics, computed highlights, and sample rows.',
    'Be specific, quantitative, and action-oriented. Do not fabricate metrics that are absent from the context.',
    'Include:',
    '- Clear executive report title',
    '- Concise executive summary (2-3 crisp sentences)',
    '- 3-5 keyTrends with quantitative backing',
    '- 2-4 outliers / data anomalies or quality risks with severity (low, medium, high)',
    '- 3-5 actionable recommendations with concrete expected impact',
  ].join('\n');

  const responseSchema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      executiveSummary: { type: 'string' },
      keyTrends: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            heading: { type: 'string' },
            detail: { type: 'string' },
            metric: { type: 'string' },
          },
          required: ['heading', 'detail'],
        },
      },
      outliers: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            heading: { type: 'string' },
            detail: { type: 'string' },
            severity: { type: 'string', enum: ['low', 'medium', 'high'] },
          },
          required: ['heading', 'detail', 'severity'],
        },
      },
      recommendations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            heading: { type: 'string' },
            action: { type: 'string' },
            impact: { type: 'string' },
          },
          required: ['heading', 'action', 'impact'],
        },
      },
    },
    required: ['title', 'executiveSummary', 'keyTrends', 'outliers', 'recommendations'],
  };

  try {
    const result = await runStructuredWithRetry({
      phaseLabel: 'Executive Report',
      systemInstruction,
      initialPrompt: `Dataset summary:\n${buildCompactContext(payload)}\n\nData cleaning notes: ${cleaningSummary}\n\nComputed highlights from full dataset:\n${JSON.stringify(computedHighlights, null, 2)}`,
      schema: responseSchema,
      thinkingLevel: payload.thinkingLevel ?? 'medium',
      validate: (parsed) => {
        const obj = parsed as Record<string, unknown>;
        if (
          typeof obj?.title !== 'string' ||
          typeof obj?.executiveSummary !== 'string' ||
          !Array.isArray(obj?.keyTrends) ||
          !Array.isArray(obj?.outliers) ||
          !Array.isArray(obj?.recommendations)
        ) {
          return { valid: false, error: 'Report must include title, executiveSummary, keyTrends, outliers, and recommendations arrays.' };
        }
        if (obj.keyTrends.length === 0 || obj.recommendations.length === 0) {
          return { valid: false, error: 'keyTrends and recommendations must each contain at least 1 item.' };
        }
        return {
          valid: true,
          data: {
            title: obj.title.slice(0, 140),
            executiveSummary: obj.executiveSummary.slice(0, 1200),
            keyTrends: obj.keyTrends.slice(0, 6).map((t) => {
              const item = t as Record<string, unknown>;
              return {
                heading: String(item.heading ?? '').slice(0, 120),
                detail: String(item.detail ?? '').slice(0, 500),
                ...(typeof item.metric === 'string' && item.metric.trim() ? { metric: item.metric.slice(0, 80) } : {}),
              };
            }),
            outliers: obj.outliers.slice(0, 5).map((o) => {
              const item = o as Record<string, unknown>;
              const sev = item.severity === 'high' || item.severity === 'medium' || item.severity === 'low' ? item.severity : 'medium';
              return {
                heading: String(item.heading ?? '').slice(0, 120),
                detail: String(item.detail ?? '').slice(0, 500),
                severity: sev as 'low' | 'medium' | 'high',
              };
            }),
            recommendations: obj.recommendations.slice(0, 6).map((r) => {
              const item = r as Record<string, unknown>;
              return {
                heading: String(item.heading ?? '').slice(0, 120),
                action: String(item.action ?? '').slice(0, 500),
                impact: String(item.impact ?? '').slice(0, 260),
              };
            }),
          },
        };
      },
    });

    const d = result.data;
    const generatedAt = new Date().toISOString();
    const mdLines = [
      `# ${d.title}`,
      ``,
      `**Dataset:** ${payload.datasetName}  `,
      `**Rows:** ${payload.stats.rowCount.toLocaleString()} · **Columns:** ${payload.stats.columnCount} · **Completeness:** ${payload.stats.completenessPercent.toFixed(1)}%  `,
      `**Generated:** ${new Date(generatedAt).toLocaleString()}`,
      ``,
      `## Executive Summary`,
      ``,
      d.executiveSummary,
      ``,
      `## Key Trends`,
      ``,
      ...d.keyTrends.map((t) => `- **${t.heading}**${t.metric ? ` (${t.metric})` : ''}: ${t.detail}`),
      ``,
      `## Outliers & Anomalies`,
      ``,
      ...d.outliers.map((o) => `- **[${o.severity.toUpperCase()}] ${o.heading}**: ${o.detail}`),
      ``,
      `## Recommendations`,
      ``,
      ...d.recommendations.map((r, idx) => `${idx + 1}. **${r.heading}** — ${r.action} *Expected impact: ${r.impact}*`),
      ``,
      `---`,
      `*Data Cleaning Notes:* ${cleaningSummary}`,
      ``,
    ];

    res.json({
      report: {
        ...d,
        generatedAt,
        markdown: mdLines.join('\n'),
        thinkingSteps: result.thinkingSteps,
      },
      attempts: result.attempts,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DataGenius server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DataGenius server:', err);
  process.exit(1);
});
