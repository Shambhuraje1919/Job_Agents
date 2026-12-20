import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import {
  getProfile,
  insertNewJobs,
  listQABank,
  saveJobAnalysis,
} from "./db";
import { discoverJobs } from "./sources";
import type { Env, JobRecord, Profile, QADraft, QAEntry } from "./types";

const DEFAULT_QUESTIONS = [
  "Why do you want to work at this company?",
  "What makes you a strong fit for this role?",
  "Describe a relevant project or technical challenge you solved.",
];

const JobArmyState = Annotation.Root({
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
    model: env.GEMINI_MODEL || "gemini-2.0-flash",
    temperature: 0.3,
  });
}

export function buildJobArmyGraph(env: Env) {
  const model = createModel(env);

  // Node 1: Scout Agent — discover new jobs from free APIs and deduplicate in D1
  const scoutNode = async (state: GraphState) => {
    const profile = await getProfile(env.DB);
    const qaBank = await listQABank(env.DB);
    const discovered = await discoverJobs(profile, Math.max(state.maxJobs * 3, 15));
    const newlyInserted = await insertNewJobs(env.DB, discovered);
    const queue = newlyInserted.slice(0, state.maxJobs);
    return {
      profile,
      qaBank,
      discoveredCount: newlyInserted.length,
      queue,
      currentIndex: 0,
      matchedCount: 0,
      draftedCount: 0,
    };
  };

  // Node 2: Matcher Agent — score fit using Gemini Flash
  const matchNode = async (state: GraphState) => {
    const job = state.queue[state.currentIndex];
    if (!job) return {};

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

    if (fitScore < state.minFitScore) {
      await saveJobAnalysis(env.DB, job.id, {
        status: "skipped",
        fit_score: fitScore,
        fit_reason: fitReason,
        missing_skills: missingSkills,
        qa_drafts: [],
      });
    }

    return {
      currentFitScore: fitScore,
      currentFitReason: fitReason,
      currentMissingSkills: missingSkills,
      matchedCount: fitScore >= state.minFitScore ? state.matchedCount + 1 : state.matchedCount,
    };
  };

  // Node 3: Writer Agent — generate a tailored cover letter
  const coverLetterNode = async (state: GraphState) => {
    const job = state.queue[state.currentIndex];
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
    return {
      currentCoverLetter: extractText(res.content).trim(),
    };
  };

  // Node 4: Q&A Agent — reuse Q&A bank answers, draft missing ones with Gemini Flash
  const qaNode = async (state: GraphState) => {
    const job = state.queue[state.currentIndex];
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

    return { currentQADrafts: drafts };
  };

  // Node 5: Persist draft for Human-in-the-Loop review and advance queue
  const queueForReviewNode = async (state: GraphState) => {
    const job = state.queue[state.currentIndex];
    await saveJobAnalysis(env.DB, job.id, {
      status: "review",
      fit_score: state.currentFitScore,
      fit_reason: state.currentFitReason,
      missing_skills: state.currentMissingSkills,
      cover_letter: state.currentCoverLetter,
      qa_drafts: state.currentQADrafts,
    });
    return {
      draftedCount: state.draftedCount + 1,
      currentIndex: state.currentIndex + 1,
    };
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
  triggerType: "manual" | "cron" | "alarm",
  maxJobs = 5
) {
  const graph = buildJobArmyGraph(env);
  const minFitScore = Number(env.MIN_FIT_SCORE || 65);
  return graph.invoke({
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
