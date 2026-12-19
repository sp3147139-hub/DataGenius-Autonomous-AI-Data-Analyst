import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  FileText,
  Info,
  Menu,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  TableProperties,
  TrendingUp,
  Upload,
} from 'lucide-react';
import type {
  ActiveTab,
  AppSettings,
  ChartSpec,
  ChatMessage,
  CleaningPlan,
  DatasetState,
  InsightReport,
  StructuredQueryPlan,
  ThinkingStep,
} from './types/data';
import {
  applyCleaningPlan,
  buildComputedHighlights,
  executeStructuredQuery,
  parseUploadedFile,
  profileDataset,
} from './lib/dataEngine';
import { maskSampleRowsForAI } from './lib/piiMask';
import { buildHrSampleRows, buildSalesSampleRows } from './lib/sampleDatasets';
import { Sidebar } from './components/Sidebar';
import { OverviewTab } from './components/OverviewTab';
import { CleanDataTab } from './components/CleanDataTab';
import { AutoAnalysisTab } from './components/AutoAnalysisTab';
import { AskDataTab } from './components/AskDataTab';
import { ReportTab } from './components/ReportTab';

const SESSION_KEY = 'datagenius-session-v1';
const MAX_SESSION_BYTES = 3_500_000;

const TABS: Array<{ id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: TableProperties },
  { id: 'clean', label: 'Clean Data', icon: Sparkles },
  { id: 'analysis', label: 'Auto Analysis', icon: BarChart3 },
  { id: 'ask', label: 'Ask Your Data', icon: MessageSquare },
  { id: 'report', label: 'Report', icon: FileText },
];

function formatClientError(err: unknown, fallback: string): string {
  if (err instanceof TypeError && /fetch|network|failed/i.test(err.message)) {
    return 'Network error: unable to reach the DataGenius server. Check your connection and try again.';
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

function buildCompactApiPayload(dataset: DatasetState, settings: AppSettings) {
  const sampleLimit = Math.min(20, Math.max(1, settings.sampleRowLimit || 20));
  const { maskedRows, maskedCount } = maskSampleRowsForAI(dataset.rows.slice(0, sampleLimit));
  return {
    payload: {
      datasetName: dataset.name,
      schema: dataset.stats.columns,
      // Strictly send at most 20 PII-masked sample rows to Gemini — never the full file
      sampleRows: maskedRows,
      stats: {
        rowCount: dataset.stats.rowCount,
        columnCount: dataset.stats.columnCount,
        duplicateRowCount: dataset.stats.duplicateRowCount,
        totalMissingCells: dataset.stats.totalMissingCells,
        missingCellPercent: dataset.stats.missingCellPercent,
        completenessPercent: dataset.stats.completenessPercent,
      },
      thinkingLevel: settings.thinkingLevel,
    },
    maskedCount,
  };
}

interface StoredSession {
  dataset: DatasetState | null;
  analyses: ChartSpec[];
  chatMessages: ChatMessage[];
  report: InsightReport | null;
  activeTab: ActiveTab;
  settings: AppSettings;
}

function loadSavedSession(): Partial<StoredSession> | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('datagenius-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const savedSessionRef = useRef<Partial<StoredSession> | null | undefined>(undefined);
  if (savedSessionRef.current === undefined) {
    savedSessionRef.current = loadSavedSession();
  }
  const initial = savedSessionRef.current;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>(initial?.activeTab ?? 'overview');
  const [settings, setSettings] = useState<AppSettings>(
    initial?.settings ?? {
      thinkingLevel: 'medium',
      maxCharts: 5,
      sampleRowLimit: 20,
      showOutlierFlags: true,
    }
  );

  const [dataset, setDataset] = useState<DatasetState | null>(initial?.dataset ?? null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // Clean state
  const [isCleaning, setIsCleaning] = useState(false);
  const [cleanProgress, setCleanProgress] = useState<string>('');
  const [cleanError, setCleanError] = useState<string | null>(null);
  const [cleanSteps, setCleanSteps] = useState<ThinkingStep[]>([]);

  // Analysis state
  const [analyses, setAnalyses] = useState<ChartSpec[]>(Array.isArray(initial?.analyses) ? initial.analyses : []);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<string>('');
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisSteps, setAnalysisSteps] = useState<ThinkingStep[]>([]);

  // Ask state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(
    Array.isArray(initial?.chatMessages) ? initial.chatMessages : []
  );
  const [isAsking, setIsAsking] = useState(false);
  const [askProgress, setAskProgress] = useState<string>('');

  // Report state
  const [report, setReport] = useState<InsightReport | null>(initial?.report ?? null);
  const [isReporting, setIsReporting] = useState(false);
  const [reportProgress, setReportProgress] = useState<string>('');
  const [reportError, setReportError] = useState<string | null>(null);

  const heroFileInputRef = useRef<HTMLInputElement>(null);
  const uploadedFileRef = useRef<File | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('datagenius-theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  // Persist workspace session in localStorage so refreshing does not lose work
  useEffect(() => {
    if (!dataset) {
      setSessionNotice(null);
      try {
        localStorage.removeItem(SESSION_KEY);
      } catch {
        // Ignore storage errors
      }
      return;
    }

    try {
      const payload: StoredSession = {
        dataset,
        analyses,
        chatMessages,
        report,
        activeTab,
        settings,
      };
      const serialized = JSON.stringify(payload);
      if (serialized.length > MAX_SESSION_BYTES) {
        setSessionNotice(
          'This dataset is too large to auto-save in browser storage. It stays active until you close or refresh this tab.'
        );
        return;
      }
      localStorage.setItem(SESSION_KEY, serialized);
      setSessionNotice(null);
    } catch {
      setSessionNotice(
        'Browser storage is full, so this session could not be auto-saved locally.'
      );
    }
  }, [dataset, analyses, chatMessages, report, activeTab, settings]);

  const resetDerivedOutputs = useCallback(() => {
    setCleanError(null);
    setCleanSteps([]);
    setAnalyses([]);
    setAnalysisError(null);
    setAnalysisSteps([]);
    setChatMessages([]);
    setReport(null);
    setReportError(null);
  }, []);

  const activateDataset = useCallback(
    (
      name: string,
      rows: DatasetState['rawRows'],
      source: DatasetState['source'],
      fileFormat: string,
      meta?: { sheetNames?: string[]; activeSheet?: string; truncatedWarning?: string }
    ) => {
      const stats = profileDataset(rows);
      const { maskedCount } = maskSampleRowsForAI(rows.slice(0, 20));
      setDataset({
        name,
        source,
        fileFormat,
        rawRows: rows,
        rows,
        originalStats: stats,
        stats,
        isCleaned: false,
        changeLog: [],
        sheetNames: meta?.sheetNames,
        activeSheet: meta?.activeSheet,
        truncatedWarning: meta?.truncatedWarning,
        maskedFieldCount: maskedCount,
      });
      resetDerivedOutputs();
      setUploadError(null);
      setActiveTab('overview');
    },
    [resetDerivedOutputs]
  );

  const handleUploadFile = useCallback(
    async (file: File) => {
      setIsUploading(true);
      setUploadError(null);
      try {
        const parsed = await parseUploadedFile(file);
        uploadedFileRef.current = parsed.sheetNames && parsed.sheetNames.length > 1 ? file : null;
        activateDataset(file.name, parsed.rows, 'upload', parsed.format, {
          sheetNames: parsed.sheetNames,
          activeSheet: parsed.activeSheet,
          truncatedWarning: parsed.truncatedWarning,
        });
      } catch (err) {
        setUploadError(formatClientError(err, 'Unable to read this file.'));
      } finally {
        setIsUploading(false);
      }
    },
    [activateDataset]
  );

  const handleSelectExcelSheet = useCallback(
    async (sheetName: string) => {
      const file = uploadedFileRef.current;
      if (!file) {
        setUploadError('To switch Excel sheets after refreshing the page, please re-upload the workbook.');
        return;
      }
      setIsUploading(true);
      setUploadError(null);
      try {
        const parsed = await parseUploadedFile(file, sheetName);
        activateDataset(file.name, parsed.rows, 'upload', parsed.format, {
          sheetNames: parsed.sheetNames,
          activeSheet: parsed.activeSheet,
          truncatedWarning: parsed.truncatedWarning,
        });
      } catch (err) {
        setUploadError(formatClientError(err, `Unable to load sheet "${sheetName}".`));
      } finally {
        setIsUploading(false);
      }
    },
    [activateDataset]
  );

  const handleLoadSample = useCallback(
    (sample: 'sales' | 'hr') => {
      uploadedFileRef.current = null;
      if (sample === 'sales') {
        activateDataset('global_sales_2026.csv', buildSalesSampleRows(), 'sample-sales', 'CSV');
      } else {
        activateDataset('people_hr_analytics.csv', buildHrSampleRows(), 'sample-hr', 'CSV');
      }
    },
    [activateDataset]
  );

  const handleClearData = useCallback(() => {
    uploadedFileRef.current = null;
    setDataset(null);
    resetDerivedOutputs();
    setUploadError(null);
    setSessionNotice(null);
    setActiveTab('overview');
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
  }, [resetDerivedOutputs]);

  const handleAutoClean = useCallback(async () => {
    if (!dataset) return;
    setIsCleaning(true);
    setCleanProgress('Masking sample PII & planning cleaning rules…');
    setCleanError(null);
    setCleanSteps([]);

    try {
      const { payload, maskedCount } = buildCompactApiPayload(dataset, settings);
      const response = await fetch('/api/clean-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error || 'Failed to generate cleaning plan.');
      }

      const plan = json.plan as CleaningPlan;
      const steps: ThinkingStep[] = Array.isArray(json.thinkingSteps) ? json.thinkingSteps : [];

      setCleanProgress(`Applying cleaning rules across ${dataset.rawRows.length.toLocaleString()} rows…`);
      // Always clean deterministically starting from rawRows so re-running stays predictable
      const result = applyCleaningPlan(dataset.rawRows, dataset.originalStats, plan);
      setCleanSteps([
        ...steps,
        {
          phase: 'Local Execution',
          attempt: 1,
          status: 'success',
          message: `Applied ${result.changeLog.length} cleaning step(s) across ${dataset.rawRows.length.toLocaleString()} raw rows`,
        },
      ]);

      setDataset((prev) =>
        prev
          ? {
              ...prev,
              rows: result.cleanedRows,
              stats: result.afterStats,
              isCleaned: true,
              lastCleanedAt: new Date().toISOString(),
              changeLog: result.changeLog,
              cleaningPlan: plan,
              maskedFieldCount: maskedCount,
            }
          : null
      );
    } catch (err) {
      setCleanError(formatClientError(err, 'Auto-clean failed.'));
    } finally {
      setIsCleaning(false);
      setCleanProgress('');
    }
  }, [dataset, settings]);

  const handleResetRaw = useCallback(() => {
    if (!dataset) return;
    setDataset({
      ...dataset,
      rows: dataset.rawRows,
      stats: dataset.originalStats,
      isCleaned: false,
      lastCleanedAt: undefined,
      changeLog: [],
      cleaningPlan: undefined,
    });
    setCleanSteps([]);
    setCleanError(null);
  }, [dataset]);

  const handleRunAnalysis = useCallback(async () => {
    if (!dataset) return;
    setIsAnalyzing(true);
    setAnalysisProgress('Analyzing schema & designing chart specifications…');
    setAnalysisError(null);
    setAnalysisSteps([]);

    try {
      const { payload } = buildCompactApiPayload(dataset, settings);
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          maxCharts: settings.maxCharts,
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error || 'Failed to generate analysis charts.');
      }

      setAnalysisProgress('Rendering charts from all dataset rows…');
      setAnalyses(Array.isArray(json.analyses) ? json.analyses : []);
      setAnalysisSteps(Array.isArray(json.thinkingSteps) ? json.thinkingSteps : []);
    } catch (err) {
      setAnalysisError(formatClientError(err, 'Auto analysis failed.'));
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress('');
    }
  }, [dataset, settings]);

  const handleUpdateChart = useCallback((updated: ChartSpec) => {
    setAnalyses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  }, []);

  const handleSendQuestion = useCallback(
    async (question: string) => {
      if (!dataset) return;

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: question,
        timestamp: new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev, userMsg]);
      setIsAsking(true);
      setAskProgress('Step 1/3: Planning safe query from schema…');

      const history = chatMessages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      try {
        // Phase 1: Gemini builds a safe declarative query plan from schema + stats + ≤20 PII-masked sample rows
        const { payload } = buildCompactApiPayload(dataset, settings);
        const planRes = await fetch('/api/ask/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            question,
            history,
          }),
        });
        const planJson = await planRes.json();
        if (!planRes.ok) {
          throw new Error(planJson.error || 'Failed to plan query.');
        }

        const queryPlan = planJson.plan as StructuredQueryPlan;
        const planSteps: ThinkingStep[] = Array.isArray(planJson.thinkingSteps) ? planJson.thinkingSteps : [];

        // Phase 2: Execute declarative query over 100% of rows locally in the browser
        setAskProgress(`Step 2/3: Computing exact result across ${dataset.stats.rowCount.toLocaleString()} rows…`);
        const computed = executeStructuredQuery(dataset.rows, dataset.stats, queryPlan);
        const execStep: ThinkingStep = {
          phase: 'Full-Dataset Execution',
          attempt: 1,
          status: 'success',
          message: `Executed "${queryPlan.operation}" locally across all ${dataset.stats.rowCount.toLocaleString()} rows`,
          detail: queryPlan.reasoning,
        };

        // Phase 3: Synthesize a grounded natural-language answer citing the exact computed numbers
        setAskProgress('Step 3/3: Writing grounded answer citing exact numbers…');
        const answerRes = await fetch('/api/ask/answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question,
            datasetName: dataset.name,
            rowCount: dataset.stats.rowCount,
            queryPlan,
            computedResult: computed.summaryForAi,
            thinkingLevel: settings.thinkingLevel,
          }),
        });
        const answerJson = await answerRes.json();
        if (!answerRes.ok) {
          throw new Error(answerJson.error || 'Failed to synthesize answer.');
        }

        const answerSteps: ThinkingStep[] = Array.isArray(answerJson.thinkingSteps)
          ? answerJson.thinkingSteps
          : [];

        const assistantMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: answerJson.answer || 'Here is the result from your dataset.',
          timestamp: new Date().toISOString(),
          responseMode: queryPlan.responseMode,
          chartSpec: computed.chartSpec,
          tableResult: computed.tableResult,
          queryPlan,
          thinkingSteps: [...planSteps, execStep, ...answerSteps],
          followUps: Array.isArray(answerJson.followUps) ? answerJson.followUps : [],
        };
        setChatMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        const assistantErr: ChatMessage = {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: '',
          timestamp: new Date().toISOString(),
          error: formatClientError(err, 'Unable to answer your question right now.'),
          retryQuestion: question,
        };
        setChatMessages((prev) => [...prev, assistantErr]);
      } finally {
        setIsAsking(false);
        setAskProgress('');
      }
    },
    [dataset, settings, chatMessages]
  );

  const handleGenerateReport = useCallback(async () => {
    if (!dataset) return;
    setIsReporting(true);
    setReportProgress('Computing highlights & correlations across all rows…');
    setReportError(null);

    try {
      const cleaningSummary = dataset.isCleaned
        ? `${dataset.changeLog.length} cleaning step(s) applied: ${dataset.changeLog.map((c) => c.action).join('; ')}`
        : 'No cleaning steps applied yet.';
      const computedHighlights = buildComputedHighlights(dataset.rows, dataset.stats);

      setReportProgress('Drafting executive summary, trends, and recommendations…');
      const { payload } = buildCompactApiPayload(dataset, settings);
      const response = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          cleaningSummary,
          computedHighlights,
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error || 'Failed to generate insights report.');
      }
      setReport(json.report as InsightReport);
    } catch (err) {
      setReportError(formatClientError(err, 'Report generation failed.'));
    } finally {
      setIsReporting(false);
      setReportProgress('');
    }
  }, [dataset, settings]);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        dataset={dataset}
        settings={settings}
        isDark={isDark}
        isUploading={isUploading}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onToggleDark={() => setIsDark((prev) => !prev)}
        onUploadFile={handleUploadFile}
        onSelectExcelSheet={handleSelectExcelSheet}
        onLoadSample={handleLoadSample}
        onClearData={handleClearData}
        onUpdateSettings={setSettings}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="no-print sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              {dataset ? (
                <div className="flex items-center gap-2 min-w-0 text-sm">
                  <span className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {dataset.name}
                  </span>
                  <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                    /
                  </span>
                  <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                    {dataset.stats.rowCount.toLocaleString()} rows · {dataset.stats.columnCount} cols
                  </span>
                </div>
              ) : (
                <span className="font-display font-semibold text-slate-900 dark:text-slate-100 text-sm whitespace-nowrap">
                  Autonomous AI Data Analyst
                </span>
              )}
            </div>
          </div>

          {dataset && (
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'analysis') {
                  handleRunAnalysis();
                } else if (activeTab === 'report') {
                  handleGenerateReport();
                } else if (activeTab === 'clean') {
                  handleAutoClean();
                } else {
                  setActiveTab('analysis');
                  if (analyses.length === 0 && !isAnalyzing) {
                    handleRunAnalysis();
                  }
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Analyze data</span>
            </button>
          )}
        </header>

        {/* Main Workspace */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1360px] w-full mx-auto space-y-6">
          {uploadError && (
            <div
              role="alert"
              className="no-print flex items-start gap-2.5 px-4 py-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {dataset?.truncatedWarning && (
            <div
              role="status"
              className="no-print flex items-start gap-2.5 px-4 py-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{dataset.truncatedWarning}</span>
            </div>
          )}

          {sessionNotice && (
            <div
              role="status"
              className="no-print flex items-start gap-2.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300"
            >
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
              <span>{sessionNotice}</span>
            </div>
          )}

          {dataset && (dataset.maskedFieldCount ?? 0) > 0 && (
            <div className="no-print flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                Auto-masked {dataset.maskedFieldCount} potential PII/ID value{dataset.maskedFieldCount === 1 ? '' : 's'} in the 20 sample rows sent to AI. Full dataset calculations stay in your browser.
              </span>
            </div>
          )}

          {!dataset ? (
            /* Empty / Welcome Workbench */
            <div className="max-w-3xl mx-auto py-8 sm:py-14 space-y-10">
              <div className="space-y-3 text-center">
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Turn spreadsheets into answers, charts, and executive reports.
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                  Upload any CSV or Excel file. DataGenius cleans quality issues, builds visualizations, answers questions in plain English, and drafts a shareable report—no coding required.
                </p>
              </div>

              {/* Primary upload dropzone */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => heroFileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    heroFileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleUploadFile(f);
                }}
                className="group border border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 px-6 py-12 text-center hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <input
                  ref={heroFileInputRef}
                  type="file"
                  accept=".csv,.tsv,.xlsx,.xls,text/csv"
                  aria-label="Upload CSV or Excel dataset"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadFile(f);
                    e.target.value = '';
                  }}
                />
                <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 group-hover:bg-blue-600 group-hover:text-white transition-colors mx-auto flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <p className="mt-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isUploading ? 'Parsing your file…' : 'Drop a CSV or Excel file here, or click to browse'}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Supports .csv, .xlsx (multi-sheet selector), and .xls · Up to 100,000 rows
                </p>
                <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Your full file stays in your browser; PII in the 20 sample rows is auto-masked before AI calls.</span>
                </p>
              </div>

              {/* One-click demo datasets */}
              <section className="space-y-3">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 text-center">
                  Or explore instantly with a built-in dataset
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => handleLoadSample('sales')}
                    className="group text-left border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 hover:border-blue-500 dark:hover:border-blue-500 transition-colors space-y-2"
                  >
                    <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                      <TrendingUp className="w-4 h-4" />
                      <span className="text-xs font-semibold">Global Sales 2026</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      118 orders across 4 regions, product categories, channels, discounts, profit margins, and intentional duplicates/nulls for Auto-Clean.
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums pt-1">
                      118 rows · 11 columns · CSV
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLoadSample('hr')}
                    className="group text-left border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 hover:border-blue-500 dark:hover:border-blue-500 transition-colors space-y-2"
                  >
                    <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                      <Briefcase className="w-4 h-4" />
                      <span className="text-xs font-semibold">People & HR Analytics</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      119 employee records covering departments, levels, compensation, tenure, engagement scores, overtime, and attrition status.
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums pt-1">
                      119 rows · 13 columns · CSV
                    </p>
                  </button>
                </div>
              </section>

              {/* Compact workflow overview */}
              <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">01. Inspect</div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    Schema types, missing counts, and summary stats.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">02. Clean</div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    Deduplicate, impute nulls, and fix numeric strings.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">03. Visualize</div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    AI-planned bar, line, pie, histogram, and scatter charts.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">04. Explain</div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    Chat Q&A plus exportable Markdown and PDF reports.
                  </p>
                </div>
              </section>
            </div>
          ) : (
            <>
              {/* Segmented Tab Bar */}
              <div
                role="tablist"
                aria-label="Analysis workspace tabs"
                className="no-print flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto"
                onKeyDown={(e) => {
                  const idx = TABS.findIndex((t) => t.id === activeTab);
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    setActiveTab(TABS[(idx + 1) % TABS.length].id);
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    setActiveTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
                  }
                }}
              >
                {TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`tab-${tab.id}`}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      aria-controls={`panel-${tab.id}`}
                      tabIndex={active ? 0 : -1}
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        active
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab Content */}
              <div
                id={`panel-${activeTab}`}
                role="tabpanel"
                aria-labelledby={`tab-${activeTab}`}
              >
                {activeTab === 'overview' && (
                  <OverviewTab dataset={dataset} showOutlierFlags={settings.showOutlierFlags} />
                )}

                {activeTab === 'clean' && (
                  <CleanDataTab
                    dataset={dataset}
                    isCleaning={isCleaning}
                    progressText={cleanProgress}
                    error={cleanError}
                    thinkingSteps={cleanSteps}
                    onAutoClean={handleAutoClean}
                    onResetRaw={handleResetRaw}
                  />
                )}

                {activeTab === 'analysis' && (
                  <AutoAnalysisTab
                    dataset={dataset}
                    analyses={analyses}
                    isLoading={isAnalyzing}
                    progressText={analysisProgress}
                    error={analysisError}
                    thinkingSteps={analysisSteps}
                    isDark={isDark}
                    maxCharts={settings.maxCharts}
                    onRunAnalysis={handleRunAnalysis}
                    onUpdateChart={handleUpdateChart}
                  />
                )}

                {activeTab === 'ask' && (
                  <AskDataTab
                    dataset={dataset}
                    messages={chatMessages}
                    isAsking={isAsking}
                    progressText={askProgress}
                    isDark={isDark}
                    onSendQuestion={handleSendQuestion}
                    onClearChat={() => setChatMessages([])}
                  />
                )}

                {activeTab === 'report' && (
                  <ReportTab
                    dataset={dataset}
                    report={report}
                    analyses={analyses}
                    isDark={isDark}
                    isLoading={isReporting}
                    progressText={reportProgress}
                    error={reportError}
                    onGenerateReport={handleGenerateReport}
                  />
                )}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
