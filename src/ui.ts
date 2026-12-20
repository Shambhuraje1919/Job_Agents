export function renderDashboardHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Job Agent Army</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0b1020;
      --panel: #131a2e;
      --panel-2: #19223c;
      --border: #263356;
      --text: #e6ecff;
      --muted: #98a6cc;
      --accent: #6ea8fe;
      --ok: #3ddc97;
      --warn: #f7c948;
      --bad: #ff6b6b;
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: var(--bg); color: var(--text); }
    header { display: flex; justify-content: space-between; align-items: center; padding: 16px 24px; border-bottom: 1px solid var(--border); background: var(--panel); flex-wrap: wrap; gap: 12px; }
    h1 { margin: 0; font-size: 18px; letter-spacing: 0.2px; }
    .sub { color: var(--muted); font-size: 12px; }
    main { max-width: 1120px; margin: 0 auto; padding: 20px 24px 60px; }
    nav { display: flex; gap: 8px; margin-bottom: 18px; flex-wrap: wrap; }
    button, .btn { background: var(--panel-2); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 8px 14px; cursor: pointer; font-size: 13px; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
    button:hover { border-color: var(--accent); }
    button.primary { background: #2659c7; border-color: #3a70e8; }
    button.ok { background: #175c43; border-color: var(--ok); }
    button.danger { background: #5e2027; border-color: var(--bad); }
    button.tab.active { background: var(--accent); color: #081226; font-weight: 600; border-color: var(--accent); }
    .card { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 16px; margin-bottom: 14px; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; border: 1px solid var(--border); color: var(--muted); }
    .badge.score { color: #081226; background: var(--ok); border-color: var(--ok); font-weight: 700; }
    .badge.review { color: var(--warn); border-color: var(--warn); }
    .badge.approved { color: var(--ok); border-color: var(--ok); }
    .badge.skipped, .badge.failed { color: var(--bad); border-color: var(--bad); }
    label { display: block; font-size: 12px; color: var(--muted); margin: 10px 0 4px; }
    input, textarea, select { width: 100%; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; font-size: 13px; font-family: inherit; }
    textarea { min-height: 90px; resize: vertical; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    .qa-item { border: 1px solid var(--border); border-radius: 8px; padding: 10px; margin-top: 8px; background: var(--panel-2); }
    .hidden { display: none; }
    .toast { position: fixed; bottom: 18px; right: 18px; background: var(--panel-2); border: 1px solid var(--accent); padding: 10px 14px; border-radius: 10px; font-size: 13px; display: none; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Job Agent Army</h1>
      <div class="sub">LangGraph.js &middot; Cloudflare Agents + D1 &middot; Gemini Flash (Free Tier)</div>
    </div>
    <div class="row">
      <span id="agentStatus" class="badge">Idle</span>
      <button class="primary" id="runBtn" onclick="triggerRun()">Run Discovery &amp; Draft</button>
    </div>
  </header>

  <main>
    <nav>
      <button class="tab active" data-tab="jobs" onclick="switchTab('jobs')">Jobs</button>
      <button class="tab" data-tab="qa" onclick="switchTab('qa')">Q&amp;A Bank</button>
      <button class="tab" data-tab="profile" onclick="switchTab('profile')">Profile &amp; Sources</button>
      <button class="tab" data-tab="runs" onclick="switchTab('runs')">Run History</button>
    </nav>

    <section id="tab-jobs">
      <div class="row" style="margin-bottom:12px;">
        <div class="row">
          <select id="statusFilter" onchange="loadJobs()" style="width:auto;">
            <option value="review">Review Queue</option>
            <option value="approved">Approved (Ready to Apply)</option>
            <option value="applied">Applied</option>
            <option value="skipped">Skipped</option>
            <option value="">All Jobs</option>
          </select>
        </div>
        <button onclick="loadJobs()">Refresh</button>
      </div>
      <div id="jobsList"></div>
    </section>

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
          </div>
          <div><label>Greenhouse Boards (comma-separated slugs)</label><input id="sGreenhouse" placeholder="e.g. vercel, stripe" /></div>
          <div><label>Lever Companies (comma-separated slugs)</label><input id="sLever" placeholder="e.g. figma" /></div>
          <div><label>Ashby Orgs (comma-separated slugs)</label><input id="sAshby" placeholder="e.g. linear" /></div>
        </div>
        <div style="margin-top:14px;">
          <button class="primary" onclick="saveProfile()">Save Profile</button>
        </div>
      </div>
    </section>

    <section id="tab-runs" class="hidden">
      <div id="runsList"></div>
    </section>
  </main>

  <div id="toast" class="toast"></div>

  <script>
    function toast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.style.display = 'block';
      setTimeout(() => { el.style.display = 'none'; }, 3200);
    }

    function esc(s) {
      return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function switchTab(tab) {
      document.querySelectorAll('nav button.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
      ['jobs','qa','profile','runs'].forEach(t => {
        document.getElementById('tab-' + t).classList.toggle('hidden', t !== tab);
      });
      if (tab === 'jobs') loadJobs();
      if (tab === 'qa') loadQA();
      if (tab === 'profile') loadProfile();
      if (tab === 'runs') loadRuns();
    }

    async function api(path, opts) {
      const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || ('HTTP ' + res.status));
      return data;
    }

    async function loadStatus() {
      try {
        const data = await api('/api/status');
        const st = data.state || {};
        const el = document.getElementById('agentStatus');
        el.textContent = st.running ? 'Running...' : (st.lastError ? 'Last run failed' : 'Idle');
        el.className = 'badge ' + (st.running ? 'review' : (st.lastError ? 'failed' : 'approved'));
      } catch {}
    }

    async function triggerRun() {
      const btn = document.getElementById('runBtn');
      btn.disabled = true;
      btn.textContent = 'Running...';
      try {
        const res = await api('/api/run', { method: 'POST', body: JSON.stringify({ maxJobs: 5 }) });
        toast(res.state?.lastSummary || 'Run complete!');
        loadJobs();
      } catch (e) {
        toast('Error: ' + e.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Run Discovery & Draft';
        loadStatus();
      }
    }

    async function loadJobs() {
      const status = document.getElementById('statusFilter').value;
      const data = await api('/api/jobs' + (status ? '?status=' + encodeURIComponent(status) : ''));
      const list = document.getElementById('jobsList');
      if (!data.jobs.length) {
        list.innerHTML = '<div class="card sub">No jobs in this view yet. Add your resume in Profile &amp; Sources, then click Run Discovery &amp; Draft.</div>';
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
      loadJobs();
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
        el.innerHTML = '<div class="card sub">Your Q&amp;A Bank is empty. Add common answers above so the agent reuses them automatically.</div>';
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
            greenhouse: splitCsv(document.getElementById('sGreenhouse').value),
            lever: splitCsv(document.getElementById('sLever').value),
            ashby: splitCsv(document.getElementById('sAshby').value),
          }
        })
      });
      toast('Profile saved');
    }

    async function loadRuns() {
      const data = await api('/api/runs');
      const el = document.getElementById('runsList');
      if (!data.runs.length) {
        el.innerHTML = '<div class="card sub">No runs recorded yet.</div>';
        return;
      }
      el.innerHTML = data.runs.map(r => \`
        <div class="card">
          <div class="row">
            <strong>\${esc(r.trigger_type.toUpperCase())} run</strong>
            <span class="badge \${esc(r.status === 'completed' ? 'approved' : r.status)}">\${esc(r.status)}</span>
          </div>
          <div class="sub" style="margin-top:4px;">\${esc(r.started_at)}</div>
          <p style="font-size:13px;margin:8px 0 0;">\${esc(r.summary || r.error_message || 'In progress...')}</p>
        </div>\`).join('');
    }

    loadStatus();
    loadJobs();
  </script>
</body>
</html>`;
}
