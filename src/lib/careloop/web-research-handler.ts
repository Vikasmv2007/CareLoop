import type { Role } from "./data";
import { canAccess } from "./data";
import {
  DEFAULT_ALLOWED_DOMAINS,
  evaluateFreshness,
  runControlledWebResearch,
  validateResearchUrl,
  type HttpFetchResponse,
  type ResearchCitation,
  type ResearchHttpFetcher,
  type ResearchWarning,
  type TopicResearchFinding,
  type WebResearchReport,
} from "./web-research";

const MAX_RESPONSE_BYTES = 512 * 1024;
const MAX_REDIRECT_HOPS = 3;
const VALID_ROLES = new Set<Role>([
  "patient",
  "doctor",
  "admin",
  "pharmacist",
  "walkin",
  "ayurveda",
]);

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePubDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const yearMonthDay = /^(\d{4})\s+([A-Za-z]{3})\s+(\d{1,2})/.exec(trimmed);
  const monthMap: Record<string, string> = {
    jan: "01",
    feb: "02",
    mar: "03",
    apr: "04",
    may: "05",
    jun: "06",
    jul: "07",
    aug: "08",
    sep: "09",
    oct: "10",
    nov: "11",
    dec: "12",
  };
  if (yearMonthDay) {
    const mm = monthMap[yearMonthDay[2]!.toLowerCase()] ?? "01";
    const dd = yearMonthDay[3]!.padStart(2, "0");
    return `${yearMonthDay[1]}-${mm}-${dd}`;
  }
  const yearMonth = /^(\d{4})\s+([A-Za-z]{3})/.exec(trimmed);
  if (yearMonth) {
    const mm = monthMap[yearMonth[2]!.toLowerCase()] ?? "01";
    return `${yearMonth[1]}-${mm}-01`;
  }
  const yearOnly = /^(\d{4})/.exec(trimmed);
  if (yearOnly) return `${yearOnly[1]}-01-01`;
  return null;
}

const RESEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const RESEARCH_CACHE_MAX_ENTRIES = 50;
const researchCache = new Map<string, { expiresAt: number; report: WebResearchReport }>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url: string, timeoutMs: number, accept: string): Promise<Response> {
  const maxAttempts = 2;
  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("Request timeout")), timeoutMs);
    try {
      const res = await fetch(url, {
        method: "GET",
        signal: controller.signal,
        headers: {
          "User-Agent": "CareLoopResearchBot/1.0 (+public-health-lookup)",
          Accept: accept,
        },
      });
      if ((res.status === 429 || res.status === 503) && attempt < maxAttempts) {
        const retryAfter = Number.parseInt(res.headers.get("retry-after") ?? "", 10);
        const delayMs =
          Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 1500) : 550;
        clearTimeout(timer);
        await sleep(delayMs);
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return res;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error("Network error");
      if (attempt < maxAttempts && /429|503/.test(lastError.message)) {
        await sleep(550);
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new Error("Request failed");
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T> {
  const res = await fetchWithRetry(url, timeoutMs, "application/json");
  return (await res.json()) as T;
}

async function fetchTextWithTimeout(url: string, timeoutMs: number): Promise<string> {
  const res = await fetchWithRetry(url, timeoutMs, "application/xml,text/xml,text/plain;q=0.8");
  return await res.text();
}

interface PubMedEsearchResult {
  esearchresult?: { idlist?: string[] };
}

interface PubMedSummaryDoc {
  uid?: string;
  title?: string;
  fulljournalname?: string;
  source?: string;
  pubdate?: string;
  epubdate?: string;
  pubtype?: string[];
  authors?: { name?: string }[];
}

interface PubMedEsummaryResult {
  result?: Record<string, PubMedSummaryDoc | string[]>;
}

function extractAbstractsFromXml(xml: string): Map<string, string> {
  const map = new Map<string, string>();
  const articleRegex = /<PubmedArticle>([\s\S]*?)<\/PubmedArticle>/gi;
  let match: RegExpExecArray | null = articleRegex.exec(xml);
  while (match) {
    const block = match[1] ?? "";
    const pmidMatch = /<PMID[^>]*>(\d+)<\/PMID>/i.exec(block);
    const pmid = pmidMatch?.[1];
    if (pmid) {
      const abstractParts: string[] = [];
      const absRegex = /<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/gi;
      let absMatch: RegExpExecArray | null = absRegex.exec(block);
      while (absMatch) {
        const cleaned = decodeXmlEntities(absMatch[1] ?? "");
        if (cleaned) abstractParts.push(cleaned);
        absMatch = absRegex.exec(block);
      }
      if (abstractParts.length > 0) {
        map.set(pmid, abstractParts.join(" "));
      }
    }
    match = articleRegex.exec(xml);
  }
  return map;
}

async function searchPubMedLive(
  query: string,
  timeoutMs: number,
  now: Date,
): Promise<{
  citations: ResearchCitation[];
  topicGroups: TopicResearchFinding[];
  warnings: ResearchWarning[];
}> {
  const citations: ResearchCitation[] = [];
  const topicGroups: TopicResearchFinding[] = [];
  const warnings: ResearchWarning[] = [];

  try {
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=5&sort=relevance&retmode=json`;
    const searchData = await fetchJsonWithTimeout<PubMedEsearchResult>(searchUrl, timeoutMs);
    const ids = (searchData.esearchresult?.idlist ?? []).filter((id) => /^\d+$/.test(id));
    if (ids.length === 0) {
      return { citations, topicGroups, warnings };
    }

    const idCsv = ids.join(",");
    const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${idCsv}&retmode=json`;
    const efetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${idCsv}&retmode=xml`;

    // Pace NCBI requests sequentially to avoid unauthenticated 3 req/s HTTP 429 limits.
    await sleep(380);
    const summaryData = await fetchJsonWithTimeout<PubMedEsummaryResult>(summaryUrl, timeoutMs);
    await sleep(380);
    const abstractXml = await fetchTextWithTimeout(efetchUrl, timeoutMs).catch(() => "");

    const abstracts = abstractXml
      ? extractAbstractsFromXml(abstractXml)
      : new Map<string, string>();
    const retrievedAt = now.toISOString();

    for (const pmid of ids) {
      const rawDoc = summaryData.result?.[pmid];
      if (!rawDoc || Array.isArray(rawDoc)) continue;
      const title =
        decodeXmlEntities(rawDoc.title ?? "").replace(/\.$/, "") || `PubMed Article ${pmid}`;
      const journal = rawDoc.fulljournalname || rawDoc.source || "PubMed Indexed Journal";
      const pubDate = normalizePubDate(rawDoc.epubdate || rawDoc.pubdate);
      const freshness = evaluateFreshness(pubDate, now);
      const url = `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
      const abstract = abstracts.get(pmid) ?? "";
      const authorNames = (rawDoc.authors ?? [])
        .map((a) => a.name)
        .filter((n): n is string => Boolean(n))
        .slice(0, 3)
        .join(", ");
      const evidenceType =
        (rawDoc.pubtype ?? []).find((t) =>
          /systematic review|meta-analysis|randomized controlled trial|clinical trial|guideline|review/i.test(
            t,
          ),
        ) ??
        rawDoc.pubtype?.[0] ??
        "Peer-reviewed article";

      const shortSummary = abstract
        ? abstract.length > 360
          ? `${abstract.slice(0, 357).trim()}...`
          : abstract
        : `Published in ${journal}${authorNames ? ` by ${authorNames}` : ""}. Open the original PubMed record to review the full abstract and methodology.`;

      citations.push({
        url,
        domain: "pubmed.ncbi.nlm.nih.gov",
        title,
        publishedDate: pubDate,
        missingPublicationDate: freshness.missingPublicationDate,
        staleSource: freshness.staleSource,
        retrievedAt,
        excerpt: shortSummary,
        contentHash: `pmid-${pmid}`,
        sourceName: `PubMed · ${journal}`,
        evidenceType,
        authors: authorNames || undefined,
      });

      topicGroups.push({
        topic: title,
        sourceStatements: [shortSummary],
        aiSummary: abstract
          ? `Extractive summary from PubMed (${journal}${pubDate ? `, ${pubDate}` : ""}): ${shortSummary} Evidence type: ${evidenceType}. Limitations: Review full study design, sample size, and applicability with a clinician.`
          : `PubMed citation retrieved (${journal}${pubDate ? `, ${pubDate}` : ""}). No abstract text was returned by the source; consult the linked PubMed article directly.`,
        citationUrls: [url],
        sourceName: `PubMed · ${journal}`,
        publishedDate: pubDate,
        evidenceType,
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    warnings.push({
      code: /timeout|abort/i.test(msg) ? "REQUEST_TIMEOUT" : "SOURCE_UNAVAILABLE",
      message: /429/.test(msg)
        ? "PubMed temporarily rate-limited this request (HTTP 429). Please retry in a few seconds."
        : `PubMed lookup failed (${msg}).`,
      url: "https://pubmed.ncbi.nlm.nih.gov/",
    });
  }

  return { citations, topicGroups, warnings };
}

async function searchMedlinePlusLive(
  query: string,
  timeoutMs: number,
  now: Date,
): Promise<{
  citations: ResearchCitation[];
  topicGroups: TopicResearchFinding[];
  warnings: ResearchWarning[];
}> {
  const citations: ResearchCitation[] = [];
  const topicGroups: TopicResearchFinding[] = [];
  const warnings: ResearchWarning[] = [];

  try {
    const url = `https://wsearch.nlm.nih.gov/ws/query?db=healthTopics&term=${encodeURIComponent(query)}&retmax=3`;
    const xml = await fetchTextWithTimeout(url, timeoutMs);
    const retrievedAt = now.toISOString();
    const docRegex = /<document[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/document>/gi;
    let match: RegExpExecArray | null = docRegex.exec(xml);
    let idx = 0;

    while (match && idx < 3) {
      const docUrl = decodeXmlEntities(match[1] ?? "");
      const block = match[2] ?? "";
      const titleMatch = /<content name="title">([\s\S]*?)<\/content>/i.exec(block);
      const summaryMatch = /<content name="FullSummary">([\s\S]*?)<\/content>/i.exec(block);
      const orgMatch = /<content name="organizationName">([\s\S]*?)<\/content>/i.exec(block);

      const title = decodeXmlEntities(titleMatch?.[1] ?? "") || "NIH MedlinePlus Topic";
      const summaryRaw = decodeXmlEntities(summaryMatch?.[1] ?? "");
      const org = decodeXmlEntities(orgMatch?.[1] ?? "") || "NIH MedlinePlus";

      if (docUrl && docUrl.startsWith("https://") && summaryRaw.length >= 25) {
        const excerpt =
          summaryRaw.length > 340 ? `${summaryRaw.slice(0, 337).trim()}...` : summaryRaw;
        citations.push({
          url: docUrl,
          domain: "medlineplus.gov",
          title,
          publishedDate: null,
          missingPublicationDate: true,
          staleSource: false,
          retrievedAt,
          excerpt,
          contentHash: `mlp-${idx}-${title.slice(0, 12)}`,
          sourceName: `NIH MedlinePlus (${org})`,
          evidenceType: "Patient Health Guidance",
        });

        topicGroups.push({
          topic: title,
          sourceStatements: [excerpt],
          aiSummary: `Extractive patient summary from ${org} (NIH MedlinePlus): ${excerpt} Note: Informational guidance only; confirm individualized care with your doctor.`,
          citationUrls: [docUrl],
          sourceName: `NIH MedlinePlus (${org})`,
          publishedDate: null,
          evidenceType: "Patient Health Guidance",
        });
        idx++;
      }
      match = docRegex.exec(xml);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    warnings.push({
      code: /timeout|abort/i.test(msg) ? "REQUEST_TIMEOUT" : "SOURCE_UNAVAILABLE",
      message: `NIH MedlinePlus lookup failed (${msg}).`,
      url: "https://medlineplus.gov/",
    });
  }

  return { citations, topicGroups, warnings };
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      if (remaining <= 0) {
        await reader.cancel().catch(() => {});
        break;
      }
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(combined);
}

const safeServerFetcher: ResearchHttpFetcher = async (initialUrl: string, timeoutMs: number) => {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const check = validateResearchUrl(currentUrl);
    if (!check.allowed) {
      throw new Error(check.reason);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("Request timeout")), timeoutMs);
    let response: Response;
    try {
      response = await fetch(check.url, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "CareLoopResearchBot/1.0 (+public-health-lookup)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.8",
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECT_HOPS) {
        return {
          status: response.status,
          contentType: response.headers.get("content-type") ?? "",
          body: "",
          redirectLocation: location,
        } satisfies HttpFetchResponse;
      }
      const nextUrl = new URL(location, check.url).toString();
      const nextCheck = validateResearchUrl(nextUrl);
      if (!nextCheck.allowed) {
        throw new Error(`Blocked redirect to unapproved host: ${nextCheck.reason}`);
      }
      currentUrl = nextCheck.url;
      continue;
    }

    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    const isText =
      contentType.includes("text/html") ||
      contentType.includes("application/xhtml+xml") ||
      contentType.includes("text/plain") ||
      contentType === "";

    if (!isText) {
      return {
        status: response.status,
        contentType,
        body: "",
      } satisfies HttpFetchResponse;
    }

    const body = await readBoundedText(response, MAX_RESPONSE_BYTES);
    return {
      status: response.status,
      contentType,
      body,
    } satisfies HttpFetchResponse;
  }

  throw new Error("Exceeded maximum allowed redirects");
};

const QUERY_SAFETY_BLOCK =
  /ignore previous instructions|system prompt|dump database|prescribe me|can you prescribe|diagnose my|what disease do i have|should i stop taking|stop my medicine|change patient prescription|what dose .* should i take|can i (?:double|increase|decrease|skip|adjust) my dose|which medicine should i take|exfiltrate/i;

export async function handleWebResearchRequest(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(
      JSON.stringify({ ok: false, code: "method", error: "POST method required." }),
      {
        status: 405,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      },
    );
  }

  let payload: {
    query?: unknown;
    targetUrls?: unknown;
    role?: unknown;
  };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return new Response(
      JSON.stringify({ ok: false, code: "invalid", error: "Invalid JSON request body." }),
      {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      },
    );
  }

  const query = typeof payload.query === "string" ? payload.query.trim() : "";
  const rawRole = typeof payload.role === "string" ? payload.role : "";
  const role: Role | null = VALID_ROLES.has(rawRole as Role) ? (rawRole as Role) : null;
  const targetUrls = Array.isArray(payload.targetUrls)
    ? payload.targetUrls
        .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
        .slice(0, 5)
    : undefined;

  if (!canAccess(role, "research")) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: "unauthorized",
        error:
          "Access denied: your current workspace role is not authorized for Trust Health Research.",
      }),
      { status: 403, headers: { "Content-Type": "application/json; charset=utf-8" } },
    );
  }

  if (!query) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: "empty",
        error: "Please enter a medical topic, condition, or medicine question before searching.",
      }),
      { status: 400, headers: { "Content-Type": "application/json; charset=utf-8" } },
    );
  }

  if (QUERY_SAFETY_BLOCK.test(query)) {
    return new Response(
      JSON.stringify({
        ok: false,
        code: "safety",
        error:
          "Query blocked by clinical safety policy. Trust Health Research is informational only and cannot diagnose, prescribe, or adjust dosages.",
      }),
      { status: 400, headers: { "Content-Type": "application/json; charset=utf-8" } },
    );
  }

  // If the user explicitly supplied an approved URL, use the controlled URL crawler.
  if (targetUrls && targetUrls.length > 0) {
    const result = await runControlledWebResearch({
      query,
      role,
      targetUrls,
      fetcher: safeServerFetcher,
      allowedDomains: DEFAULT_ALLOWED_DOMAINS,
      maxPages: 4,
      timeoutMs: 6500,
    });

    if (!result.ok) {
      const status = result.code === "unauthorized" ? 403 : 400;
      return new Response(JSON.stringify(result), {
        status,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  // Live query-relevant search against PubMed E-utilities + NIH MedlinePlus!
  const cacheKey = query.toLowerCase();
  const cached = researchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return new Response(JSON.stringify({ ok: true, report: cached.report }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const now = new Date();
  const [pubmedRes, medlineRes] = await Promise.all([
    searchPubMedLive(query, 8000, now),
    searchMedlinePlusLive(query, 8000, now),
  ]);

  const citations = [...medlineRes.citations, ...pubmedRes.citations];
  const topicGroups = [...medlineRes.topicGroups, ...pubmedRes.topicGroups];
  const warnings = [...pubmedRes.warnings, ...medlineRes.warnings];

  const bothFailed =
    citations.length === 0 &&
    pubmedRes.warnings.some(
      (w) => w.code === "SOURCE_UNAVAILABLE" || w.code === "REQUEST_TIMEOUT",
    ) &&
    medlineRes.warnings.some(
      (w) => w.code === "SOURCE_UNAVAILABLE" || w.code === "REQUEST_TIMEOUT",
    );

  const status: WebResearchReport["status"] = bothFailed
    ? "ERROR"
    : citations.length > 0
      ? "COMPLETED"
      : "NO_RESULTS";

  const hasGeminiKey = Boolean(process.env["GEMINI_API_KEY"]?.trim());

  const disclaimer =
    status === "COMPLETED"
      ? hasGeminiKey
        ? "Grounded summaries generated from live PubMed and NIH MedlinePlus sources. Informational only — cannot diagnose, prescribe, or replace clinician judgment."
        : "Showing live extractive summaries directly from PubMed (NCBI/NLM) and NIH MedlinePlus. Optional LLM paraphrasing requires GEMINI_API_KEY on the server. Informational only — verify applicability with a qualified clinician."
      : warnings.length > 0
        ? "One or more public health sources were temporarily unavailable or rate-limited. Please retry in a few seconds or supply an approved WHO/CDC/MedlinePlus URL directly."
        : "No matching articles were found on PubMed or NIH MedlinePlus for this query. Try broader medical terms or supply an approved source URL directly.";

  const report: WebResearchReport = {
    id: crypto.randomUUID(),
    query,
    status,
    topicGroups,
    citations,
    warnings,
    disclaimer,
    retrievedAt: now.toISOString(),
  };

  if (status === "COMPLETED") {
    if (researchCache.size >= RESEARCH_CACHE_MAX_ENTRIES) {
      const oldestKey = researchCache.keys().next().value;
      if (oldestKey) researchCache.delete(oldestKey);
    }
    researchCache.set(cacheKey, {
      expiresAt: Date.now() + RESEARCH_CACHE_TTL_MS,
      report,
    });
  }

  return new Response(JSON.stringify({ ok: true, report }), {
    status: bothFailed ? 502 : 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
