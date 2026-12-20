-- Job Agent Army — Cloudflare D1 (SQLite) Schema

CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  linkedin_url TEXT NOT NULL DEFAULT '',
  portfolio_url TEXT NOT NULL DEFAULT '',
  target_roles TEXT NOT NULL DEFAULT 'Software Engineer, Full Stack Developer',
  target_keywords TEXT NOT NULL DEFAULT 'typescript, react, node, python, ai',
  excluded_keywords TEXT NOT NULL DEFAULT 'senior staff, principal, director',
  resume_text TEXT NOT NULL DEFAULT '',
  sources_json TEXT NOT NULL DEFAULT '{"remotive":true,"arbeitnow":true,"greenhouse":[],"lever":[],"ashby":[]}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO profile (id) VALUES (1);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new', -- new | skipped | review | approved | applied | failed
  fit_score INTEGER,
  fit_reason TEXT,
  missing_skills TEXT,
  cover_letter TEXT,
  qa_drafts_json TEXT NOT NULL DEFAULT '[]',
  error_message TEXT,
  discovered_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_fit_score ON jobs(fit_score DESC);

CREATE TABLE IF NOT EXISTS qa_bank (
  id TEXT PRIMARY KEY,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '',
  usage_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  trigger_type TEXT NOT NULL, -- manual | cron | alarm | demo
  status TEXT NOT NULL DEFAULT 'running', -- running | completed | failed
  jobs_discovered INTEGER NOT NULL DEFAULT 0,
  jobs_matched INTEGER NOT NULL DEFAULT 0,
  jobs_drafted INTEGER NOT NULL DEFAULT 0,
  summary TEXT,
  error_message TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT
);

-- Langfuse-style observability: per-agent / per-LLM spans linked to a run trace
CREATE TABLE IF NOT EXISTS spans (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  job_id TEXT,
  agent_name TEXT NOT NULL,   -- Scout | Matcher | Writer | Q&A Strategist | Applier | Orchestrator
  span_name TEXT NOT NULL,    -- e.g. discover_jobs, score_fit, write_cover_letter
  span_type TEXT NOT NULL,    -- tool | llm | decision | db
  model TEXT,
  status TEXT NOT NULL DEFAULT 'running', -- running | ok | error | skipped
  latency_ms INTEGER NOT NULL DEFAULT 0,
  input_summary TEXT,
  output_summary TEXT,
  error_message TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_spans_run_id ON spans(run_id);
CREATE INDEX IF NOT EXISTS idx_spans_started_at ON spans(started_at DESC);
