# Job_Agents — Multi-Agent Job Discovery & Application Army

![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue)
![LangGraph.js](https://img.shields.io/badge/LangGraph.js-Orchestration-purple)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1%20%2B%20DO-orange)
![Gemini Flash](https://img.shields.io/badge/Gemini-3.5%20Flash--Lite%20(Free%20Tier)-4285F4)
![Cost](https://img.shields.io/badge/Cost-%240%20%2F%20Free%20Tier-brightgreen)

A **100% free-tier**, serverless multi-agent system that automates job discovery across multiple job boards, scores candidate-job fit, generates tailored cover letters, maintains a reusable **Q&A Memory Bank**, and provides a built-in **Mission Control** dashboard with **CrewAI-style role monitoring** and **Langfuse-style trace/span observability** backed by Cloudflare D1.

---

## Architecture

```mermaid
flowchart LR
    T["Cron / Manual Trigger"] --> O["Orchestrator<br/>(Cloudflare Durable Object)"]
    O --> S1["Scout: Remotive"]
    O --> S2["Scout: Arbeitnow"]
    O --> S3["Scout: Greenhouse"]
    O --> S4["Scout: Lever"]
    O --> S5["Scout: Ashby"]
    S1 & S2 & S3 & S4 & S5 --> M["Matcher Agent<br/>(Gemini Flash Fit Score)"]
    M -->|High Fit| W["Writer Agent<br/>(Tailored Cover Letter)"]
    W --> Q["Q&A Strategist<br/>(Memory Bank + Drafts)"]
    Q --> H["Human Review UI<br/>(Approve / Edit / Save Q&A)"]
    H --> A["Applier Agent<br/>(Local Playwright)"]
    O -.->|Every node emits spans| D1["Cloudflare D1<br/>(Jobs, Q&A Bank, Runs, Spans)"]
```

---

## The Agent Crew

| Agent Role | Type | Source / Model | Responsibility |
|---|---|---|---|
| **Scout: Remotive** | Tool | Remotive API | Scans remote software engineering roles |
| **Scout: Arbeitnow** | Tool | Arbeitnow API | Scans European & global remote postings |
| **Scout: RemoteOK** | Tool | RemoteOK API | Scans remote tech & AI roles |
| **Scout: Himalayas** | Tool | Himalayas API | Scans remote-friendly startup roles |
| **Scout: Jobicy** | Tool | Jobicy API | Scans remote engineering & ML postings |
| **Scout: RSS** | Tool | RSS / XML Feeds | Polls custom RSS feeds (e.g. WeWorkRemotely) |
| **Scout: Greenhouse** | Tool | Greenhouse Public ATS | Polls configured company boards |
| **Scout: Lever** | Tool | Lever Public ATS | Polls configured company postings |
| **Scout: Ashby** | Tool | Ashby Public ATS | Polls configured org job boards |
| **Matcher** | LLM | Gemini 3.5 Flash-Lite | Scores candidate-job fit (0–100) and flags skill gaps |
| **Writer** | LLM | Gemini 3.5 Flash-Lite | Drafts concise, tailored cover letters |
| **Q&A Strategist** | LLM | Gemini 3.5 Flash-Lite | Reuses approved Q&A Bank entries & drafts missing answers |
| **Orchestrator** | State | Cloudflare DO (SQLite) | Serializes runs, persists drafts, logs trace spans |
| **Applier** | Tool | Local Playwright | Opens approved postings & prefills fields with human confirm |

---

## Key Features
- **Parallel Per-Board Discovery:** Each job board runs as its own isolated Scout agent with independent error handling, latency tracking, and match metrics.
- **Crew Monitor UI (CrewAI-style):** Real-time pipeline flow diagram, per-agent status cards, span counters, and live activity stream.
- **Traces & Waterfall Inspector (Langfuse-style):** Every run creates a Trace and every agent/LLM step records a Span (`latency_ms`, `span_type`, `model`, `status`, `IN`/`OUT`/`ERR` payloads) stored directly in Cloudflare D1 at zero cost.
- **Human-in-the-Loop Safety:** Jobs pause in the Review Queue before submission, and any edited answer can be saved back to the **Q&A Bank** for automatic reuse.
- **Instant Demo Mode:** Click **Run Demo Trace** in the dashboard to inspect a full multi-board trace waterfall and sample drafted application without needing an API key.

---

## Quick Start (Local)

```bash
npm install
cp .dev.vars.example .dev.vars   # add your free Google AI Studio GEMINI_API_KEY
npm run db:init                  # initialize local D1 SQLite schema
npm run dev                      # start Worker + Mission Control UI
```

Open **http://127.0.0.1:8787** and click **Run Demo Trace** to preview the Crew Monitor and Langfuse-style Trace Waterfall immediately, or configure your resume in **Profile & Sources** and click **Run Live Crew**.

---

## Deploy to Cloudflare (Free Tier)

```bash
npx wrangler login
npx wrangler d1 create job-agent-db   # copy database_id into wrangler.jsonc
npm run db:init:remote
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put API_TOKEN
npm run deploy
```

A Cron Trigger (`0 */6 * * *`) automatically dispatches the agent crew every 6 hours.

---

## Optional: Assisted Apply (Local Playwright)

```bash
npm install -D playwright
npx playwright install chromium
WORKER_URL=http://127.0.0.1:8787 node applier/apply.mjs
```

---

## API Overview

| Method & Endpoint | Description |
|---|---|
| `GET /` | Mission Control web dashboard |
| `GET /api/health` | Health check & configured Gemini model |
| `GET /api/status` | Live Durable Object agent state (`activeAgent`, `activeStep`) |
| `GET /api/stats` | KPI counts & average LLM latency |
| `POST /api/run` | Trigger a live LangGraph pipeline run |
| `POST /api/demo-trace` | Seed a sample multi-board trace & drafted job |
| `GET /api/runs` | List recent run traces |
| `GET /api/spans?runId=...` | List Langfuse-style spans for a trace |
| `GET/PATCH /api/jobs` | Query, edit, approve, or mark jobs applied/skipped |
| `GET/POST/DELETE /api/qa` | Manage the reusable Q&A Memory Bank |
| `GET/PUT /api/profile` | Manage candidate resume, keywords, and job board sources |

---

## Tech Stack
- **Orchestration:** LangGraph.js (`@langchain/langgraph`), Zod
- **LLM:** Gemini 3.5 Flash-Lite (`@langchain/google-genai`)
- **Runtime & Storage:** Cloudflare Workers, Durable Objects (SQLite), Cloudflare D1, Cron Triggers
- **Browser Automation:** Playwright (local opt-in)
- **Observability:** Custom D1-backed Trace & Span Waterfall
