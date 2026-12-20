import type {
  AgentRole,
  DashboardStats,
  DiscoveredJob,
  JobRecord,
  JobStatus,
  Profile,
  QADraft,
  QAEntry,
  RunRecord,
  SourcesConfig,
  SpanRecord,
  SpanStatus,
  SpanType,
} from "./types";

const DEFAULT_SOURCES: SourcesConfig = {
  remotive: true,
  arbeitnow: true,
  greenhouse: [],
  lever: [],
  ashby: [],
};

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function jobId(source: string, externalId: string): string {
  return `${source}:${externalId}`;
}

function mapJobRow(row: Record<string, unknown>): JobRecord {
  return {
    id: String(row.id),
    source: String(row.source),
    external_id: String(row.external_id),
    title: String(row.title),
    company: String(row.company),
    location: String(row.location ?? ""),
    url: String(row.url),
    description: String(row.description ?? ""),
    status: (row.status as JobStatus) ?? "new",
    fit_score: row.fit_score === null || row.fit_score === undefined ? null : Number(row.fit_score),
    fit_reason: row.fit_reason ? String(row.fit_reason) : null,
    missing_skills: row.missing_skills ? String(row.missing_skills) : null,
    cover_letter: row.cover_letter ? String(row.cover_letter) : null,
    qa_drafts: parseJson<QADraft[]>(row.qa_drafts_json as string, []),
    error_message: row.error_message ? String(row.error_message) : null,
    discovered_at: String(row.discovered_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export async function getProfile(db: D1Database): Promise<Profile> {
  const row = await db.prepare("SELECT * FROM profile WHERE id = 1").first<Record<string, unknown>>();
  if (!row) {
    await db.prepare("INSERT OR IGNORE INTO profile (id) VALUES (1)").run();
    return getProfile(db);
  }
  return {
    id: 1,
    full_name: String(row.full_name ?? ""),
    email: String(row.email ?? ""),
    phone: String(row.phone ?? ""),
    location: String(row.location ?? ""),
    linkedin_url: String(row.linkedin_url ?? ""),
    portfolio_url: String(row.portfolio_url ?? ""),
    target_roles: String(row.target_roles ?? ""),
    target_keywords: String(row.target_keywords ?? ""),
    excluded_keywords: String(row.excluded_keywords ?? ""),
    resume_text: String(row.resume_text ?? ""),
    sources: parseJson<SourcesConfig>(row.sources_json as string, DEFAULT_SOURCES),
    updated_at: String(row.updated_at ?? ""),
  };
}

export async function updateProfile(
  db: D1Database,
  patch: Partial<Omit<Profile, "id" | "updated_at">>
): Promise<Profile> {
  const current = await getProfile(db);
  const next: Profile = {
    ...current,
    ...patch,
    sources: patch.sources ?? current.sources,
  };
  await db
    .prepare(
      `UPDATE profile SET
        full_name = ?,
        email = ?,
        phone = ?,
        location = ?,
        linkedin_url = ?,
        portfolio_url = ?,
        target_roles = ?,
        target_keywords = ?,
        excluded_keywords = ?,
        resume_text = ?,
        sources_json = ?,
        updated_at = datetime('now')
      WHERE id = 1`
    )
    .bind(
      next.full_name,
      next.email,
      next.phone,
      next.location,
      next.linkedin_url,
      next.portfolio_url,
      next.target_roles,
      next.target_keywords,
      next.excluded_keywords,
      next.resume_text,
      JSON.stringify(next.sources)
    )
    .run();
  return getProfile(db);
}

export async function insertNewJobs(
  db: D1Database,
  discovered: DiscoveredJob[]
): Promise<JobRecord[]> {
  const inserted: JobRecord[] = [];
  for (const job of discovered) {
    const id = jobId(job.source, job.external_id);
    const result = await db
      .prepare(
        `INSERT OR IGNORE INTO jobs (id, source, external_id, title, company, location, url, description, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new')`
      )
      .bind(
        id,
        job.source,
        job.external_id,
        job.title,
        job.company,
        job.location,
        job.url,
        job.description.slice(0, 12000)
      )
      .run();

    if ((result.meta?.changes ?? 0) > 0) {
      inserted.push({
        id,
        source: job.source,
        external_id: job.external_id,
        title: job.title,
        company: job.company,
        location: job.location,
        url: job.url,
        description: job.description.slice(0, 12000),
        status: "new",
        fit_score: null,
        fit_reason: null,
        missing_skills: null,
        cover_letter: null,
        qa_drafts: [],
        error_message: null,
        discovered_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  }
  return inserted;
}

export async function listJobs(
  db: D1Database,
  status?: JobStatus,
  limit = 50
): Promise<JobRecord[]> {
  const stmt = status
    ? db
        .prepare("SELECT * FROM jobs WHERE status = ? ORDER BY COALESCE(fit_score, -1) DESC, discovered_at DESC LIMIT ?")
        .bind(status, limit)
    : db
        .prepare("SELECT * FROM jobs ORDER BY COALESCE(fit_score, -1) DESC, discovered_at DESC LIMIT ?")
        .bind(limit);
  const { results } = await stmt.all<Record<string, unknown>>();
  return (results ?? []).map(mapJobRow);
}

export async function getJob(db: D1Database, id: string): Promise<JobRecord | null> {
  const row = await db.prepare("SELECT * FROM jobs WHERE id = ?").bind(id).first<Record<string, unknown>>();
  return row ? mapJobRow(row) : null;
}

export async function saveJobAnalysis(
  db: D1Database,
  id: string,
  data: {
    status: JobStatus;
    fit_score: number;
    fit_reason: string;
    missing_skills: string;
    cover_letter?: string | null;
    qa_drafts?: QADraft[];
  }
): Promise<void> {
  await db
    .prepare(
      `UPDATE jobs SET
        status = ?,
        fit_score = ?,
        fit_reason = ?,
        missing_skills = ?,
        cover_letter = COALESCE(?, cover_letter),
        qa_drafts_json = ?,
        updated_at = datetime('now')
      WHERE id = ?`
    )
    .bind(
      data.status,
      data.fit_score,
      data.fit_reason,
      data.missing_skills,
      data.cover_letter ?? null,
      JSON.stringify(data.qa_drafts ?? []),
      id
    )
    .run();
}

export async function updateJobReview(
  db: D1Database,
  id: string,
  patch: {
    status?: JobStatus;
    cover_letter?: string;
    qa_drafts?: QADraft[];
    error_message?: string | null;
  }
): Promise<JobRecord | null> {
  const current = await getJob(db, id);
  if (!current) return null;
  await db
    .prepare(
      `UPDATE jobs SET
        status = ?,
        cover_letter = ?,
        qa_drafts_json = ?,
        error_message = ?,
        updated_at = datetime('now')
      WHERE id = ?`
    )
    .bind(
      patch.status ?? current.status,
      patch.cover_letter ?? current.cover_letter,
      JSON.stringify(patch.qa_drafts ?? current.qa_drafts),
      patch.error_message !== undefined ? patch.error_message : current.error_message,
      id
    )
    .run();
  return getJob(db, id);
}

export async function listQABank(db: D1Database): Promise<QAEntry[]> {
  const { results } = await db
    .prepare("SELECT * FROM qa_bank ORDER BY usage_count DESC, updated_at DESC")
    .all<Record<string, unknown>>();
  return (results ?? []).map((r) => ({
    id: String(r.id),
    question: String(r.question),
    answer: String(r.answer),
    tags: String(r.tags ?? ""),
    usage_count: Number(r.usage_count ?? 0),
    updated_at: String(r.updated_at ?? ""),
  }));
}

export async function upsertQAEntry(
  db: D1Database,
  entry: { id?: string; question: string; answer: string; tags?: string }
): Promise<QAEntry> {
  const id = entry.id || crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO qa_bank (id, question, answer, tags, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         question = excluded.question,
         answer = excluded.answer,
         tags = excluded.tags,
         updated_at = datetime('now')`
    )
    .bind(id, entry.question.trim(), entry.answer.trim(), (entry.tags ?? "").trim())
    .run();
  const row = await db.prepare("SELECT * FROM qa_bank WHERE id = ?").bind(id).first<Record<string, unknown>>();
  return {
    id: String(row!.id),
    question: String(row!.question),
    answer: String(row!.answer),
    tags: String(row!.tags ?? ""),
    usage_count: Number(row!.usage_count ?? 0),
    updated_at: String(row!.updated_at ?? ""),
  };
}

export async function deleteQAEntry(db: D1Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM qa_bank WHERE id = ?").bind(id).run();
}

export async function createRun(
  db: D1Database,
  triggerType: "manual" | "cron" | "alarm" | "demo"
): Promise<string> {
  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO runs (id, trigger_type, status) VALUES (?, ?, 'running')")
    .bind(id, triggerType)
    .run();
  return id;
}

export async function finishRun(
  db: D1Database,
  id: string,
  stats: {
    status: "completed" | "failed";
    jobs_discovered: number;
    jobs_matched: number;
    jobs_drafted: number;
    summary?: string;
    error_message?: string;
  }
): Promise<void> {
  await db
    .prepare(
      `UPDATE runs SET
        status = ?,
        jobs_discovered = ?,
        jobs_matched = ?,
        jobs_drafted = ?,
        summary = ?,
        error_message = ?,
        finished_at = datetime('now')
      WHERE id = ?`
    )
    .bind(
      stats.status,
      stats.jobs_discovered,
      stats.jobs_matched,
      stats.jobs_drafted,
      stats.summary ?? null,
      stats.error_message ?? null,
      id
    )
    .run();
}

export async function listRuns(db: D1Database, limit = 15): Promise<RunRecord[]> {
  const { results } = await db
    .prepare("SELECT * FROM runs ORDER BY started_at DESC LIMIT ?")
    .bind(limit)
    .all<Record<string, unknown>>();
  return (results ?? []).map((r) => ({
    id: String(r.id),
    trigger_type: (r.trigger_type as RunRecord["trigger_type"]) ?? "manual",
    status: (r.status as RunRecord["status"]) ?? "completed",
    jobs_discovered: Number(r.jobs_discovered ?? 0),
    jobs_matched: Number(r.jobs_matched ?? 0),
    jobs_drafted: Number(r.jobs_drafted ?? 0),
    summary: r.summary ? String(r.summary) : null,
    error_message: r.error_message ? String(r.error_message) : null,
    started_at: String(r.started_at ?? ""),
    finished_at: r.finished_at ? String(r.finished_at) : null,
  }));
}

export async function createSpan(
  db: D1Database,
  input: {
    run_id: string;
    job_id?: string | null;
    agent_name: AgentRole;
    span_name: string;
    span_type: SpanType;
    model?: string | null;
    input_summary?: string | null;
  }
): Promise<string> {
  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO spans (id, run_id, job_id, agent_name, span_name, span_type, model, status, input_summary)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'running', ?)`
    )
    .bind(
      id,
      input.run_id,
      input.job_id ?? null,
      input.agent_name,
      input.span_name,
      input.span_type,
      input.model ?? null,
      (input.input_summary ?? "").slice(0, 1200)
    )
    .run();
  return id;
}

export async function finishSpan(
  db: D1Database,
  id: string,
  data: {
    status: SpanStatus;
    latency_ms: number;
    output_summary?: string | null;
    error_message?: string | null;
  }
): Promise<void> {
  await db
    .prepare(
      `UPDATE spans SET
        status = ?,
        latency_ms = ?,
        output_summary = ?,
        error_message = ?,
        finished_at = datetime('now')
      WHERE id = ?`
    )
    .bind(
      data.status,
      Math.max(0, Math.round(data.latency_ms)),
      (data.output_summary ?? "").slice(0, 1600),
      data.error_message ? data.error_message.slice(0, 1000) : null,
      id
    )
    .run();
}

export async function listSpans(
  db: D1Database,
  opts?: { runId?: string; limit?: number }
): Promise<SpanRecord[]> {
  const limit = opts?.limit ?? 120;
  const stmt = opts?.runId
    ? db
        .prepare("SELECT * FROM spans WHERE run_id = ? ORDER BY started_at ASC, rowid ASC LIMIT ?")
        .bind(opts.runId, limit)
    : db
        .prepare("SELECT * FROM spans ORDER BY started_at DESC, rowid DESC LIMIT ?")
        .bind(limit);
  const { results } = await stmt.all<Record<string, unknown>>();
  return (results ?? []).map((r) => ({
    id: String(r.id),
    run_id: String(r.run_id),
    job_id: r.job_id ? String(r.job_id) : null,
    agent_name: (r.agent_name as AgentRole) ?? "Orchestrator",
    span_name: String(r.span_name),
    span_type: (r.span_type as SpanType) ?? "tool",
    model: r.model ? String(r.model) : null,
    status: (r.status as SpanStatus) ?? "ok",
    latency_ms: Number(r.latency_ms ?? 0),
    input_summary: r.input_summary ? String(r.input_summary) : null,
    output_summary: r.output_summary ? String(r.output_summary) : null,
    error_message: r.error_message ? String(r.error_message) : null,
    started_at: String(r.started_at ?? ""),
    finished_at: r.finished_at ? String(r.finished_at) : null,
  }));
}

export async function getDashboardStats(db: D1Database): Promise<DashboardStats> {
  const jobCounts = await db
    .prepare(
      `SELECT
         COUNT(*) as total_jobs,
         SUM(CASE WHEN status = 'review' THEN 1 ELSE 0 END) as review_count,
         SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_count,
         SUM(CASE WHEN status = 'applied' THEN 1 ELSE 0 END) as applied_count,
         SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) as skipped_count
       FROM jobs`
    )
    .first<Record<string, unknown>>();

  const qaCount = await db.prepare("SELECT COUNT(*) as c FROM qa_bank").first<{ c: number }>();
  const runCount = await db.prepare("SELECT COUNT(*) as c FROM runs").first<{ c: number }>();
  const spanStats = await db
    .prepare(
      `SELECT
         COUNT(*) as span_count,
         AVG(CASE WHEN span_type = 'llm' AND status = 'ok' THEN latency_ms ELSE NULL END) as avg_llm
       FROM spans`
    )
    .first<Record<string, unknown>>();

  return {
    total_jobs: Number(jobCounts?.total_jobs ?? 0),
    review_count: Number(jobCounts?.review_count ?? 0),
    approved_count: Number(jobCounts?.approved_count ?? 0),
    applied_count: Number(jobCounts?.applied_count ?? 0),
    skipped_count: Number(jobCounts?.skipped_count ?? 0),
    qa_count: Number(qaCount?.c ?? 0),
    run_count: Number(runCount?.c ?? 0),
    span_count: Number(spanStats?.span_count ?? 0),
    avg_llm_latency_ms: Math.round(Number(spanStats?.avg_llm ?? 0)),
  };
}
