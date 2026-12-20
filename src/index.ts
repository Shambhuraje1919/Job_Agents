import { JobArmyAgent } from "./agent";
import {
  createRun,
  createSpan,
  deleteQAEntry,
  finishRun,
  finishSpan,
  getDashboardStats,
  getJob,
  getProfile,
  insertNewJobs,
  listJobs,
  listQABank,
  listRuns,
  listSpans,
  saveJobAnalysis,
  updateJobReview,
  updateProfile,
  upsertQAEntry,
} from "./db";
import type { Env, JobStatus, Profile, QADraft } from "./types";
import { renderDashboardHtml } from "./ui";

export { JobArmyAgent };

function getAgentStub(env: Env): DurableObjectStub {
  const id = env.JOB_AGENT.idFromName("primary");
  return env.JOB_AGENT.get(id);
}

function isAuthorized(request: Request, env: Env): boolean {
  if (!env.API_TOKEN) return true;
  const auth = request.headers.get("Authorization") ?? "";
  return auth === `Bearer ${env.API_TOKEN}`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    // Dashboard UI
    if (pathname === "/" && request.method === "GET") {
      return new Response(renderDashboardHtml(), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    if (pathname === "/api/health") {
      return Response.json({ ok: true, model: env.GEMINI_MODEL || "gemini-3.5-flash-lite" });
    }

    // Agent status
    if (pathname === "/api/status" && request.method === "GET") {
      return getAgentStub(env).fetch(new Request("https://agent/status"));
    }

    // Clear a stuck run lock after an abrupt crash/restart
    if (pathname === "/api/reset" && request.method === "POST") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      return getAgentStub(env).fetch(new Request("https://agent/reset", { method: "POST" }));
    }

    // Trigger LangGraph pipeline run via Durable Object Agent
    if (pathname === "/api/run" && request.method === "POST") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      const body = await request.text();
      return getAgentStub(env).fetch(
        new Request("https://agent/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: body || JSON.stringify({ triggerType: "manual", maxJobs: 5 }),
        })
      );
    }

    // Profile CRUD
    if (pathname === "/api/profile" && request.method === "GET") {
      const profile = await getProfile(env.DB);
      return Response.json({ profile });
    }

    if (pathname === "/api/profile" && request.method === "PUT") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      const patch = (await request.json()) as Partial<Omit<Profile, "id" | "updated_at">>;
      const profile = await updateProfile(env.DB, patch);
      return Response.json({ profile });
    }

    // Jobs list & detail
    if (pathname === "/api/jobs" && request.method === "GET") {
      const status = (url.searchParams.get("status") || undefined) as JobStatus | undefined;
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 50)));
      const jobs = await listJobs(env.DB, status, limit);
      return Response.json({ jobs });
    }

    if (pathname.startsWith("/api/jobs/") && request.method === "GET") {
      const id = decodeURIComponent(pathname.slice("/api/jobs/".length));
      const job = await getJob(env.DB, id);
      if (!job) return Response.json({ error: "Not found" }, { status: 404 });
      return Response.json({ job });
    }

    if (pathname.startsWith("/api/jobs/") && request.method === "PATCH") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      const id = decodeURIComponent(pathname.slice("/api/jobs/".length));
      const patch = (await request.json()) as {
        status?: JobStatus;
        cover_letter?: string;
        qa_drafts?: QADraft[];
        error_message?: string | null;
      };
      const job = await updateJobReview(env.DB, id, patch);
      if (!job) return Response.json({ error: "Not found" }, { status: 404 });
      return Response.json({ job });
    }

    // Q&A Bank CRUD
    if (pathname === "/api/qa" && request.method === "GET") {
      const entries = await listQABank(env.DB);
      return Response.json({ entries });
    }

    if (pathname === "/api/qa" && request.method === "POST") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      const body = (await request.json()) as {
        id?: string;
        question: string;
        answer: string;
        tags?: string;
      };
      if (!body.question?.trim() || !body.answer?.trim()) {
        return Response.json({ error: "question and answer are required" }, { status: 400 });
      }
      const entry = await upsertQAEntry(env.DB, body);
      return Response.json({ entry });
    }

    if (pathname.startsWith("/api/qa/") && request.method === "DELETE") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      const id = decodeURIComponent(pathname.slice("/api/qa/".length));
      await deleteQAEntry(env.DB, id);
      return Response.json({ ok: true });
    }

    // Runs history
    if (pathname === "/api/runs" && request.method === "GET") {
      const runs = await listRuns(env.DB, 25);
      return Response.json({ runs });
    }

    // Dashboard KPI stats
    if (pathname === "/api/stats" && request.method === "GET") {
      const stats = await getDashboardStats(env.DB);
      return Response.json({ stats });
    }

    // Langfuse-style spans (optionally filtered by runId)
    if (pathname === "/api/spans" && request.method === "GET") {
      const runId = url.searchParams.get("runId") || undefined;
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 100)));
      const spans = await listSpans(env.DB, { runId, limit });
      return Response.json({ spans });
    }

    // Record an external agent span (e.g. local Playwright Applier reporting live progress)
    if (pathname === "/api/spans/log" && request.method === "POST") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      const body = (await request.json()) as {
        run_id?: string;
        job_id?: string | null;
        agent_name?: string;
        span_name?: string;
        status?: "ok" | "skipped" | "error";
        latency_ms?: number;
        input_summary?: string;
        output_summary?: string;
      };
      const spanId = await createSpan(env.DB, {
        run_id: body.run_id || "applier",
        job_id: body.job_id ?? null,
        agent_name: (body.agent_name as "Applier") || "Applier",
        span_name: body.span_name || "playwright_apply",
        span_type: "tool",
        input_summary: body.input_summary ?? "",
      });
      await finishSpan(env.DB, spanId, {
        status: body.status || "ok",
        latency_ms: body.latency_ms ?? 0,
        output_summary: body.output_summary ?? "",
      });
      return Response.json({ ok: true, spanId });
    }

    // Seed a realistic CrewAI + Langfuse demo trace for instant UI preview (no API key needed)
    if (pathname === "/api/demo-trace" && request.method === "POST") {
      if (!isAuthorized(request, env)) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      const runId = await createRun(env.DB, "demo");
      const extId = String(Date.now()).slice(-6);
      const demoJobId = `demo:${extId}`;

      const s1 = await createSpan(env.DB, {
        run_id: runId,
        agent_name: "Scout",
        span_name: "dispatch_board_scouts",
        span_type: "tool",
        input_summary: "Dispatching 5 parallel board Scout agents (Remotive, Arbeitnow, Greenhouse, Lever, Ashby)",
      });
      await finishSpan(env.DB, s1, {
        status: "ok",
        latency_ms: 62,
        output_summary: "All 5 board Scout agents returned results; deduplicated to 3 new postings.",
      });

      const boardDemoSpans = [
        { agent: "Scout: Remotive" as const, span: "scan_remotive", ms: 340, out: "Fetched 25 remote dev postings, 6 matched keywords." },
        { agent: "Scout: Arbeitnow" as const, span: "scan_arbeitnow", ms: 295, out: "Fetched 25 postings, 4 matched keywords." },
        { agent: "Scout: Greenhouse" as const, span: "scan_greenhouse_vercel", ms: 410, out: "Fetched 14 postings, 3 matched keywords." },
        { agent: "Scout: Lever" as const, span: "scan_lever_figma", ms: 380, out: "Fetched 11 postings, 2 matched keywords." },
        { agent: "Scout: Ashby" as const, span: "scan_ashby_linear", ms: 265, out: "Fetched 8 postings, 1 matched keywords." },
      ];
      for (const b of boardDemoSpans) {
        const bs = await createSpan(env.DB, {
          run_id: runId,
          agent_name: b.agent,
          span_name: b.span,
          span_type: "tool",
          input_summary: `board=${b.span.replace("scan_", "")} · keywords=typescript, react, ai`,
        });
        await finishSpan(env.DB, bs, { status: "ok", latency_ms: b.ms, output_summary: b.out });
      }

      await insertNewJobs(env.DB, [
        {
          source: "demo",
          external_id: extId,
          title: "Full-Stack AI Engineer",
          company: "Northstar Labs",
          location: "Remote (Global)",
          url: "https://example.com/jobs/full-stack-ai-engineer",
          description:
            "Build agentic web applications using TypeScript, Cloudflare Workers, LangGraph, and Gemini Flash.",
        },
      ]);

      const s2 = await createSpan(env.DB, {
        run_id: runId,
        job_id: demoJobId,
        agent_name: "Matcher",
        span_name: "score_fit",
        span_type: "llm",
        model: env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        input_summary: "Evaluating Full-Stack AI Engineer @ Northstar Labs against resume & target roles.",
      });
      await finishSpan(env.DB, s2, {
        status: "ok",
        latency_ms: 685,
        output_summary: "Score: 91% (PASS) — Strong overlap on TypeScript, LangGraph orchestration, and edge deployment.",
      });

      const s3 = await createSpan(env.DB, {
        run_id: runId,
        job_id: demoJobId,
        agent_name: "Writer",
        span_name: "write_cover_letter",
        span_type: "llm",
        model: env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        input_summary: "Drafting tailored cover letter (180-250 words) for Northstar Labs.",
      });
      await finishSpan(env.DB, s3, {
        status: "ok",
        latency_ms: 1120,
        output_summary: "Generated 198 words highlighting serverless agent pipelines and rapid prototyping.",
      });

      const s4 = await createSpan(env.DB, {
        run_id: runId,
        job_id: demoJobId,
        agent_name: "Q&A Strategist",
        span_name: "draft_application_qa",
        span_type: "llm",
        model: env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        input_summary: "Checking 3 standard application questions against Q&A Memory Bank.",
      });
      await finishSpan(env.DB, s4, {
        status: "ok",
        latency_ms: 740,
        output_summary: "Prepared 3 Q&A drafts (1 reused from bank, 2 tailored by Gemini Flash).",
      });

      await saveJobAnalysis(env.DB, demoJobId, {
        status: "review",
        fit_score: 91,
        fit_reason: "Strong overlap on TypeScript, LangGraph orchestration, and Cloudflare edge agents.",
        missing_skills: "Kubernetes (nice-to-have)",
        cover_letter:
          "Hi Northstar Labs team,\n\nI saw your opening for a Full-Stack AI Engineer and immediately recognized the stack I build with every day: TypeScript, LangGraph multi-agent graphs, and Cloudflare Workers. Recently I built Job Agent Army — an autonomous discovery, scoring, and Q&A memory pipeline running entirely on edge SQLite (D1) and Gemini Flash.\n\nI love shipping small, fast, reliable agent workflows with human-in-the-loop guardrails and clear tracing so teams can trust what their agents do. I would be excited to bring that mindset to Northstar Labs.\n\nBest,\nCandidate",
        qa_drafts: [
          {
            question: "Why do you want to work at this company?",
            answer:
              "Northstar Labs focuses on practical, reliable agent workflows on modern edge infrastructure, which directly matches what I enjoy building.",
            source: "generated",
          },
          {
            question: "What makes you a strong fit for this role?",
            answer:
              "I combine TypeScript full-stack engineering with hands-on LangGraph orchestration, Cloudflare Durable Objects, and LLM evaluation/tracing.",
            source: "generated",
          },
        ],
      });

      const s5 = await createSpan(env.DB, {
        run_id: runId,
        job_id: demoJobId,
        agent_name: "Orchestrator",
        span_name: "queue_for_review",
        span_type: "db",
        input_summary: "Full-Stack AI Engineer @ Northstar Labs (91% fit)",
      });
      await finishSpan(env.DB, s5, {
        status: "ok",
        latency_ms: 48,
        output_summary: "Queued in Review Queue awaiting human approval before Playwright apply.",
      });

      await finishRun(env.DB, runId, {
        status: "completed",
        jobs_discovered: 1,
        jobs_matched: 1,
        jobs_drafted: 1,
        summary: "[DEMO] Discovered 1 sample role, matched 1 (91%), drafted cover letter & Q&A for review.",
      });

      return Response.json({ ok: true, runId, demoJobId });
    }

    return Response.json({ error: "Not found" }, { status: 404 });
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      getAgentStub(env).fetch(
        new Request("https://agent/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ triggerType: "cron", maxJobs: 5 }),
        })
      )
    );
  },
};
