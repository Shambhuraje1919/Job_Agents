import type { DiscoveredJob, Profile } from "./types";

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function splitKeywords(csv: string): string[] {
  return csv
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function matchesPreferences(job: DiscoveredJob, profile: Profile): boolean {
  const haystack = `${job.title} ${job.company} ${job.description}`.toLowerCase();
  const excluded = splitKeywords(profile.excluded_keywords);
  if (excluded.some((kw) => job.title.toLowerCase().includes(kw))) {
    return false;
  }
  const included = splitKeywords(profile.target_keywords);
  if (included.length === 0) return true;
  return included.some((kw) => haystack.includes(kw));
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "job-agent-army/0.1 (+cloudflare-worker)" },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchRemotive(): Promise<DiscoveredJob[]> {
  type Resp = {
    jobs?: Array<{
      id: number;
      title: string;
      company_name: string;
      candidate_required_location: string;
      url: string;
      description: string;
    }>;
  };
  const data = await fetchJson<Resp>(
    "https://remotive.com/api/remote-jobs?category=software-dev&limit=25"
  );
  return (data?.jobs ?? []).map((j) => ({
    source: "remotive",
    external_id: String(j.id),
    title: j.title,
    company: j.company_name,
    location: j.candidate_required_location || "Remote",
    url: j.url,
    description: stripHtml(j.description ?? ""),
  }));
}

async function fetchArbeitnow(): Promise<DiscoveredJob[]> {
  type Resp = {
    data?: Array<{
      slug: string;
      title: string;
      company_name: string;
      location: string;
      url: string;
      description: string;
    }>;
  };
  const data = await fetchJson<Resp>("https://www.arbeitnow.com/api/job-board-api");
  return (data?.data ?? []).slice(0, 25).map((j) => ({
    source: "arbeitnow",
    external_id: j.slug,
    title: j.title,
    company: j.company_name,
    location: j.location || "Remote",
    url: j.url,
    description: stripHtml(j.description ?? ""),
  }));
}

async function fetchGreenhouse(board: string): Promise<DiscoveredJob[]> {
  type Resp = {
    jobs?: Array<{
      id: number;
      title: string;
      absolute_url: string;
      location?: { name?: string };
      content?: string;
    }>;
  };
  const data = await fetchJson<Resp>(
    `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs?content=true`
  );
  return (data?.jobs ?? []).map((j) => ({
    source: `greenhouse:${board}`,
    external_id: String(j.id),
    title: j.title,
    company: board,
    location: j.location?.name || "",
    url: j.absolute_url,
    description: stripHtml(j.content ?? ""),
  }));
}

async function fetchLever(slug: string): Promise<DiscoveredJob[]> {
  type LeverJob = {
    id: string;
    text: string;
    hostedUrl: string;
    categories?: { location?: string };
    descriptionPlain?: string;
  };
  const data = await fetchJson<LeverJob[]>(
    `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`
  );
  return (Array.isArray(data) ? data : []).map((j) => ({
    source: `lever:${slug}`,
    external_id: j.id,
    title: j.text,
    company: slug,
    location: j.categories?.location || "",
    url: j.hostedUrl,
    description: j.descriptionPlain ?? "",
  }));
}

async function fetchAshby(org: string): Promise<DiscoveredJob[]> {
  type Resp = {
    jobs?: Array<{
      id: string;
      title: string;
      jobUrl: string;
      location?: string;
      descriptionPlain?: string;
    }>;
  };
  const data = await fetchJson<Resp>(
    `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(org)}`
  );
  return (data?.jobs ?? []).map((j) => ({
    source: `ashby:${org}`,
    external_id: j.id,
    title: j.title,
    company: org,
    location: j.location || "",
    url: j.jobUrl,
    description: j.descriptionPlain ?? "",
  }));
}

export async function discoverJobs(profile: Profile, maxResults = 15): Promise<DiscoveredJob[]> {
  const tasks: Promise<DiscoveredJob[]>[] = [];
  if (profile.sources.remotive) tasks.push(fetchRemotive());
  if (profile.sources.arbeitnow) tasks.push(fetchArbeitnow());
  for (const b of profile.sources.greenhouse ?? []) tasks.push(fetchGreenhouse(b));
  for (const l of profile.sources.lever ?? []) tasks.push(fetchLever(l));
  for (const a of profile.sources.ashby ?? []) tasks.push(fetchAshby(a));

  const batches = await Promise.all(tasks);
  const all = batches.flat();
  const filtered = all.filter((j) => matchesPreferences(j, profile));
  return filtered.slice(0, maxResults);
}
