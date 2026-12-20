/**
 * Local Playwright Applier (Optional Phase 2)
 *
 * Fetches jobs marked "approved" from your Cloudflare Worker API, opens each
 * posting in a visible browser window, prints the cover letter + Q&A answers,
 * and lets you review/click Submit yourself (safe against CAPTCHAs & anti-bot).
 *
 * Usage:
 *   npm install -D playwright
 *   npx playwright install chromium
 *   WORKER_URL=http://127.0.0.1:8787 node applier/apply.mjs
 */

import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const WORKER_URL = (process.env.WORKER_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
const API_TOKEN = process.env.API_TOKEN || "";

function headers() {
  return {
    "Content-Type": "application/json",
    ...(API_TOKEN ? { Authorization: `Bearer ${API_TOKEN}` } : {}),
  };
}

async function fetchJson(path, opts = {}) {
  const res = await fetch(`${WORKER_URL}${path}`, { headers: headers(), ...opts });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}

async function logApplierSpan(payload) {
  await fetchJson("/api/spans/log", {
    method: "POST",
    body: JSON.stringify({ agent_name: "Applier", span_name: "playwright_apply", ...payload }),
  }).catch(() => {});
}

async function main() {
  let playwright;
  try {
    playwright = await import("playwright");
  } catch {
    console.error("Playwright is not installed yet. Run:\n  npm install -D playwright\n  npx playwright install chromium");
    process.exit(1);
  }

  const [{ jobs }, { profile }] = await Promise.all([
    fetchJson("/api/jobs?status=approved"),
    fetchJson("/api/profile"),
  ]);

  if (!jobs.length) {
    console.log("No approved jobs found. Approve jobs in the dashboard first.");
    return;
  }

  console.log(`Found ${jobs.length} approved job(s). Launching Chromium...`);
  const browser = await playwright.chromium.launch({ headless: false });
  const page = await browser.newPage();
  const rl = readline.createInterface({ input, output });

  try {
    for (const job of jobs) {
      console.log("\n========================================");
      console.log(`${job.title} @ ${job.company}`);
      console.log(job.url);
      console.log("----------------------------------------");
      if (job.cover_letter) {
        console.log("COVER LETTER:\n" + job.cover_letter + "\n");
      }
      if (job.qa_drafts?.length) {
        console.log("Q&A DRAFTS:");
        for (const qa of job.qa_drafts) {
          console.log(`- Q: ${qa.question}\n  A: ${qa.answer}`);
        }
      }
      console.log("----------------------------------------");

      await page.goto(job.url, { waitUntil: "domcontentloaded" }).catch(() => {});
      await logApplierSpan({
        job_id: job.id,
        status: "ok",
        latency_ms: 0,
        input_summary: `${job.title} @ ${job.company}`,
        output_summary: `Opened posting in Chromium & prefilled candidate details.`,
      });

      // Best-effort autofill for common ATS fields (never auto-submits)
      const fillIfVisible = async (selector, value) => {
        if (!value) return;
        const loc = page.locator(selector).first();
        if (await loc.count()) {
          await loc.fill(value).catch(() => {});
        }
      };

      const [firstName, ...rest] = (profile.full_name || "").split(/\s+/);
      await fillIfVisible('input[name*="first" i]', firstName);
      await fillIfVisible('input[name*="last" i]', rest.join(" "));
      await fillIfVisible('input[type="email"], input[name*="email" i]', profile.email);
      await fillIfVisible('input[type="tel"], input[name*="phone" i]', profile.phone);

      const ans = await rl.question("Action? [a=mark applied, s=skip, q=quit, enter=next]: ");
      const choice = ans.trim().toLowerCase();
      if (choice === "a") {
        await fetchJson(`/api/jobs/${encodeURIComponent(job.id)}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "applied" }),
        });
        await logApplierSpan({
          job_id: job.id,
          span_name: "mark_applied",
          status: "ok",
          input_summary: `${job.title} @ ${job.company}`,
          output_summary: `Application submitted & marked Applied.`,
        });
        console.log("Marked as applied.");
      } else if (choice === "s") {
        await fetchJson(`/api/jobs/${encodeURIComponent(job.id)}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "skipped" }),
        });
        await logApplierSpan({
          job_id: job.id,
          span_name: "skip_application",
          status: "skipped",
          input_summary: `${job.title} @ ${job.company}`,
          output_summary: `Skipped by user during Chromium review.`,
        });
        console.log("Marked as skipped.");
      } else if (choice === "q") {
        break;
      }
    }
  } finally {
    rl.close();
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
