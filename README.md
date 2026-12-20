# Job Agent Army

A **100% free-tier** autonomous job hunt assistant built with:
- **LangGraph.js** (`@langchain/langgraph`) for the multi-agent workflow
- **Cloudflare Workers + Durable Objects (SQLite)** as the Agent runtime & Cron scheduler
- **Cloudflare D1** for jobs, run history, profile, and reusable **Q&A Bank**
- **Gemini Flash** (`@langchain/google-genai`) via Google AI Studio free tier
- **Optional local Playwright applier** (`applier/apply.mjs`) for assisted form filling

## Agent Pipeline
1. **Scout Agent** — Discovers jobs from free APIs (**Remotive**, **Arbeitnow**, **Greenhouse**, **Lever**, **Ashby**) and deduplicates in D1.
2. **Matcher Agent** — Scores each job (0–100) against your resume & target roles via Gemini Flash.
3. **Writer Agent** — Drafts a tailored cover letter for high-fit roles.
4. **Q&A Agent** — Reuses saved answers from your **Q&A Bank** and drafts missing ones.
5. **Human Review** — Approve/edit in the built-in dashboard before applying.

## Quick Start (Local)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.dev.vars.example` to `.dev.vars` and add your free Google AI Studio key (`GEMINI_API_KEY`).
3. Create the local D1 schema:
   ```bash
   npm run db:init
   ```
4. Start the Worker + dashboard:
   ```bash
   npm run dev
   ```
5. Open `http://127.0.0.1:8787`, paste your resume in **Profile & Sources**, add reusable answers in **Q&A Bank**, and click **Run Discovery & Draft**.

## Deploy to Cloudflare (Free Tier)

1. Log in to Cloudflare:
   ```bash
   npx wrangler login
   ```
2. Create the D1 database and copy its `database_id` into `wrangler.jsonc`:
   ```bash
   npx wrangler d1 create job-agent-db
   ```
3. Initialize the remote schema:
   ```bash
   npm run db:init:remote
   ```
4. Set secrets:
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put API_TOKEN
   ```
5. Deploy:
   ```bash
   npm run deploy
   ```

Cron trigger runs automatically every 6 hours (`0 */6 * * *`).

## Optional: Assisted Apply (Playwright)

```bash
npm install -D playwright
npx playwright install chromium
WORKER_URL=http://127.0.0.1:8787 node applier/apply.mjs
```
