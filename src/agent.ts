import { createRun, finishRun } from "./db";
import { runJobArmyPipeline } from "./graph";
import type { AgentRole, Env } from "./types";

interface AgentState {
  running: boolean;
  activeAgent: AgentRole | null;
  activeStep: string | null;
  lastRunId: string | null;
  lastSummary: string | null;
  lastError: string | null;
  lastRunAt: string | null;
}

const DEFAULT_STATE: AgentState = {
  running: false,
  activeAgent: null,
  activeStep: null,
  lastRunId: null,
  lastSummary: null,
  lastError: null,
  lastRunAt: null,
};

/**
 * Cloudflare Durable Object Agent (SQLite-backed, free-tier compatible).
 * Serializes job-army runs, stores live Crew status, and supports scheduled alarms.
 */
export class JobArmyAgent implements DurableObject {
  private ctx: DurableObjectState;
  private env: Env;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }

  private async getState(): Promise<AgentState> {
    return (await this.ctx.storage.get<AgentState>("state")) ?? { ...DEFAULT_STATE };
  }

  private async setState(state: AgentState): Promise<void> {
    await this.ctx.storage.put("state", state);
  }

  async executeRun(triggerType: "manual" | "cron" | "alarm", maxJobs = 5): Promise<Response> {
    const current = await this.getState();
    const lastTs = current.lastRunAt ? Date.parse(current.lastRunAt) : 0;
    const isStale = current.running && Date.now() - lastTs > 120_000;
    if (current.running && !isStale) {
      return Response.json(
        { ok: false, message: "Agent is already running a cycle.", state: current },
        { status: 409 }
      );
    }

    const runId = await createRun(this.env.DB, triggerType);
    await this.setState({
      ...current,
      running: true,
      activeAgent: "Orchestrator",
      activeStep: "starting_pipeline",
      lastRunId: runId,
      lastError: null,
      lastRunAt: new Date().toISOString(),
    });

    try {
      const result = await runJobArmyPipeline(
        this.env,
        runId,
        triggerType,
        maxJobs,
        async (agent, step) => {
          const st = await this.getState();
          await this.setState({ ...st, activeAgent: agent, activeStep: step });
        }
      );
      await finishRun(this.env.DB, runId, {
        status: "completed",
        jobs_discovered: result.discoveredCount,
        jobs_matched: result.matchedCount,
        jobs_drafted: result.draftedCount,
        summary: result.summary,
      });
      const next: AgentState = {
        running: false,
        activeAgent: null,
        activeStep: null,
        lastRunId: runId,
        lastSummary: result.summary,
        lastError: null,
        lastRunAt: new Date().toISOString(),
      };
      await this.setState(next);
      return Response.json({ ok: true, runId, state: next });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await finishRun(this.env.DB, runId, {
        status: "failed",
        jobs_discovered: 0,
        jobs_matched: 0,
        jobs_drafted: 0,
        error_message: message,
      });
      const next: AgentState = {
        running: false,
        activeAgent: null,
        activeStep: null,
        lastRunId: runId,
        lastSummary: current.lastSummary,
        lastError: message,
        lastRunAt: new Date().toISOString(),
      };
      await this.setState(next);
      return Response.json({ ok: false, runId, error: message, state: next }, { status: 500 });
    }
  }

  async alarm(): Promise<void> {
    await this.executeRun("alarm", 5);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/status" && request.method === "GET") {
      const state = await this.getState();
      return Response.json({ ok: true, state });
    }

    if (url.pathname === "/reset" && request.method === "POST") {
      const next: AgentState = {
        ...(await this.getState()),
        running: false,
        activeAgent: null,
        activeStep: null,
      };
      await this.setState(next);
      return Response.json({ ok: true, state: next });
    }

    if (url.pathname === "/run" && request.method === "POST") {
      let body: { triggerType?: "manual" | "cron" | "alarm"; maxJobs?: number } = {};
      try {
        body = (await request.json()) as typeof body;
      } catch {
        // default empty body
      }
      const maxJobs = Math.max(1, Math.min(10, Number(body.maxJobs ?? 5)));
      return this.executeRun(body.triggerType ?? "manual", maxJobs);
    }

    return new Response("Not found", { status: 404 });
  }
}
