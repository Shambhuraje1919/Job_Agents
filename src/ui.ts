export function renderDashboardHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Job Agent Army — Mission Control</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #080d1a;
      --panel: #10172a;
      --panel-2: #16203a;
      --border: #243252;
      --text: #eaf0ff;
      --muted: #93a3c7;
      --accent: #6ea8fe;
      --accent-2: #a78bfa;
      --ok: #34d399;
      --warn: #fbbf24;
      --bad: #f87171;
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: radial-gradient(circle at top right, #121f42 0%, var(--bg) 42%); color: var(--text); min-height: 100vh; }
    header { position: sticky; top: 0; z-index: 20; display: flex; justify-content: space-between; align-items: center; padding: 14px 24px; border-bottom: 1px solid var(--border); background: rgba(16,23,42,0.92); backdrop-filter: blur(8px); flex-wrap: wrap; gap: 12px; }
    h1 { margin: 0; font-size: 18px; letter-spacing: 0.2px; display: flex; align-items: center; gap: 8px; }
    .dot { width: 9px; height: 9px; border-radius: 999px; background: var(--ok); display: inline-block; box-shadow: 0 0 10px var(--ok); }
    .dot.running { background: var(--warn); box-shadow: 0 0 12px var(--warn); animation: pulse 1s infinite; }
    .dot.failed { background: var(--bad); box-shadow: 0 0 10px var(--bad); }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
    .sub { color: var(--muted); font-size: 12px; }
    main { max-width: 1220px; margin: 0 auto; padding: 20px 24px 64px; }
    nav { display: flex; gap: 8px; margin-bottom: 18px; flex-wrap: wrap; }
    button, .btn { background: var(--panel-2); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 8px 13px; cursor: pointer; font-size: 13px; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; transition: border-color 0.15s, background 0.15s; }
    button:hover { border-color: var(--accent); }
    button:disabled { opacity: 0.55; cursor: not-allowed; }
    button.primary { background: linear-gradient(135deg, #2563eb, #4f46e5); border-color: #6366f1; font-weight: 600; }
    button.ghost { background: rgba(167,139,250,0.12); border-color: rgba(167,139,250,0.45); color: #ddd6fe; }
    button.ok { background: #14533c; border-color: var(--ok); }
    button.danger { background: #5c1d24; border-color: var(--bad); }
    button.tab.active { background: var(--accent); color: #071022; font-weight: 700; border-color: var(--accent); }

    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 18px; }
    .kpi { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 14px; }
    .kpi .label { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: 0.6px; }
    .kpi .val { font-size: 26px; font-weight: 700; margin-top: 6px; }

    .flow { display: flex; align-items: center; gap: 8px; overflow-x: auto; padding: 14px; background: var(--panel); border: 1px solid var(--border); border-radius: 12px; margin-bottom: 18px; }
    .node { min-width: 140px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--panel-2); flex: 1; }
    .node.active { border-color: var(--warn); box-shadow: 0 0 0 1px var(--warn), 0 0 20px rgba(251,191,36,0.18); }
    .node.done { border-color: var(--ok); background: rgba(52,211,153,0.08); }
    .handoff-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; border-left: 3px solid var(--ok); background: var(--panel-2); border-radius: 0 8px 8px 0; padding: 8px 12px; margin-bottom: 7px; font-size: 12.5px; }
    .handoff-row.running { border-left-color: var(--warn); }
    .handoff-row.skipped { border-left-color: var(--muted); }
    .handoff-row.error { border-left-color: var(--bad); }
    .node .title { font-weight: 600; font-size: 13px; }
    .arrow { color: var(--muted); font-weight: 700; user-select: none; }

    .crew-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px; margin-bottom: 18px; }
    .crew-card { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
    .crew-card.active { border-color: var(--warn); background: #1a2138; }
    .crew-role { font-weight: 700; font-size: 14px; }
    .badge { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: 999px; font-size: 11px; border: 1px solid var(--border); color: var(--muted); }
    .badge.score { color: #071022; background: var(--ok); border-color: var(--ok); font-weight: 700; }
    .badge.review, .badge.running { color: var(--warn); border-color: var(--warn); }
    .badge.approved, .badge.ok, .badge.completed { color: var(--ok); border-color: var(--ok); }
    .badge.skipped, .badge.failed, .badge.error { color: var(--bad); border-color: var(--bad); }
    .badge.llm { color: #c4b5fd; border-color: #7c3aed; background: rgba(124,58,237,0.12); }
    .badge.tool { color: #93c5fd; border-color: #2563eb; background: rgba(37,99,235,0.12); }
    .badge.db { color: #6ee7b7; border-color: #059669; background: rgba(5,150,105,0.12); }

    .card { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 16px; margin-bottom: 14px; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .split { display: grid; grid-template-columns: 330px 1fr; gap: 14px; }
    @media (max-width: 860px) { .split { grid-template-columns: 1fr; } }
    .trace-item { width: 100%; text-align: left; display: block; padding: 11px 12px; margin-bottom: 8px; background: var(--panel-2); border: 1px solid var(--border); border-radius: 10px; }
    .trace-item.selected { border-color: var(--accent); background: #1a2748; }
    .waterfall-row { border: 1px solid var(--border); background: var(--panel-2); border-radius: 10px; padding: 10px 12px; margin-bottom: 8px; }
    .bar-track { height: 8px; background: #0a1122; border-radius: 999px; overflow: hidden; margin: 8px 0; }
    .bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--accent), var(--accent-2)); }
    .bar-fill.tool { background: linear-gradient(90deg, #3b82f6, #22d3ee); }
    .bar-fill.db { background: linear-gradient(90deg, #10b981, #34d399); }
    .bar-fill.error { background: var(--bad); }
    pre.io { background: #0a1020; border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; font-size: 11.5px; color: #cbd5f5; white-space: pre-wrap; margin: 6px 0 0; }

    label { display: block; font-size: 12px; color: var(--muted); margin: 10px 0 4px; }
    input, textarea, select { width: 100%; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; font-size: 13px; font-family: inherit; }
    textarea { min-height: 90px; resize: vertical; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    .qa-item { border: 1px solid var(--border); border-radius: 8px; padding: 10px; margin-top: 8px; background: var(--panel-2); }
    .hidden { display: none; }
    .toast { position: fixed; bottom: 18px; right: 18px; z-index: 50; background: var(--panel-2); border: 1px solid var(--accent); padding: 10px 14px; border-radius: 10px; font-size: 13px; display: none; box-shadow: 0 12px 30px rgba(0,0,0,0.45); }
  </style>
</head>
<body>
  <header>
    <div>
      <h1><span id="statusDot" class="dot"></span> Job Agent Army <span class="badge">Mission Control</span></h1>
      <div class="sub">LangGraph.js &middot; Crew Roles &middot; Langfuse-style D1 Tracing &middot; Cloudflare Workers + Gemini Flash</div>
    </div>
    <div class="row">
      <span id="agentStatus" class="badge">Idle</span>
      <button class="ghost" id="autopilotBtn" onclick="toggleAutopilot()">Auto-Pilot: OFF</button>
      <button class="ghost" id="demoBtn" onclick="triggerDemo()">Run Demo Trace</button>
      <button class="primary" id="runBtn" onclick="triggerRun()">Run Live Crew</button>
    </div>
  </header>

  <main>
    <div class="kpi-grid">
      <div class="kpi"><div class="label">Jobs Found</div><div class="val" id="kJobs">0</div></div>
      <div class="kpi"><div class="label">Review Queue</div><div class="val" id="kReview" style="color:var(--warn);">0</div></div>
      <div class="kpi"><div class="label">Approved</div><div class="val" id="kApproved" style="color:var(--ok);">0</div></div>
      <div class="kpi"><div class="label">Applied</div><div class="val" id="kApplied" style="color:var(--accent);">0</div></div>
      <div class="kpi"><div class="label">Trace Spans</div><div class="val" id="kSpans" style="color:var(--accent-2);">0</div></div>
      <div class="kpi"><div class="label">Avg LLM Latency</div><div class="val" id="kLatency">0ms</div></div>
    </div>

    <nav>
      <button class="tab active" data-tab="crew" onclick="switchTab('crew')">Crew Monitor</button>
      <button class="tab" data-tab="traces" onclick="switchTab('traces')">Traces &amp; Waterfall (Langfuse)</button>
      <button class="tab" data-tab="jobs" onclick="switchTab('jobs')">Jobs Queue</button>
      <button class="tab" data-tab="qa" onclick="switchTab('qa')">Q&amp;A Bank</button>
      <button class="tab" data-tab="profile" onclick="switchTab('profile')">Profile &amp; Sources</button>
    </nav>

    <!-- CREW MONITOR (CrewAI-style) -->
    <section id="tab-crew">
      <div class="flow" id="pipelineFlow"></div>
      <div class="card">
        <div class="row" style="margin-bottom:10px;">
          <div>
            <strong>Live Agent Handoff Feed</strong>
            <div class="sub">Auto-updates every 2s while running &middot; shows which agent finished &amp; forwarded work next</div>
          </div>
          <span class="badge ok" id="liveBadge">LIVE</span>
        </div>
        <div id="handoffFeed"></div>
      </div>
      <div class="crew-grid" id="crewGrid"></div>
      <div class="card">
        <div class="row" style="margin-bottom:10px;">
          <strong>Recent Agent Activity Stream</strong>
          <button onclick="refreshAll()">Refresh</button>
        </div>
        <div id="activityStream"></div>
      </div>
    </section>

    <!-- TRACES & WATERFALL (Langfuse-style) -->
    <section id="tab-traces" class="hidden">
      <div class="split">
        <div class="card" style="margin:0;">
          <div class="row" style="margin-bottom:10px;">
            <strong>Run Traces</strong>
            <button onclick="loadTraces()">Refresh</button>
          </div>
          <div id="traceList"></div>
        </div>
        <div class="card" style="margin:0;">
          <div class="row" style="margin-bottom:10px;">
            <div>
              <strong>Span Waterfall</strong>
              <div class="sub" id="traceHeader">Select a trace to inspect agent spans, latency, inputs, and outputs.</div>
            </div>
            <span class="badge" id="traceTotalMs"></span>
          </div>
          <div id="waterfallList"></div>
        </div>
      </div>
    </section>

    <!-- JOBS QUEUE -->
    <section id="tab-jobs" class="hidden">
      <div class="row" style="margin-bottom:12px;">
        <select id="statusFilter" onchange="loadJobs()" style="width:auto;">
          <option value="review">Review Queue</option>
          <option value="approved">Approved (Ready to Apply)</option>
          <option value="applied">Applied</option>
          <option value="skipped">Skipped</option>
          <option value="">All Jobs</option>
        </select>
        <div class="row">
          <button class="ok" id="approveAllBtn" onclick="approveAllVisible()">&#10003; Tick &amp; Approve All Visible</button>
          <button onclick="loadJobs()">Refresh</button>
        </div>
      </div>
      <div id="jobsList"></div>
    </section>

    <!-- Q&A BANK -->
    <section id="tab-qa" class="hidden">
      <div class="card">
        <h3 style="margin-top:0;">Add / Update Reusable Q&amp;A</h3>
        <label>Question</label>
        <input id="qaQuestion" placeholder="e.g., What is your work authorization status?" />
        <label>Answer</label>
        <textarea id="qaAnswer" placeholder="Your reusable answer..."></textarea>
        <label>Tags (comma-separated)</label>
        <input id="qaTags" placeholder="logistics, behavioral, technical" />
        <div style="margin-top:10px;">
          <button class="primary" onclick="saveQA()">Save to Q&amp;A Bank</button>
        </div>
      </div>
      <div id="qaList"></div>
    </section>

    <!-- PROFILE & SOURCES -->
    <section id="tab-profile" class="hidden">
      <div class="card">
        <h3 style="margin-top:0;">Candidate Profile &amp; Job Sources</h3>
        <div class="grid">
          <div><label>Full Name</label><input id="pName" /></div>
          <div><label>Email</label><input id="pEmail" /></div>
          <div><label>Phone</label><input id="pPhone" /></div>
          <div><label>Location</label><input id="pLocation" /></div>
          <div><label>LinkedIn URL</label><input id="pLinkedin" /></div>
          <div><label>Portfolio / GitHub URL</label><input id="pPortfolio" /></div>
        </div>
        <label>Target Roles (comma-separated)</label>
        <input id="pRoles" />
        <label>Target Keywords (comma-separated)</label>
        <input id="pKeywords" />
        <label>Excluded Title Keywords (comma-separated)</label>
        <input id="pExcluded" />
        <label>Master Resume Text</label>
        <textarea id="pResume" style="min-height:180px;" placeholder="Paste your resume text here for Gemini Flash scoring, cover letters, and Q&A drafting..."></textarea>
        <div class="grid">
          <div>
            <label><input type="checkbox" id="sRemotive" style="width:auto;margin-right:6px;" />Remotive (Free API)</label>
            <label><input type="checkbox" id="sArbeitnow" style="width:auto;margin-right:6px;" />Arbeitnow (Free API)</label>
            <label><input type="checkbox" id="sRemoteOK" style="width:auto;margin-right:6px;" />RemoteOK (Free API)</label>
            <label><input type="checkbox" id="sHimalayas" style="width:auto;margin-right:6px;" />Himalayas (Free API)</label>
            <label><input type="checkbox" id="sJobicy" style="width:auto;margin-right:6px;" />Jobicy (Free API)</label>
          </div>
          <div><label>Greenhouse Boards (comma-separated slugs)</label><input id="sGreenhouse" placeholder="e.g. anthropic, databricks, vercel" /></div>
          <div><label>Lever Companies (comma-separated slugs)</label><input id="sLever" placeholder="e.g. palantir" /></div>
          <div><label>Ashby Orgs (comma-separated slugs)</label><input id="sAshby" placeholder="e.g. langchain, cohere, perplexity" /></div>
        </div>
        <label>Custom RSS Feed URLs (comma-separated)</label>
        <input id="sRss" placeholder="e.g. https://weworkremotely.com/categories/remote-programming-jobs.rss" />
        <div style="margin-top:14px;">
          <button class="primary" onclick="saveProfile()">Save Profile</button>
        </div>
      </div>
    </section>
  </main>

  <div id="toast" class="toast"></div>

  <script>
    const CREW = [
      { role: 'Scout: Remotive', step: 'scan_remotive', type: 'TOOL', model: 'Remotive API', goal: 'Dedicated Scout monitoring Remotive remote software-dev roles.' },
      { role: 'Scout: Arbeitnow', step: 'scan_arbeitnow', type: 'TOOL', model: 'Arbeitnow API', goal: 'Dedicated Scout scanning Arbeitnow global & EU postings.' },
      { role: 'Scout: RemoteOK', step: 'scan_remoteok', type: 'TOOL', model: 'RemoteOK API', goal: 'Dedicated Scout scanning RemoteOK tech & AI roles.' },
      { role: 'Scout: Himalayas', step: 'scan_himalayas', type: 'TOOL', model: 'Himalayas API', goal: 'Dedicated Scout scanning Himalayas remote-friendly roles.' },
      { role: 'Scout: Jobicy', step: 'scan_jobicy', type: 'TOOL', model: 'Jobicy API', goal: 'Dedicated Scout scanning Jobicy remote tech postings.' },
      { role: 'Scout: RSS', step: 'scan_rss', type: 'TOOL', model: 'RSS / XML Feeds', goal: 'Dedicated Scout polling custom RSS feeds (e.g. WeWorkRemotely).' },
      { role: 'Scout: Greenhouse', step: 'scan_greenhouse', type: 'TOOL', model: 'Greenhouse API', goal: 'Dedicated ATS Scout polling configured Greenhouse company boards.' },
      { role: 'Scout: Lever', step: 'scan_lever', type: 'TOOL', model: 'Lever API', goal: 'Dedicated ATS Scout polling configured Lever company postings.' },
      { role: 'Scout: Ashby', step: 'scan_ashby', type: 'TOOL', model: 'Ashby API', goal: 'Dedicated ATS Scout polling configured Ashby org job boards.' },
      { role: 'Matcher', step: 'score_fit', type: 'LLM', model: 'gemini-3.5-flash-lite', goal: 'Score candidate-job fit (0-100) and flag skill gaps.' },
      { role: 'Writer', step: 'write_cover_letter', type: 'LLM', model: 'gemini-3.5-flash-lite', goal: 'Draft concise, tailored cover letters for high-fit roles.' },
      { role: 'Q&A Strategist', step: 'draft_application_qa', type: 'LLM', model: 'gemini-3.5-flash-lite', goal: 'Reuse approved Q&A Bank answers and draft missing ones.' },
      { role: 'Orchestrator', step: 'queue_for_review', type: 'DB', model: 'Cloudflare DO', goal: 'Serialize runs, persist drafts in D1, and emit trace spans.' },
      { role: 'Applier', step: 'playwright_apply', type: 'TOOL', model: 'Local Chromium', goal: 'Prefill approved applications with human confirmation before submit.' }
    ];

    let selectedRunId = null;
    let lastAgentState = {};
    let autopilotOn = localStorage.getItem('job_army_autopilot') === '1';
    let lastAutopilotKick = 0;

    function updateAutopilotBtn() {
      const btn = document.getElementById('autopilotBtn');
      if (!btn) return;
      btn.textContent = autopilotOn ? 'Auto-Pilot: ON (Continuous)' : 'Auto-Pilot: OFF';
      btn.className = autopilotOn ? 'ok' : 'ghost';
    }

    function toggleAutopilot() {
      autopilotOn = !autopilotOn;
      localStorage.setItem('job_army_autopilot', autopilotOn ? '1' : '0');
      updateAutopilotBtn();
      toast(autopilotOn ? 'Auto-Pilot ON — Crew will run continuously while this tab is open!' : 'Auto-Pilot OFF.');
      if (autopilotOn && !lastAgentState.running) triggerRun();
    }

    function toast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.style.display = 'block';
      setTimeout(() => { el.style.display = 'none'; }, 3400);
    }

    function esc(s) {
      return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function switchTab(tab) {
      document.querySelectorAll('nav button.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
      ['crew','traces','jobs','qa','profile'].forEach(t => {
        document.getElementById('tab-' + t).classList.toggle('hidden', t !== tab);
      });
      if (tab === 'crew') loadCrew();
      if (tab === 'traces') loadTraces();
      if (tab === 'jobs') loadJobs();
      if (tab === 'qa') loadQA();
      if (tab === 'profile') loadProfile();
    }

    async function api(path, opts) {
      const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || ('HTTP ' + res.status));
      return data;
    }

    async function loadStatsAndStatus() {
      try {
        const [{ stats }, { state }] = await Promise.all([api('/api/stats'), api('/api/status')]);
        lastAgentState = state || {};
        document.getElementById('kJobs').textContent = stats.total_jobs;
        document.getElementById('kReview').textContent = stats.review_count;
        document.getElementById('kApproved').textContent = stats.approved_count;
        document.getElementById('kApplied').textContent = stats.applied_count;
        document.getElementById('kSpans').textContent = stats.span_count;
        document.getElementById('kLatency').textContent = (stats.avg_llm_latency_ms || 0) + 'ms';

        const dot = document.getElementById('statusDot');
        const el = document.getElementById('agentStatus');
        if (state.running) {
          dot.className = 'dot running';
          el.className = 'badge running';
          el.textContent = (state.activeAgent || 'Crew') + ': ' + (state.activeStep || 'running');
        } else if (state.lastError) {
          dot.className = 'dot failed';
          el.className = 'badge failed';
          el.textContent = 'Last run failed';
        } else {
          dot.className = 'dot';
          el.className = 'badge approved';
          el.textContent = 'Idle & Ready';
        }
      } catch {}
    }

    function nextAgentFor(s) {
      if (s.status === 'running') return 'In progress...';
      if (s.status === 'error') return 'Halted (error)';
      if (s.span_name === 'score_fit' && s.status === 'skipped') return 'Skipped (< 65%)';
      if (s.agent_name.startsWith('Scout:')) return 'Scout Dispatcher';
      if (s.span_name === 'dispatch_board_scouts') return 'Matcher';
      if (s.span_name === 'score_fit') return 'Writer';
      if (s.span_name === 'write_cover_letter') return 'Q&A Strategist';
      if (s.span_name === 'draft_application_qa') return 'Orchestrator';
      if (s.span_name === 'auto_approve_for_apply') return 'Applier (Ready!)';
      if (s.span_name === 'queue_for_review') return 'Review Queue';
      if (s.span_name === 'playwright_apply') return 'User Submit';
      if (s.span_name === 'mark_applied') return 'Completed (Applied)';
      return 'Done';
    }

    async function loadCrew() {
      const { spans } = await api('/api/spans?limit=60');
      const active = lastAgentState.activeAgent;

      document.getElementById('pipelineFlow').innerHTML = CREW.map((c, idx) => {
        const done = spans.some(s => s.agent_name === c.role && s.status === 'ok');
        const cls = active === c.role ? 'active' : (done ? 'done' : '');
        const icon = active === c.role ? '&#9889;' : (done ? '&#10003;' : '');
        return \`
        <div class="node \${cls}">
          <div class="row"><span class="title">\${icon} \${esc(c.role)}</span><span class="badge \${c.type.toLowerCase()}">\${esc(c.type)}</span></div>
          <div class="sub" style="margin-top:4px;">\${esc(c.step)}</div>
        </div>
        \${idx < CREW.length - 1 ? '<span class="arrow">&#8594;</span>' : ''}\`;
      }).join('');

      const hf = document.getElementById('handoffFeed');
      if (!spans.length) {
        hf.innerHTML = '<div class="sub">No handoffs yet. Click <strong>Run Live Crew</strong> or <strong>Run Demo Trace</strong> to watch live agent handoffs!</div>';
      } else {
        hf.innerHTML = spans.slice(0, 12).map(s => {
          const icon = s.status === 'ok' ? '&#10003;' : (s.status === 'running' ? '&#9889;' : (s.status === 'skipped' ? '&#8594;' : '&#10007;'));
          return \`
            <div class="handoff-row \${esc(s.status)}">
              <div>
                <span>\${icon}</span> <strong>\${esc(s.agent_name)}</strong>
                <span class="sub">(\${esc(s.span_name)})</span>
                <span style="color:var(--accent);font-weight:700;"> &rarr; \${esc(nextAgentFor(s))}</span>
              </div>
              <div class="row">
                <span class="badge \${esc(s.status)}">\${esc(s.status)}</span>
                <span class="sub">\${s.latency_ms}ms</span>
              </div>
            </div>\`;
        }).join('');
      }

      document.getElementById('crewGrid').innerHTML = CREW.map(c => {
        const agentSpans = spans.filter(s => s.agent_name === c.role);
        const last = agentSpans[0];
        const isActive = active === c.role;
        return \`
          <div class="crew-card \${isActive ? 'active' : ''}">
            <div class="row">
              <span class="crew-role">\${esc(c.role)}</span>
              <span class="badge \${isActive ? 'running' : (last ? last.status : '')}">\${isActive ? 'Working...' : (last ? last.status : 'Standby')}</span>
            </div>
            <div class="sub">\${esc(c.goal)}</div>
            <div class="row" style="margin-top:auto;">
              <span class="badge \${c.type.toLowerCase()}">\${esc(c.model)}</span>
              <span class="sub">\${agentSpans.length} span(s)\${last ? ' &middot; ' + last.latency_ms + 'ms' : ''}</span>
            </div>
          </div>\`;
      }).join('');

      const stream = document.getElementById('activityStream');
      if (!spans.length) {
        stream.innerHTML = '<div class="sub">No agent spans yet. Click <strong>Run Demo Trace</strong> (no API key needed) or <strong>Run Live Crew</strong> to watch your agents in action.</div>';
        return;
      }
      stream.innerHTML = spans.slice(0, 12).map(s => \`
        <div class="waterfall-row">
          <div class="row">
            <div><strong>\${esc(s.agent_name)}</strong> &middot; <span class="sub">\${esc(s.span_name)}</span></div>
            <div class="row">
              <span class="badge \${esc(s.span_type)}">\${esc(s.span_type.toUpperCase())}</span>
              <span class="badge \${esc(s.status)}">\${esc(s.status)}</span>
              <span class="sub">\${s.latency_ms}ms</span>
            </div>
          </div>
          <div class="sub" style="margin-top:4px;">\${esc(s.output_summary || s.error_message || s.input_summary || '')}</div>
        </div>\`).join('');
    }

    async function loadTraces() {
      const { runs } = await api('/api/runs');
      const list = document.getElementById('traceList');
      if (!runs.length) {
        list.innerHTML = '<div class="sub">No traces yet. Click <strong>Run Demo Trace</strong> to generate one instantly.</div>';
        document.getElementById('waterfallList').innerHTML = '';
        return;
      }
      if (!selectedRunId || !runs.some(r => r.id === selectedRunId)) {
        selectedRunId = runs[0].id;
      }
      list.innerHTML = runs.map(r => \`
        <button class="trace-item \${r.id === selectedRunId ? 'selected' : ''}" onclick="selectTrace('\${esc(r.id)}')">
          <div class="row">
            <strong>\${esc(r.trigger_type.toUpperCase())} trace</strong>
            <span class="badge \${esc(r.status)}">\${esc(r.status)}</span>
          </div>
          <div class="sub" style="margin-top:4px;">\${esc(r.started_at)}</div>
          <div class="sub" style="margin-top:4px;">\${esc(r.summary || r.error_message || 'Running...')}</div>
        </button>\`).join('');
      await loadWaterfall(selectedRunId);
    }

    async function selectTrace(id) {
      selectedRunId = id;
      await loadTraces();
    }

    async function loadWaterfall(runId) {
      const { spans } = await api('/api/spans?runId=' + encodeURIComponent(runId));
      const total = spans.reduce((sum, s) => sum + (s.latency_ms || 0), 0);
      const maxSpan = Math.max(1, ...spans.map(s => s.latency_ms || 0));
      document.getElementById('traceHeader').textContent = 'Trace ID: ' + runId + ' (' + spans.length + ' spans)';
      document.getElementById('traceTotalMs').textContent = total + 'ms total';
      const el = document.getElementById('waterfallList');
      if (!spans.length) {
        el.innerHTML = '<div class="sub">No spans recorded for this run.</div>';
        return;
      }
      el.innerHTML = spans.map(s => {
        const pct = Math.max(4, Math.round(((s.latency_ms || 0) / maxSpan) * 100));
        return \`
          <div class="waterfall-row">
            <div class="row">
              <div><strong>\${esc(s.agent_name)}</strong> &rarr; \${esc(s.span_name)} \${s.model ? '<span class="badge llm">' + esc(s.model) + '</span>' : ''}</div>
              <div class="row">
                <span class="badge \${esc(s.span_type)}">\${esc(s.span_type.toUpperCase())}</span>
                <span class="badge \${esc(s.status)}">\${esc(s.status)}</span>
                <span class="sub">\${s.latency_ms}ms</span>
              </div>
            </div>
            <div class="bar-track"><div class="bar-fill \${s.status === 'error' ? 'error' : s.span_type}" style="width:\${pct}%;"></div></div>
            \${s.input_summary ? '<pre class="io">IN: ' + esc(s.input_summary) + '</pre>' : ''}
            \${s.output_summary ? '<pre class="io">OUT: ' + esc(s.output_summary) + '</pre>' : ''}
            \${s.error_message ? '<pre class="io" style="border-color:var(--bad);color:#fecaca;">ERR: ' + esc(s.error_message) + '</pre>' : ''}
          </div>\`;
      }).join('');
    }

    async function triggerDemo() {
      const btn = document.getElementById('demoBtn');
      btn.disabled = true;
      try {
        const res = await api('/api/demo-trace', { method: 'POST' });
        selectedRunId = res.runId;
        toast('Demo trace generated! Inspecting in Traces & Waterfall...');
        await refreshAll();
        switchTab('traces');
      } catch (e) {
        toast('Error: ' + e.message);
      } finally {
        btn.disabled = false;
      }
    }

    async function triggerRun() {
      const btn = document.getElementById('runBtn');
      btn.disabled = true;
      btn.textContent = 'Running...';
      try {
        const res = await api('/api/run', { method: 'POST', body: JSON.stringify({ maxJobs: 5 }) });
        selectedRunId = res.runId;
        toast(res.state?.lastSummary || 'Run complete!');
        await refreshAll();
      } catch (e) {
        toast('Error: ' + e.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Run Live Crew';
        loadStatsAndStatus();
      }
    }

    async function loadJobs() {
      const status = document.getElementById('statusFilter').value;
      const data = await api('/api/jobs' + (status ? '?status=' + encodeURIComponent(status) : ''));
      const list = document.getElementById('jobsList');
      if (!data.jobs.length) {
        list.innerHTML = '<div class="card sub">No jobs in this view yet. Try <strong>Run Demo Trace</strong> or configure your resume and click <strong>Run Live Crew</strong>.</div>';
        return;
      }
      list.innerHTML = data.jobs.map(job => {
        const qaHtml = (job.qa_drafts || []).map((qa, idx) => \`
          <div class="qa-item">
            <div class="row"><strong>\${esc(qa.question)}</strong><span class="badge">\${esc(qa.source)}</span></div>
            <textarea id="qa-\${esc(job.id)}-\${idx}">\${esc(qa.answer)}</textarea>
            <button style="margin-top:6px;" onclick="saveDraftToBank('\${esc(job.id)}', \${idx}, \${JSON.stringify(qa.question)})">Save Answer to Q&amp;A Bank</button>
          </div>\`).join('');
        return \`
          <div class="card">
            <div class="row">
              <div>
                <strong>\${esc(job.title)}</strong> &middot; \${esc(job.company)}
                <div class="sub">\${esc(job.location)} &middot; Source: \${esc(job.source)}</div>
              </div>
              <div class="row">
                \${job.fit_score !== null ? '<span class="badge score">' + job.fit_score + '% fit</span>' : ''}
                <span class="badge \${esc(job.status)}">\${esc(job.status)}</span>
                <a class="btn" href="\${esc(job.url)}" target="_blank" rel="noreferrer">Open Posting</a>
              </div>
            </div>
            \${job.fit_reason ? '<p class="sub" style="margin:8px 0;"><strong>Fit:</strong> ' + esc(job.fit_reason) + (job.missing_skills ? ' &middot; <strong>Gaps:</strong> ' + esc(job.missing_skills) : '') + '</p>' : ''}
            <label>Tailored Cover Letter</label>
            <textarea id="cl-\${esc(job.id)}" style="min-height:140px;">\${esc(job.cover_letter || '')}</textarea>
            \${qaHtml}
            <div class="row" style="margin-top:12px;">
              <div class="row">
                <button class="ok" onclick="updateJob('\${esc(job.id)}', 'approved', \${(job.qa_drafts||[]).length}, \${JSON.stringify((job.qa_drafts||[]).map(q => q.question))})">Save &amp; Approve</button>
                <button onclick="updateJob('\${esc(job.id)}', 'applied', \${(job.qa_drafts||[]).length}, \${JSON.stringify((job.qa_drafts||[]).map(q => q.question))})">Mark Applied</button>
                <button class="danger" onclick="updateJob('\${esc(job.id)}', 'skipped', 0, [])">Skip</button>
              </div>
            </div>
          </div>\`;
      }).join('');
    }

    async function approveAllVisible() {
      const status = document.getElementById('statusFilter').value;
      const data = await api('/api/jobs?status=' + encodeURIComponent(status || 'review'));
      const targets = (data.jobs || []).filter(j => j.status === 'review');
      if (!targets.length) return toast('No jobs in Review Queue to approve.');
      for (const job of targets) {
        await api('/api/jobs/' + encodeURIComponent(job.id), {
          method: 'PATCH',
          body: JSON.stringify({ status: 'approved' })
        });
      }
      toast('Approved ' + targets.length + ' job(s) — ready for npm run applier!');
      await refreshAll();
    }

    async function updateJob(id, status, qaCount, qaQuestions) {
      const cover_letter = document.getElementById('cl-' + id)?.value ?? '';
      const qa_drafts = qaCount > 0 ? qaQuestions.map((q, idx) => ({
        question: q,
        answer: document.getElementById('qa-' + id + '-' + idx)?.value ?? '',
        source: 'bank'
      })) : undefined;
      await api('/api/jobs/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify({ status, cover_letter, ...(qa_drafts ? { qa_drafts } : {}) })
      });
      toast('Job updated to ' + status);
      await refreshAll();
    }

    async function saveDraftToBank(jobId, idx, question) {
      const answer = document.getElementById('qa-' + jobId + '-' + idx)?.value ?? '';
      if (!answer.trim()) return toast('Answer is empty');
      await api('/api/qa', { method: 'POST', body: JSON.stringify({ question, answer, tags: 'auto-saved' }) });
      toast('Saved to Q&A Bank');
    }

    async function loadQA() {
      const data = await api('/api/qa');
      const el = document.getElementById('qaList');
      if (!data.entries.length) {
        el.innerHTML = '<div class="card sub">Your Q&amp;A Bank is empty. Add common answers above so the Q&amp;A Strategist reuses them automatically.</div>';
        return;
      }
      el.innerHTML = data.entries.map(e => \`
        <div class="card">
          <div class="row">
            <strong>\${esc(e.question)}</strong>
            <button class="danger" onclick="deleteQA('\${esc(e.id)}')">Delete</button>
          </div>
          <p style="white-space:pre-wrap;font-size:13px;margin:8px 0;">\${esc(e.answer)}</p>
          <div class="sub">Tags: \${esc(e.tags || 'none')}</div>
        </div>\`).join('');
    }

    async function saveQA() {
      const question = document.getElementById('qaQuestion').value;
      const answer = document.getElementById('qaAnswer').value;
      const tags = document.getElementById('qaTags').value;
      if (!question.trim() || !answer.trim()) return toast('Question and answer required');
      await api('/api/qa', { method: 'POST', body: JSON.stringify({ question, answer, tags }) });
      document.getElementById('qaQuestion').value = '';
      document.getElementById('qaAnswer').value = '';
      document.getElementById('qaTags').value = '';
      toast('Saved to Q&A Bank');
      loadQA();
    }

    async function deleteQA(id) {
      await api('/api/qa/' + encodeURIComponent(id), { method: 'DELETE' });
      toast('Deleted');
      loadQA();
    }

    async function loadProfile() {
      const { profile: p } = await api('/api/profile');
      document.getElementById('pName').value = p.full_name || '';
      document.getElementById('pEmail').value = p.email || '';
      document.getElementById('pPhone').value = p.phone || '';
      document.getElementById('pLocation').value = p.location || '';
      document.getElementById('pLinkedin').value = p.linkedin_url || '';
      document.getElementById('pPortfolio').value = p.portfolio_url || '';
      document.getElementById('pRoles').value = p.target_roles || '';
      document.getElementById('pKeywords').value = p.target_keywords || '';
      document.getElementById('pExcluded').value = p.excluded_keywords || '';
      document.getElementById('pResume').value = p.resume_text || '';
      document.getElementById('sRemotive').checked = !!p.sources?.remotive;
      document.getElementById('sArbeitnow').checked = !!p.sources?.arbeitnow;
      document.getElementById('sRemoteOK').checked = !!p.sources?.remoteok;
      document.getElementById('sHimalayas').checked = !!p.sources?.himalayas;
      document.getElementById('sJobicy').checked = !!p.sources?.jobicy;
      document.getElementById('sRss').value = (p.sources?.rss || []).join(', ');
      document.getElementById('sGreenhouse').value = (p.sources?.greenhouse || []).join(', ');
      document.getElementById('sLever').value = (p.sources?.lever || []).join(', ');
      document.getElementById('sAshby').value = (p.sources?.ashby || []).join(', ');
    }

    function splitCsv(v) { return v.split(',').map(s => s.trim()).filter(Boolean); }

    async function saveProfile() {
      await api('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: document.getElementById('pName').value,
          email: document.getElementById('pEmail').value,
          phone: document.getElementById('pPhone').value,
          location: document.getElementById('pLocation').value,
          linkedin_url: document.getElementById('pLinkedin').value,
          portfolio_url: document.getElementById('pPortfolio').value,
          target_roles: document.getElementById('pRoles').value,
          target_keywords: document.getElementById('pKeywords').value,
          excluded_keywords: document.getElementById('pExcluded').value,
          resume_text: document.getElementById('pResume').value,
          sources: {
            remotive: document.getElementById('sRemotive').checked,
            arbeitnow: document.getElementById('sArbeitnow').checked,
            remoteok: document.getElementById('sRemoteOK').checked,
            himalayas: document.getElementById('sHimalayas').checked,
            jobicy: document.getElementById('sJobicy').checked,
            rss: splitCsv(document.getElementById('sRss').value),
            greenhouse: splitCsv(document.getElementById('sGreenhouse').value),
            lever: splitCsv(document.getElementById('sLever').value),
            ashby: splitCsv(document.getElementById('sAshby').value),
          }
        })
      });
      toast('Profile saved');
    }

    async function refreshAll() {
      await loadStatsAndStatus();
      const activeTab = document.querySelector('nav button.tab.active')?.dataset.tab;
      if (activeTab === 'crew') await loadCrew();
      if (activeTab === 'traces') await loadTraces();
      if (activeTab === 'jobs') await loadJobs();
    }

    async function pollLoop() {
      await loadStatsAndStatus();
      const activeTab = document.querySelector('nav button.tab.active')?.dataset.tab;
      if (activeTab === 'crew') await loadCrew();
      if (activeTab === 'traces' && lastAgentState.running) await loadTraces();
      if (autopilotOn && !lastAgentState.running && Date.now() - lastAutopilotKick > 15000) {
        lastAutopilotKick = Date.now();
        triggerRun();
      }
      setTimeout(pollLoop, lastAgentState.running ? 2000 : 4000);
    }

    updateAutopilotBtn();
    refreshAll();
    setTimeout(pollLoop, 2500);
  </script>
</body>
</html>`;
}
