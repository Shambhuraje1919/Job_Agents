import { JobArmyAgent } from "./agent";
import {
  deleteQAEntry,
  getJob,
  getProfile,
  listJobs,
  listQABank,
  listRuns,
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
      return Response.json({ ok: true, model: env.GEMINI_MODEL || "gemini-2.0-flash" });
    }

    // Agent status
    if (pathname === "/api/status" && request.method === "GET") {
      return getAgentStub(env).fetch(new Request("https://agent/status"));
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
      const runs = await listRuns(env.DB);
      return Response.json({ runs });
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
