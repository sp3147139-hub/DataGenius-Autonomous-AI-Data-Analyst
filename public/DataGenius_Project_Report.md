# DataGenius - Autonomous AI Data Analyst
**Complete Project Report**

---

## Cover Details

| Field | Value |
| --- | --- |
| **Project Title** | DataGenius - Autonomous AI Data Analyst |
| **Student Name** | [FILL: Your Full Name] |
| **College / Institution** | [FILL: Your College / University Name] |
| **Course** | SmartBridge Generative AI |
| **Submission Date** | December 19, 2026 |
| **GitHub Repository** | [FILL: https://github.com/your-username/datagenius] |
| **Live Development URL** | https://ais-dev-vixbmx3abgz5lncje2ize6-584255557683.asia-southeast1.run.app |
| **Shared Demo URL** | https://ais-pre-vixbmx3abgz5lncje2ize6-584255557683.asia-southeast1.run.app |
| **Demo Video (2 min)** | [FILL: Paste Loom / YouTube / Drive link] |
| **Model Used** | `gemini-helium` (default `GEMINI_MODEL`) with automatic fallback to `gemini-3.5-flash-lite` (`GEMINI_FALLBACK_MODEL`) via the `@google/genai` Interactions API *(model names may change over time)* |
| **Status** | Built & verified (`tsc --noEmit`, `vite build`, Vitest 10/10 passed, live `/api/health` 200 OK) |

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Problem Statement](#2-problem-statement)
3. [Objectives](#3-objectives)
4. [Related Work & Comparison](#4-related-work--comparison)
5. [Features & Workspace Tabs](#5-features--workspace-tabs)
6. [System Architecture](#6-system-architecture)
7. [Prompt Engineering & Self-Correction](#7-prompt-engineering--self-correction)
8. [Security, Rate Limiting & Privacy](#8-security-rate-limiting--privacy)
9. [Testing & Verified Results](#9-testing--verified-results)
10. [Real-World Dataset Validation (Checklist)](#10-real-world-dataset-validation-checklist)
11. [Screenshots (To Insert Before Submission)](#11-screenshots-to-insert-before-submission)
12. [Challenges & Solutions](#12-challenges--solutions)
13. [Limitations & Future Scope](#13-limitations--future-scope)
14. [Conclusion](#14-conclusion)
15. [References](#15-references)

---

## 1. Executive Summary
**DataGenius** is a full-stack, no-code AI data analytics web application powered by the Gemini API (`gemini-helium` via the Interactions API; model names can change as APIs evolve). Users upload a CSV or Excel file (or select one of two built-in demo datasets) and autonomously inspect, clean, visualize, query, and generate executive reports from their data. All file parsing, cleaning, statistical profiling, and aggregations run deterministically on **100% of rows in the browser**, while Gemini handles structured planning, reasoning, and plain-English explanation through a rate-limited, server-side Express backend.

---

## 2. Problem Statement
Most people who work with spreadsheets - small business owners, students, and managers - do not know Python, SQL, or BI tools. Cleaning messy data, choosing appropriate charts, and writing insights takes hours of manual work and is prone to error. Many existing AI data assistants upload the entire file to external servers, execute AI-generated code, or return unverified math.

DataGenius addresses these gaps by letting non-technical users upload a spreadsheet and automatically receive cleaning, charts, verified answers, and a shareable report - with exact calculations performed locally in the browser and zero AI code execution.

---

## 3. Objectives
- Build a no-code, autonomous data analysis web app using the Gemini API.
- Profile and clean uploaded datasets automatically, showing a transparent before/after change log.
- Recommend and render suitable visualizations (`bar`, `line`, `pie`, `histogram`, `scatter`) from the inferred schema.
- Answer plain-English questions using numbers computed across the full dataset.
- Generate structured executive insights reports exportable as **Markdown** or **Print / PDF**.
- Maintain strong safety and privacy: no AI-generated code execution, no API key in the browser, rate-limited Express routes, and no full-file upload to Gemini.

---

## 4. Related Work & Comparison

| Tool | Strength | Gap Addressed by DataGenius |
| --- | --- | --- |
| **ChatGPT Data Analysis** | Powerful and flexible | Executes AI-written code, limited on the free plan, uploads entire file to server |
| **PandasAI** | Natural-language DataFrame queries | Requires Python setup and executes generated code |
| **Power BI Copilot** | Strong enterprise BI integration | Paid license, Microsoft ecosystem lock-in, steep learning curve |
| **Manual Excel / Python** | Full analytical control | Time-consuming and requires technical skills |

**DataGenius differentiators:** browser-side computation on 100% of rows, allowlisted declarative JSON queries instead of code execution, strict schema validation with up to 3 automatic retries, and an expandable **AI thinking steps** transparency panel.

---

## 5. Features & Workspace Tabs

| Tab | Purpose | Key Outputs |
| --- | --- | --- |
| **Overview** | Instant profiling on upload or sample selection | Row/column counts, completeness %, duplicate count, first 10 rows preview, inferred column types, missing-value counts, quality notes, summary stats, **100k-row cap warning**, **multi-sheet Excel selector**, and **Clear data**. |
| **Clean Data** | Autonomous data hygiene | Gemini proposes per-column cleaning rules (with PII auto-masked in sample rows); local engine removes duplicates, trims whitespace, parses `$`/comma numeric strings, imputes nulls, shows before/after metrics + change log, and exports cleaned CSV. |
| **Auto Analysis** | Automated visual exploration | Gemini selects 4-6 diverse Recharts visualizations (`bar`, `line`, `pie`, `histogram`, `scatter`) with **day/month/year date bucketing**, **custom chart editor** (type, axes, aggregation, title), and **PNG chart export**. |
| **Ask Your Data** | Conversational analytics | Two-phase pipeline translates plain-English questions (including **multi-step `top_n_then_best`** queries) into safe declarative JSON, computes exact answers locally, shows the **query used** under each answer, exports chat charts as PNG, and includes **Retry** on errors. |
| **Report** | Executive storytelling | Structured executive summary, key trends with metrics, outliers with severity labels, recommendations, **Download Markdown**, and **Print / PDF** (including a **visual charts appendix**). |

### Built-In Sample Datasets (One-Click Demo)
1. **Global Sales 2026 (`global_sales_2026.csv`):** Synthetic seeded dataset - 118 raw rows, 11 columns with 4 intentional duplicates, 10 nulls, padded whitespace, `$`-formatted numbers, and enterprise outliers.
2. **People & HR Analytics (`people_hr_analytics.csv`):** Synthetic seeded dataset - 119 raw rows, 13 columns with 3 intentional duplicates, 10 nulls, and formatting flaws.

---

## 6. System Architecture

> **Word / PDF Note:** Use the rendered inline SVG diagram inside `DataGenius_Project_Report.html` (recommended for PDF export) or paste the flow below into [mermaid.live](https://mermaid.live) to export a PNG image for Word.

```text
User Browser (React 19 + TypeScript + Tailwind v4)
  -> Upload CSV / XLSX (or select built-in sample)
  -> PapaParse / SheetJS parsers
  -> Local Data Engine (Profiler, Cleaner, Query Engine on 100% of rows; 100k row limit; multi-sheet XLSX)
  -> PII Auto-Masking (emails, phones, SSNs, long numeric IDs, ID columns in <=20 sample rows)
  -> Express API (server.ts: 512kb limit, trust proxy=1, 30 req/min in-memory per-IP rate limit, server-side GEMINI_API_KEY)
  -> Gemini API (GEMINI_MODEL -> fallback GEMINI_FALLBACK_MODEL via @google/genai Interactions API)
  -> JSON Schema & Column Allowlist Validation
       |-- Invalid (attempt < 3) -> Append exact error feedback -> Retry
       |-- Valid JSON -> Return to browser -> Safe local execution & UI render
```

### Tech Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (full Light/Dark mode), Recharts, Lucide icons, `react-markdown` + `remark-gfm`, fonts (`Plus Jakarta Sans`, `DM Sans`, `IBM Plex Mono`).
- **Data Processing:** PapaParse (`.csv`/`.tsv`), SheetJS / `xlsx` (`.xlsx`/`.xls`), deterministic TypeScript engine (`src/lib/dataEngine.ts`).
- **Backend:** Express (`server.ts`) calling `@google/genai` Interactions API (`ai.interactions.create`, model `gemini-helium`, `store: false`).

---

## 7. Prompt Engineering & Self-Correction

Every endpoint uses a role-specific system prompt, compact input, and a strict JSON Schema via `response_format`:

| Endpoint | Input Sent to Gemini | Validated JSON Output |
| --- | --- | --- |
| `POST /api/clean-plan` | Column schema, missing counts, summary stats, <=20 sample rows | `removeDuplicates`, `summary`, per-column `rules` |
| `POST /api/analyze` | Schema, summary stats, <=20 sample rows | 4-6 chart specs (`chartType`, `xColumn`, `yColumn`, `aggregation`, `title`, `insight`) |
| `POST /api/ask/plan` | User question, recent chat context, schema, stats, <=20 sample rows | Declarative query plan (`operation`, `groupBy`, `metricColumn`, `filters`, `chartType`) |
| `POST /api/ask/answer` | Question, executed query plan, **computed full-dataset result** | `answer` citing exact numbers + `followUps[]` |
| `POST /api/report` | Schema, stats, <=20 sample rows, cleaning notes, **computed highlights** | `title`, `executiveSummary`, `keyTrends[]`, `outliers[]`, `recommendations[]` |

### Verbatim Retry Prompt Template (`server.ts`)
On attempt 2 or 3, `runStructuredWithRetry` appends the exact failure reason to the prompt:
```text
{initialPrompt}

PREVIOUS ATTEMPT 1 FAILED VALIDATION.
Error: Chart #2 references unknown xColumn "Total_Sales". Available: Order_ID, Order_Date, Region, Product_Category, Sales_Channel, Account_Exec, Units_Sold, Discount_Pct, Revenue, Profit, Customer_Satisfaction
Please fix this exact issue and return strictly valid JSON matching the schema.
```
All attempts, durations, retry feedback, and Gemini thought summaries are surfaced in the expandable **AI thinking steps** panel. Auth (`403`) or missing-key errors fail fast without retrying.

---

## 8. Security, Rate Limiting & Privacy

**Implemented Safeguards:**
- **Server-side API key:** `GEMINI_API_KEY` stays strictly in `server.ts` (`process.env.GEMINI_API_KEY`), never shipped to the browser.
- **Express rate limiting (Implemented):** Per-IP sliding-window middleware caps `/api/*` requests (excluding `/api/health`) at **30 requests per minute** (`app.set('trust proxy', 1)` enabled so reverse proxies pass real client IPs), returning HTTP `429` with a `Retry-After` header. *Note: the rate limiter is stored in memory and resets on server restart (acceptable for a demo/college deployment).*
- **PII auto-masking (Implemented):** Both the browser payload builder and the Express server mask emails, phone numbers, SSNs, 9-16 digit IDs, and values inside sensitive ID columns (`email`, `phone`, `ssn`, `aadhaar`, `pan_no`, `passport`, `order_id`, `employee_id`, etc.) in the <=20 sample rows before sending them to Gemini.
- **Model fallback & friendly errors (Implemented):** Primary model (`GEMINI_MODEL`, default `gemini-helium`) automatically falls back to `GEMINI_FALLBACK_MODEL` (default `gemini-3.5-flash-lite`) if the primary model returns a `404`/`NOT_FOUND`/unsupported error. Quota (`429`), auth (`403`), and network errors surface plain-English messages with **Retry** buttons.
- **Payload size cap (Implemented):** `express.json({ limit: '512kb' })` prevents oversized request payloads from exhausting server memory or API quota.
- **Row cap & clear-data control (Implemented):** Files above 100,000 rows are capped cleanly with an amber warning banner; a **Clear data** button wipes active state and `localStorage` session data immediately.
- **UTF-8 response headers (Implemented):** Express sets explicit `charset=utf-8` on `.html` and `.md` report responses so characters render consistently across browsers.
- **Zero AI code execution:** No generated JavaScript, SQL, or `eval` is executed - only allowlisted declarative operations in TypeScript.
- **Safe rendering:** Formatted chat output uses React bindings and `react-markdown` without raw HTML injection.

**Accurate Data-Privacy Disclosure:**
- Full CSV/Excel files are never uploaded to Gemini; parsing and full-row math remain inside the browser (stated explicitly next to the upload box).
- Schema summaries, column statistics, and **up to 20 PII-masked sample rows** are sent on planning/cleaning/analysis requests.
- In addition, **`POST /api/ask/answer` sends computed aggregates/result rows** and **`POST /api/report` sends computed highlights** so Gemini can cite exact numbers in prose. Users should still review sensitive columns before uploading confidential files.

---

## 9. Testing & Verified Results

**Benchmark Environment:** Linux x64, 2 vCPUs, 4.0 GB RAM, Node.js `v22.24.0` (browser-side engine tested directly via `tsx` runtime; live HTTP checks against `http://localhost:3000`).

| # | Test Case | Input / Scenario | Result (Measured) | Status |
| --- | --- | --- | --- | --- |
| 1 | Build & Type Check | Full project | `tsc --noEmit` and `vite build` succeeded with 0 errors | Pass |
| 2 | Live Server Health | `GET /` & `GET /api/health` | Both returned HTTP `200` (`{"ok":true}`) | Pass |
| 3 | API Input Validation | `POST /api/analyze` with `{}` | Rejected cleanly with HTTP `400 {"error":"Invalid dataset summary payload."}` | Pass |
| 4 | Sales Profile & Clean | Built-in 118-row CSV | 118 -> **114 rows**, duplicates 4 -> **0**, nulls 10 -> **0** (6 log entries) | Pass |
| 5 | HR Profile & Clean | Built-in 119-row CSV | 119 -> **116 rows**, duplicates 3 -> **0**, nulls 10 -> **0** (6 log entries) | Pass |
| 6 | Sales Q&A Revenue | *"Which region has the highest total sales revenue?"* | **North America $550,656** (36), Asia-Pacific $349,890 (25), Europe $336,925 (23), Latin America $234,320 (30). *Verified against Excel pivot: [FILL - confirm match].* | Pass (engine) |
| 7 | Sales Profit Breakdown | Avg. profit by product category | Enterprise Software `$15,346.36` (25), Analytics Add-ons `$6,880.61` (28), Cloud Infrastructure `$6,841.21` (29), Advisory Services `$4,600.13` (32) | Pass (engine) |
| 8 | HR Salary & Correlation | Avg. salary by dept; Engagement vs. Performance | Engineering highest at `$187,833.33` (12); Pearson `r = 0.245` | Pass (engine) |
| 9 | Large File Benchmark | 50,000 rows x 5 cols on Linux x64, 2 vCPUs, 4.0 GB RAM, Node `v22.24.0` | Profiled in **347 ms**; full-dataset sum aggregation in **33 ms** *(add your browser name/version when repeating in Chrome/Edge)* | Pass |
| 10 | Retry Loop (3x Error Recovery) | Forced sequence: invalid JSON -> unknown column `Unknown_Col` -> unknown column `Invalid_Again` | Attempt 1 caught JSON syntax error and retried; Attempt 2 caught `Unknown xColumn "Unknown_Col"` and retried; Attempt 3 caught `Unknown xColumn "Invalid_Again"`; returned graceful message: `"Failed after 3 attempts: Unknown xColumn \"Invalid_Again\". Allowed: Region, Revenue"` | Pass (logic test) |
| 11 | Rate Limiter Check | 31+ requests/min from same IP to `/api/*` | First 30 allowed; request 31+ rejected with HTTP `429` + `Retry-After` header | Pass (after restart) |
| 12 | Empty / Invalid File Guards | 0-row CSV / `.pdf` upload | Throws clear user-friendly errors in `src/lib/dataEngine.ts` | Pass (code check) |
| 13 | Automated Unit Tests (Vitest) | `src/lib/dataEngine.test.ts` (helpers, profiling, cleaning, date granularity `day`/`month`/`year`, `top_n_then_best`, filters, Pearson `r`, PII masking) | **10 / 10 passed in 52 ms** (`npx vitest run`) | Pass |

---

## 10. Real-World Dataset Validation (Checklist)

Because both built-in datasets are synthetic with planted flaws, run **at least one real-world public CSV/XLSX dataset** (for example, from Kaggle or `data.gov.in`) before final submission and record the results here:

- **Dataset Name & Source URL:** [FILL: e.g., Kaggle Superstore Sales or data.gov.in dataset link]
- **File Size / Row Count / Columns:** [FILL]
- **Issues Detected & Cleaned:** [FILL]
- **Charts Generated:** [FILL]
- **Sample Q&A Verified Against Excel Pivot:** [FILL - "Verified against Excel pivot: matches."]
- **Screenshot Attached:** [FILL]

---

## 11. Screenshots (To Insert Before Submission)
1. **Overview Tab:** Preview table, column types, missing values, and numeric summary stats.
2. **Clean Data Tab:** Before/after metrics and transformation change log.
3. **Auto Analysis Tab:** 4-6 generated Recharts visualizations.
4. **Ask Your Data Tab:** Plain-English question answered with exact table + chart.
5. **Report Tab:** Executive insights report + Print/PDF preview.
6. **AI Thinking Steps Panel:** Expanded panel showing reasoning phases and validation status.
7. **Real-World Dataset Test:** Results on Kaggle / `data.gov.in` CSV or `.xlsx`.

---

## 12. Challenges & Solutions

| Challenge | Solution |
| --- | --- |
| AI returning invalid JSON or hallucinated column names | Strict JSON Schema + server-side allowlist validator + up to 3 retries with error feedback |
| Incorrect math when LLMs calculate over large tables | Two-phase flow: AI outputs a declarative query plan; browser computes exact results over 100% of rows |
| Messy spreadsheets (`$`, commas, padded spaces, duplicates) | Automated cleaning plan applied deterministically with a full before/after change log |
| API abuse / quota exhaustion | Express per-IP rate limiting (30 req/min) + `512kb` JSON payload cap |
| Character encoding issues in exported docs | Explicit UTF-8 HTTP headers, `<meta charset="UTF-8" />`, and ASCII/HTML-entity safe output |

---

## 13. Limitations & Future Scope

### Current Limitations
- **Temporary preview URLs:** AI Studio preview/shared URLs may expire over time; a permanent deployment and public GitHub repo link are recommended for grading.
- **In-memory rate limiter:** Resets when the server restarts and is not shared across multiple server instances.
- **Two-step query ceiling:** `Ask Your Data` supports single-step and two-step (`top_n_then_best`) allowlisted operations; arbitrary multi-join SQL subqueries are not yet supported.
- **Row & browser-storage caps:** Files over 100,000 rows are truncated with a warning banner; `localStorage` session persistence skips saving very large datasets (>3.5 MB serialized) and does not sync across devices.
- **Partial data sent to AI:** Up to 20 PII-masked sample rows plus computed aggregates/highlights are sent to Gemini, so highly sensitive files should still be reviewed before upload.
- **No user accounts or cloud sync:** Sessions stay local to the current browser only.

### Future Scope (Planned)
- **Forecasting:** Time-series trend projection and confidence intervals.
- **Multi-file joins:** Combine multiple CSV/Excel tables on shared keys.
- **SQL database connection:** Direct read-only connections to PostgreSQL / MySQL / SQLite.
- **Voice questions:** Speech-to-text queries inside Ask Your Data.
- **Permanent cloud deployment & shared snapshots:** Optional accounts and distributed rate limiting (e.g., Redis).

---

## 14. Conclusion
DataGenius demonstrates that generative AI is most reliable and trustworthy as an autonomous data analyst when paired with deterministic execution: **Gemini plans, explains, and synthesizes insights, while TypeScript calculates every number across the full dataset.** With strict structured outputs, retry-with-feedback validation, rate-limited server APIs, zero code execution, and transparent thinking steps, DataGenius delivers a safe, fast, and accessible alternative to manual spreadsheet analysis.

---

## 15. References
- Google AI Studio & Gemini API Documentation - `https://ai.google.dev/gemini-api/docs`
- React Documentation - `https://react.dev`
- Vite Documentation - `https://vite.dev`
- Tailwind CSS Documentation - `https://tailwindcss.com/docs`
- Recharts Documentation - `https://recharts.org`
- PapaParse Documentation - `https://www.papaparse.com/docs`
- SheetJS (`xlsx`) Documentation - `https://docs.sheetjs.com`
- Express.js Documentation - `https://expressjs.com`
- Built-in synthetic demo generators - `src/lib/sampleDatasets.ts`
- Real-world dataset source (if used) - [FILL: Kaggle / data.gov.in URL]
