import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import {
  createSpan,
  finishSpan,
  getProfile,
  insertNewJobs,
  listJobs,
  listQABank,
  saveJobAnalysis,
} from "./db";
import { discoverJobsByBoard } from "./sources";
import type {
  AgentRole,
  Env,
  JobRecord,
  Profile,
  QADraft,
  QAEntry,
  SpanType,
} from "./types";

const DEFAULT_QUESTIONS = [
  "Why do you want to work at this company?",
  "What makes you a strong fit for this role?",
  "Describe a relevant project or technical challenge you solved.",
];

export type StepCallback = (agent: AgentRole, step: string) => Promise<void> | void;

const JobArmyState = Annotation.Root({
  runId: Annotation<string>(),
  triggerType: Annotation<"manual" | "cron" | "alarm">(),
  maxJobs: Annotation<number>(),
  minFitScore: Annotation<number>(),
  profile: Annotation<Profile>(),
  qaBank: Annotation<QAEntry[]>(),
  discoveredCount: Annotation<number>(),
  matchedCount: Annotation<number>(),
  draftedCount: Annotation<number>(),
  queue: Annotation<JobRecord[]>(),
  currentIndex: Annotation<number>(),
  currentFitScore: Annotation<number>(),
  currentFitReason: Annotation<string>(),
  currentMissingSkills: Annotation<string>(),
  currentCoverLetter: Annotation<string>(),
  currentQADrafts: Annotation<QADraft[]>(),
  summary: Annotation<string>(),
});

type GraphState = typeof JobArmyState.State;

function extractText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : (part as { text?: string }).text ?? ""))
      .join("\n");
  }
  return String(content ?? "");
}

function parseJsonLoose<T>(raw: string, fallback: T): T {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function createModel(env: Env): ChatGoogleGenerativeAI {
  if (!env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured. Add it to .dev.vars or Cloudflare secrets.");
  }
  return new ChatGoogleGenerativeAI({
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    temperature: 0.3,
  });
}

async function traced<T>(
  env: Env,
  opts: {
    runId: string;
    jobId?: string | null;
    agentName: AgentRole;
    spanName: string;
    spanType: SpanType;
    model?: string | null;
    inputSummary?: string;
    onStep?: StepCallback;
  },
  fn: () => Promise<{ result: T; outputSummary?: string; status?: "ok" | "skipped" }>
): Promise<T> {
  await opts.onStep?.(opts.agentName, opts.spanName);
  const spanId = await createSpan(env.DB, {
    run_id: opts.runId,
    job_id: opts.jobId,
    agent_name: opts.agentName,
    span_name: opts.spanName,
    span_type: opts.spanType,
    model: opts.model ?? null,
    input_summary: opts.inputSummary ?? "",
  });
  const started = Date.now();
  try {
    const { result, outputSummary, status } = await fn();
    await finishSpan(env.DB, spanId, {
      status: status ?? "ok",
      latency_ms: Date.now() - started,
      output_summary: outputSummary ?? "",
    });
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await finishSpan(env.DB, spanId, {
      status: "error",
      latency_ms: Date.now() - started,
      error_message: message,
    });
    throw err;
  }
}

export function buildJobArmyGraph(env: Env, onStep?: StepCallback) {
  const modelName = env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const model = createModel(env);

  // Crew Role 1: Parallel per-board Scout Agents — each job board emits its own observable span
  const scoutNode = async (state: GraphState) =>
    traced(
      env,
      {
        runId: state.runId,
        agentName: "Scout",
        spanName: "dispatch_board_scouts",
        spanType: "tool",
        inputSummary: `maxJobs=${state.maxJobs}, trigger=${state.triggerType}`,
        onStep,
      },
      async () => {
        const profile = await getProfile(env.DB);
        const qaBank = await listQABank(env.DB);

        // Fast path: if D1 already has plenty of unscored jobs, score them immediately
        // instead of stalling on re-fetching 12 external boards every click.
        const existingPending = await listJobs(env.DB, "new", state.maxJobs * 2);
        if (existingPending.length >= state.maxJobs) {
          const queue = existingPending.slice(0, state.maxJobs);
          return {
            result: {
              profile,
              qaBank,
              discoveredCount: 0,
              queue,
              currentIndex: 0,
              matchedCount: 0,
              draftedCount: 0,
            },
            outputSummary: `Fast-path: pulled ${queue.length} pending job(s) from D1 backlog (${existingPending.length}+ waiting) — skipped re-fetching boards.`,
          };
        }

        const boardResults = await discoverJobsByBoard(profile);

        for (const r of boardResults) {
          const spanId = await createSpan(env.DB, {
            run_id: state.runId,
            agent_name: r.agent,
            span_name: `scan_${r.board.replace(/[^a-z0-9]+/gi, "_").toLowerCase()}`,
            span_type: "tool",
            input_summary: `board=${r.board} · keywords=${profile.target_keywords}`,
          });
          await finishSpan(env.DB, spanId, {
            status: r.status,
            latency_ms: r.latency_ms,
            output_summary:
              r.status === "ok"
                ? `Fetched ${r.fetched} postings, ${r.matched} matched preferences.`
                : undefined,
            error_message: r.error ?? null,
          });
        }

        // Interleave across all boards (round-robin) and prefer unseen jobs so
        // Remotive doesn't starve Greenhouse/Ashby/RemoteOK/Himalayas/Jobicy/RSS.
        const maxPool = Math.max(state.maxJobs * 4, 25);
        const interleaved: typeof boardResults[number]["jobs"] = [];
        const maxLen = Math.max(0, ...boardResults.map((r) => r.jobs.length));
        for (let i = 0; i < maxLen && interleaved.length < maxPool * 4; i++) {
          for (const r of boardResults) {
            if (i < r.jobs.length) interleaved.push(r.jobs[i]);
          }
        }
        const newlyInserted = await insertNewJobs(env.DB, interleaved.slice(0, 120));
        // Retry-safe: also pull any previously discovered jobs still in status='new'
        const queue = [...newlyInserted.slice(0, state.maxJobs)];
        if (queue.length < state.maxJobs) {
          const pending = await listJobs(env.DB, "new", state.maxJobs * 2);
          for (const p of pending) {
            if (queue.length >= state.maxJobs) break;
            if (!queue.some((q) => q.id === p.id)) queue.push(p);
          }
        }
        const okBoards = boardResults.filter((r) => r.status === "ok").length;
        return {
          result: {
            profile,
            qaBank,
            discoveredCount: newlyInserted.length,
            queue,
            currentIndex: 0,
            matchedCount: 0,
            draftedCount: 0,
          },
          outputSummary: `Dispatched ${boardResults.length} board agent(s) (${okBoards} ok). Inserted ${newlyInserted.length} new job(s), queued ${queue.length} (incl. pending).`,
        };
      }
    );

  // Crew Role 2: Matcher Agent — score fit using Gemini Flash
  const matchNode = async (state: GraphState) => {
    const job = state.queue[state.currentIndex];
    if (!job) return {};

    return traced(
      env,
      {
        runId: state.runId,
        jobId: job.id,
        agentName: "Matcher",
        spanName: "score_fit",
        spanType: "llm",
        model: modelName,
        inputSummary: `${job.title} @ ${job.company} (${job.location})`,
        onStep,
      },
      async () => {
        const prompt = `You are a technical recruiter evaluating candidate-job fit.
Return ONLY valid JSON with keys:
- "score": integer 0 to 100
- "reason": 1 concise sentence explaining the fit
- "missing_skills": comma-separated short list of gaps (or "None")

Candidate Target Roles: ${state.profile.target_roles}
Candidate Keywords: ${state.profile.target_keywords}
Candidate Resume:
${state.profile.resume_text || "(Resume not provided yet — score based on target roles and keywords.)"}

Job: ${job.title} at ${job.company} (${job.location})
Description:
${job.description.slice(0, 4000)}`;

        const res = await model.invoke(prompt);
        const parsed = parseJsonLoose<{
          score?: number;
          reason?: string;
          missing_skills?: string;
        }>(extractText(res.content), {
          score: 50,
          reason: "Could not parse fit evaluation; queued for manual check.",
          missing_skills: "Unknown",
        });

        const fitScore = Math.max(0, Math.min(100, Math.round(Number(parsed.score ?? 50))));
        const fitReason = String(parsed.reason ?? "");
        const missingSkills = String(parsed.missing_skills ?? "");
        const matched = fitScore >= state.minFitScore;

        if (!matched) {
          await saveJobAnalysis(env.DB, job.id, {
            status: "skipped",
            fit_score: fitScore,
            fit_reason: fitReason,
            missing_skills: missingSkills,
            qa_drafts: [],
          });
        }

        return {
          status: matched ? "ok" : "skipped",
          result: {
            currentFitScore: fitScore,
            currentFitReason: fitReason,
            currentMissingSkills: missingSkills,
            matchedCount: matched ? state.matchedCount + 1 : state.matchedCount,
          },
          outputSummary: `Score: ${fitScore}% (${matched ? "PASS" : "SKIP"}) — ${fitReason}`,
        };
      }
    );
  };

  // Crew Role 3: Writer Agent — generate a tailored cover letter
  const coverLetterNode = async (state: GraphState) => {
    const job = state.queue[state.currentIndex];
    return traced(
      env,
      {
        runId: state.runId,
        jobId: job.id,
        agentName: "Writer",
        spanName: "write_cover_letter",
        spanType: "llm",
        model: modelName,
        inputSummary: `Drafting cover letter for ${job.title} @ ${job.company}`,
        onStep,
      },
      async () => {
        const prompt = `Write a concise, genuine, human-sounding cover letter (180-250 words, plain text, no placeholder brackets except if a detail is completely missing).

Candidate:
Name: ${state.profile.full_name || "Candidate"}
Location: ${state.profile.location || "Remote"}
LinkedIn: ${state.profile.linkedin_url || ""}
Portfolio: ${state.profile.portfolio_url || ""}
Resume:
${state.profile.resume_text || state.profile.target_roles}

Target Role: ${job.title} at ${job.company} (${job.location})
Job Description:
${job.description.slice(0, 3500)}

Focus on concrete overlap with the role. Avoid clichés like "I am thrilled to apply".`;

        const res = await model.invoke(prompt);
        const letter = extractText(res.content).trim();
        return {
          result: { currentCoverLetter: letter },
          outputSummary: `Generated ${letter.split(/\s+/).length} words: "${letter.slice(0, 140)}..."`,
        };
      }
    );
  };

  // Crew Role 4: Q&A Strategist — reuse Q&A bank answers, draft missing ones with Gemini Flash
  const qaNode = async (state: GraphState) => {
    const job = state.queue[state.currentIndex];
    return traced(
      env,
      {
        runId: state.runId,
        jobId: job.id,
        agentName: "Q&A Strategist",
        spanName: "draft_application_qa",
        spanType: "llm",
        model: modelName,
        inputSummary: `Checking ${DEFAULT_QUESTIONS.length} questions against ${state.qaBank.length} bank entries`,
        onStep,
      },
      async () => {
        const bankContext = state.qaBank
          .slice(0, 20)
          .map((q) => `Q: ${q.question}\nA: ${q.answer}`)
          .join("\n\n");

        const drafts: QADraft[] = [];
        const missingQuestions: string[] = [];

        for (const q of DEFAULT_QUESTIONS) {
          const exact = state.qaBank.find(
            (entry) => entry.question.trim().toLowerCase() === q.trim().toLowerCase()
          );
          if (exact) {
            drafts.push({ question: exact.question, answer: exact.answer, source: "bank" });
          } else {
            missingQuestions.push(q);
          }
        }

        if (missingQuestions.length > 0) {
          const prompt = `You are filling out job application questions for ${job.title} at ${job.company}.
Return ONLY valid JSON: { "answers": [ { "question": "...", "answer": "..." } ] }.
Keep each answer 2-4 crisp sentences, tailored to the role and grounded in the candidate profile and Q&A memory bank.

Candidate Resume:
${state.profile.resume_text || state.profile.target_roles}

Existing Q&A Bank:
${bankContext || "(empty)"}

Job Description:
${job.description.slice(0, 3000)}

Questions to answer:
${missingQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n")}`;

          const res = await model.invoke(prompt);
          const parsed = parseJsonLoose<{ answers?: Array<{ question: string; answer: string }> }>(
            extractText(res.content),
            { answers: [] }
          );

          for (const q of missingQuestions) {
            const found = parsed.answers?.find(
              (a) => a.question?.toLowerCase().trim() === q.toLowerCase().trim()
            );
            drafts.push({
              question: q,
              answer: found?.answer?.trim() || "",
              source: "generated",
            });
          }
        }

        const reused = drafts.filter((d) => d.source === "bank").length;
        const generated = drafts.filter((d) => d.source === "generated").length;
        return {
          result: { currentQADrafts: drafts },
          outputSummary: `Prepared ${drafts.length} Q&A drafts (${reused} from bank, ${generated} generated).`,
        };
      }
    );
  };

  // Persist draft for Human-in-the-Loop review (or auto-approve above AUTO_APPROVE_SCORE)
  const autoApproveScore = Number(env.AUTO_APPROVE_SCORE || 0);
  const queueForReviewNode = async (state: GraphState) => {
    const job = state.queue[state.currentIndex];
    const shouldAutoApprove =
      autoApproveScore > 0 && state.currentFitScore >= autoApproveScore;
    const nextStatus = shouldAutoApprove ? "approved" : "review";
    return traced(
      env,
      {
        runId: state.runId,
        jobId: job.id,
        agentName: "Orchestrator",
        spanName: shouldAutoApprove ? "auto_approve_for_apply" : "queue_for_review",
        spanType: "db",
        inputSummary: `${job.title} @ ${job.company} (${state.currentFitScore}%)`,
        onStep,
      },
      async () => {
        await saveJobAnalysis(env.DB, job.id, {
          status: nextStatus,
          fit_score: state.currentFitScore,
          fit_reason: state.currentFitReason,
          missing_skills: state.currentMissingSkills,
          cover_letter: state.currentCoverLetter,
          qa_drafts: state.currentQADrafts,
        });
        return {
          result: {
            draftedCount: state.draftedCount + 1,
            currentIndex: state.currentIndex + 1,
          },
          outputSummary: shouldAutoApprove
            ? `Auto-approved ${job.title} (${state.currentFitScore}% >= ${autoApproveScore}%) — ready for Playwright apply.`
            : `Queued ${job.title} for human review & approval.`,
        };
      }
    );
  };

  const advanceAfterSkipNode = async (state: GraphState) => ({
    currentIndex: state.currentIndex + 1,
  });

  const finalizeNode = async (state: GraphState) => ({
    summary: `Discovered ${state.discoveredCount} new job(s), matched ${state.matchedCount}, drafted ${state.draftedCount} for review.`,
  });

  const routeAfterScout = (state: GraphState) =>
    state.queue.length > 0 ? "match" : "finalize";

  const routeAfterMatch = (state: GraphState) =>
    state.currentFitScore >= state.minFitScore ? "coverLetter" : "advanceAfterSkip";

  const routeAfterAdvance = (state: GraphState) =>
    state.currentIndex < state.queue.length ? "match" : "finalize";

  const graph = new StateGraph(JobArmyState)
    .addNode("scout", scoutNode)
    .addNode("match", matchNode)
    .addNode("coverLetter", coverLetterNode)
    .addNode("qa", qaNode)
    .addNode("queueForReview", queueForReviewNode)
    .addNode("advanceAfterSkip", advanceAfterSkipNode)
    .addNode("finalize", finalizeNode)
    .addEdge(START, "scout")
    .addConditionalEdges("scout", routeAfterScout, ["match", "finalize"])
    .addConditionalEdges("match", routeAfterMatch, ["coverLetter", "advanceAfterSkip"])
    .addEdge("coverLetter", "qa")
    .addEdge("qa", "queueForReview")
    .addConditionalEdges("queueForReview", routeAfterAdvance, ["match", "finalize"])
    .addConditionalEdges("advanceAfterSkip", routeAfterAdvance, ["match", "finalize"])
    .addEdge("finalize", END);

  return graph.compile();
}

export async function runJobArmyPipeline(
  env: Env,
  runId: string,
  triggerType: "manual" | "cron" | "alarm",
  maxJobs = 5,
  onStep?: StepCallback
) {
  const graph = buildJobArmyGraph(env, onStep);
  const minFitScore = Number(env.MIN_FIT_SCORE || 65);
  return graph.invoke({
    runId,
    triggerType,
    maxJobs,
    minFitScore,
    discoveredCount: 0,
    matchedCount: 0,
    draftedCount: 0,
    queue: [],
    currentIndex: 0,
    currentFitScore: 0,
    currentFitReason: "",
    currentMissingSkills: "",
    currentCoverLetter: "",
    currentQADrafts: [],
    summary: "",
  });
}
