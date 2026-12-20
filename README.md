# 🧠 DataGenius – Autonomous AI Data Analyst

> 📂 Upload a spreadsheet → 🧹 Clean → 📊 Visualize → 💬 Ask → 📝 Report.
> No coding needed!

DataGenius is a no-code web app that lets anyone upload a CSV or Excel file and
automatically clean, analyze, visualize, query and report on their data using
the **Gemini API** ✨

**🧠 Gemini plans and explains. 🧮 The browser calculates every number.**

🔗 **Live Demo:** <your live URL>
🎥 **Demo Video:** <your video link>

---

## ✨ Features

| Tab | What it does |
|---|---|
| 📋 **Overview** | Instant profiling: types, nulls, duplicates, stats |
| 🧹 **Clean Data** | AI-suggested cleaning rules with a before/after change log |
| 📊 **Auto Analysis** | 4–6 charts chosen automatically |
| 💬 **Ask Your Data** | Plain-English questions answered from 100% of rows |
| 📝 **Report** | Executive summary, trends, outliers, recommendations (Markdown/PDF) |

🎁 Includes 2 built-in sample datasets (Global Sales 2026 and People & HR Analytics) for one-click demos.

---

## 🔒 Safety & Privacy

- 🚫 No AI-generated code is executed (declarative JSON queries only)
- 🔑 API key stays server-side
- 🏠 Full file never leaves your browser; only schema, stats and ≤20 sample rows are sent
- 🛡️ Rate limiting, payload limits, and schema validation with 3 retries
- 👀 Expandable "AI thinking steps" panel for transparency

---

## 🛠️ Tech Stack

⚛️ React 19 · 🟦 TypeScript · ⚡ Vite · 🎨 Tailwind CSS v4 · 📈 Recharts
📄 PapaParse · 📑 SheetJS · 🖥️ Express · 🤖 Gemini API (`@google/genai`)

---

## 🚀 Run Locally

```bash
npm install
```

Create a `.env` file:

```
GEMINI_API_KEY=your_key
GEMINI_MODEL=gemini-helium
GEMINI_FALLBACK_MODEL=your_fallback_model
```

```bash
npm run dev
```

---

## 🔮 Future Scope

📑 Multi-sheet Excel · 📈 Forecasting · 🗄️ SQL connection · 🎙️ Voice questions

---
🔗 **Live Demo:** [https://datagenius-autonomous-ai-data-analyst-2.onrender.com/](https://datagenius-autonomous-ai-data-analyst-2.onrender.com/)

## 👨‍💻 Author

**<Your Name>** · 🎓 <College> · 🔗 <GitHub profile>

⭐ If you like this project, give it a star!
