import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Download, Loader2, MessageSquare, RotateCcw, Send, Trash2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ChatMessage, DatasetState, StructuredQueryPlan } from '../types/data';
import { formatCellValue } from '../lib/dataEngine';
import { downloadChartContainerAsPng } from '../lib/exportChartPng';
import { ChartRenderer } from './ChartRenderer';
import { ThinkingStepsPanel } from './ThinkingStepsPanel';

interface AskDataTabProps {
  dataset: DatasetState;
  messages: ChatMessage[];
  isAsking: boolean;
  progressText?: string;
  isDark: boolean;
  onSendQuestion: (question: string) => void;
  onClearChat: () => void;
}

function QueryUsedSummary({ plan }: { plan: StructuredQueryPlan }) {
  const parts: string[] = [];
  parts.push(`op: ${plan.operation}`);
  if (plan.groupBy) parts.push(`groupBy: ${plan.groupBy}`);
  if (plan.secondaryGroupBy) parts.push(`thenBy: ${plan.secondaryGroupBy} (top ${plan.secondaryLimit ?? 1})`);
  if (plan.metricColumn) parts.push(`metric: ${plan.metricColumn}`);
  if (plan.aggregation && plan.aggregation !== 'none') parts.push(`agg: ${plan.aggregation}`);
  if (plan.dateGranularity) parts.push(`date: ${plan.dateGranularity}`);
  if (plan.sortBy && plan.sortBy !== 'none') parts.push(`sort: ${plan.sortBy}`);
  if (plan.limit) parts.push(`limit: ${plan.limit}`);
  if (plan.filters && plan.filters.length > 0) {
    parts.push(
      `filters: ${plan.filters.map((f) => `${f.column} ${f.operator} "${f.value}"`).join(', ')}`
    );
  }

  return (
    <div className="px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-400 break-words">
      <span className="font-sans font-semibold text-slate-700 dark:text-slate-300 mr-1.5">
        Query used:
      </span>
      {parts.join(' · ')}
    </div>
  );
}

function InlineChatChart({
  msg,
  dataset,
  isDark,
}: {
  msg: ChatMessage;
  dataset: DatasetState;
  isDark: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  if (!msg.chartSpec) return null;

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50/40 dark:bg-slate-950/40 p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {msg.chartSpec.title}
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {msg.chartSpec.description}
          </span>
        </div>
        <button
          type="button"
          onClick={() => downloadChartContainerAsPng(boxRef.current, msg.chartSpec!.title, isDark)}
          className="no-print inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          title="Download PNG"
        >
          <Download className="w-3 h-3" />
          PNG
        </button>
      </div>
      <div ref={boxRef}>
        <ChartRenderer spec={msg.chartSpec} rows={dataset.rows} isDark={isDark} height={250} />
      </div>
    </div>
  );
}

export function AskDataTab({
  dataset,
  messages,
  isAsking,
  progressText,
  isDark,
  onSendQuestion,
  onClearChat,
}: AskDataTabProps) {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isAsking]);

  const starterQuestions = useMemo(() => {
    if (dataset.source === 'sample-sales') {
      return [
        'Which region has the highest total sales revenue?',
        'Top 3 regions, then their best product category by revenue',
        'Show monthly revenue trend across 2026',
        'What is the average profit by product category?',
      ];
    }
    if (dataset.source === 'sample-hr') {
      return [
        'Which department has the highest average salary?',
        'Top 3 departments, then their highest-paid role',
        'Is there a correlation between engagement score and performance rating?',
        'Show attrition count across departments',
      ];
    }
    const catCol = dataset.stats.columns.find((c) => c.type === 'string' && c.uniqueCount <= 20);
    const secondCat = dataset.stats.columns.find(
      (c) => c.type === 'string' && c.uniqueCount <= 20 && c.name !== catCol?.name
    );
    const numCol = dataset.stats.columns.find((c) => c.type === 'number');
    const dateCol = dataset.stats.columns.find((c) => c.type === 'date');
    const suggestions: string[] = [];
    if (catCol && numCol) {
      suggestions.push(`Which ${catCol.name} has the highest ${numCol.name}?`);
      if (secondCat) {
        suggestions.push(`Top 3 ${catCol.name}, then their best ${secondCat.name} by ${numCol.name}`);
      } else {
        suggestions.push(`Show average ${numCol.name} by ${catCol.name}`);
      }
    }
    if (dateCol && numCol) {
      suggestions.push(`How does ${numCol.name} trend by month over ${dateCol.name}?`);
    }
    if (numCol) {
      suggestions.push(`Show the top 5 rows by ${numCol.name}`);
    }
    if (suggestions.length === 0) {
      suggestions.push('Summarize the key patterns in this dataset');
    }
    return suggestions.slice(0, 4);
  }, [dataset.source, dataset.stats.columns]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isAsking) return;
    onSendQuestion(trimmed);
    setInput('');
  };

  return (
    <div className="flex flex-col border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 min-h-[600px] h-[calc(100vh-220px)] max-h-[820px]">
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Ask your data
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Supports single-step & multi-step questions computed across all {dataset.stats.rowCount.toLocaleString()} rows
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-6" aria-live="polite">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-5 py-8">
            <MessageSquare className="w-8 h-8 text-slate-400 dark:text-slate-500" />
            <div className="space-y-1 max-w-md">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ask anything about {dataset.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Get answers as crisp text, exact tables, or exportable charts—with the executed query shown under every answer so you can verify every number.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl">
              {starterQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSendQuestion(q)}
                  className="text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 text-xs text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} gap-2`}
            >
              {msg.role === 'user' ? (
                <div className="max-w-[85%] sm:max-w-[70%] rounded-lg bg-blue-600 text-white px-4 py-2.5 text-xs sm:text-[13px] leading-relaxed">
                  {msg.content}
                </div>
              ) : (
                <div className="w-full max-w-4xl space-y-3">
                  {msg.error ? (
                    <div role="alert" className="flex items-start gap-2.5 px-4 py-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-1.5">
                        <p>{msg.error}</p>
                        {msg.retryQuestion && (
                          <button
                            type="button"
                            disabled={isAsking}
                            onClick={() => onSendQuestion(msg.retryQuestion!)}
                            className="inline-flex items-center gap-1 font-semibold underline hover:no-underline disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Retry question
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="text-xs sm:text-[13px] text-slate-800 dark:text-slate-200 leading-relaxed prose prose-sm dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-0.5">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                      </div>

                      {msg.queryPlan && <QueryUsedSummary plan={msg.queryPlan} />}

                      <InlineChatChart msg={msg} dataset={dataset} isDark={isDark} />

                      {msg.tableResult && msg.tableResult.rows.length > 0 && (
                        <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto bg-white dark:bg-slate-950/40">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                                {msg.tableResult.columns.map((col) => (
                                  <th
                                    key={col}
                                    className="py-2 px-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                                  >
                                    {col}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                              {msg.tableResult.rows.map((row, idx) => (
                                <tr key={`tr-${msg.id}-${idx}`}>
                                  {msg.tableResult!.columns.map((col) => {
                                    const v = row[col];
                                    const isNum = typeof v === 'number';
                                    return (
                                      <td
                                        key={col}
                                        className={`py-2 px-3 whitespace-nowrap ${
                                          isNum
                                            ? 'font-mono tabular-nums text-slate-900 dark:text-slate-100'
                                            : 'text-slate-700 dark:text-slate-300'
                                        }`}
                                      >
                                        {formatCellValue(v)}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <div className="px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                            Computed from {msg.tableResult.totalMatchedRows.toLocaleString()} matching rows
                          </div>
                        </div>
                      )}

                      {msg.followUps && msg.followUps.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {msg.followUps.map((followUp) => (
                            <button
                              key={followUp}
                              type="button"
                              disabled={isAsking}
                              onClick={() => onSendQuestion(followUp)}
                              className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:border-blue-500 dark:hover:border-blue-500 hover:text-blue-700 dark:hover:text-blue-300 transition-colors disabled:opacity-50"
                            >
                              {followUp}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {msg.thinkingSteps && msg.thinkingSteps.length > 0 && (
                    <ThinkingStepsPanel
                      steps={msg.thinkingSteps}
                      title="AI thinking steps — Query & synthesis"
                    />
                  )}
                </div>
              )}
            </div>
          ))
        )}

        {isAsking && (
          <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400 shrink-0" />
            <span>{progressText || 'Planning query, computing full-dataset figures, and drafting response…'}</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isAsking}
          aria-label="Ask a question about your dataset"
          placeholder="Ask a question (e.g., Top 3 regions, then their best product)"
          className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isAsking || !input.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Send className="w-3.5 h-3.5" />
          Ask
        </button>
      </form>
    </div>
  );
}
