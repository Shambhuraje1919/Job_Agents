export interface Env {
  DB: D1Database;
  JOB_AGENT: DurableObjectNamespace;
  GEMINI_API_KEY: string;
  GEMINI_MODEL: string;
  MIN_FIT_SCORE: string;
  AUTO_APPROVE_SCORE?: string;
  API_TOKEN?: string;
}

export type JobStatus =
  | "new"
  | "skipped"
  | "review"
  | "approved"
  | "applied"
  | "failed";

export interface SourcesConfig {
  remotive: boolean;
  arbeitnow: boolean;
  remoteok?: boolean;
  himalayas?: boolean;
  jobicy?: boolean;
  rss?: string[]; // custom RSS feed URLs (e.g. WeWorkRemotely)
  greenhouse: string[]; // board tokens, e.g. ["anthropic", "vercel"]
  lever: string[]; // company slugs, e.g. ["palantir"]
  ashby: string[]; // org slugs, e.g. ["langchain", "cohere", "perplexity"]
}

export interface Profile {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  location: string;
  linkedin_url: string;
  portfolio_url: string;
  target_roles: string;
  target_keywords: string;
  excluded_keywords: string;
  resume_text: string;
  sources: SourcesConfig;
  updated_at: string;
}

export interface QADraft {
  question: string;
  answer: string;
  source: "bank" | "generated";
}

export interface JobRecord {
  id: string;
  source: string;
  external_id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  status: JobStatus;
  fit_score: number | null;
  fit_reason: string | null;
  missing_skills: string | null;
  cover_letter: string | null;
  qa_drafts: QADraft[];
  error_message: string | null;
  discovered_at: string;
  updated_at: string;
}

export interface QAEntry {
  id: string;
  question: string;
  answer: string;
  tags: string;
  usage_count: number;
  updated_at: string;
}

export interface DiscoveredJob {
  source: string;
  external_id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
}

export interface RunRecord {
  id: string;
  trigger_type: "manual" | "cron" | "alarm" | "demo";
  status: "running" | "completed" | "failed";
  jobs_discovered: number;
  jobs_matched: number;
  jobs_drafted: number;
  summary: string | null;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

export type AgentRole =
  | "Scout"
  | "Scout: Remotive"
  | "Scout: Arbeitnow"
  | "Scout: RemoteOK"
  | "Scout: Himalayas"
  | "Scout: Jobicy"
  | "Scout: RSS"
  | "Scout: Greenhouse"
  | "Scout: Lever"
  | "Scout: Ashby"
  | "Matcher"
  | "Writer"
  | "Q&A Strategist"
  | "Applier"
  | "Orchestrator";

export interface BoardAgentResult {
  agent: AgentRole;
  board: string;
  fetched: number;
  matched: number;
  latency_ms: number;
  status: "ok" | "error" | "skipped";
  error?: string;
  jobs: DiscoveredJob[];
}

export type SpanType = "tool" | "llm" | "decision" | "db";

export type SpanStatus = "running" | "ok" | "error" | "skipped";

export interface SpanRecord {
  id: string;
  run_id: string;
  job_id: string | null;
  agent_name: AgentRole;
  span_name: string;
  span_type: SpanType;
  model: string | null;
  status: SpanStatus;
  latency_ms: number;
  input_summary: string | null;
  output_summary: string | null;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface DashboardStats {
  total_jobs: number;
  review_count: number;
  approved_count: number;
  applied_count: number;
  skipped_count: number;
  qa_count: number;
  run_count: number;
  span_count: number;
  avg_llm_latency_ms: number;
}
