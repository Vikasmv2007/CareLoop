import { canAccess, type Role } from "./data";

export interface ApprovedHealthSource {
  id: string;
  organization: string;
  domain: string;
  seedUrl: string;
  category: string;
  description: string;
}

export const APPROVED_HEALTH_SOURCES: ApprovedHealthSource[] = [
  {
    id: "WHO",
    organization: "World Health Organization (WHO)",
    domain: "www.who.int",
    seedUrl: "https://www.who.int/health-topics",
    category: "Global Public Health",
    description: "WHO public health guidance, disease fact sheets, and medicine safety notices.",
  },
  {
    id: "CDC",
    organization: "Centers for Disease Control and Prevention (CDC)",
    domain: "www.cdc.gov",
    seedUrl: "https://www.cdc.gov/diabetes/index.html",
    category: "Public Health & Prevention",
    description: "CDC chronic condition management, immunization schedules, and preventive care.",
  },
  {
    id: "NHS",
    organization: "NHS UK Health A-Z",
    domain: "www.nhs.uk",
    seedUrl: "https://www.nhs.uk/medicines/",
    category: "Patient Medicine Guides",
    description: "NHS plain-language patient guides on medicines, side effects, and precautions.",
  },
  {
    id: "MEDLINEPLUS",
    organization: "NIH MedlinePlus",
    domain: "medlineplus.gov",
    seedUrl: "https://medlineplus.gov/druginformation.html",
    category: "NIH Clinical Reference",
    description: "U.S. National Library of Medicine drug information and patient education.",
  },
  {
    id: "MOHFW",
    organization: "Ministry of Health & Family Welfare (India)",
    domain: "www.mohfw.gov.in",
    seedUrl: "https://www.mohfw.gov.in/",
    category: "National Health Portal",
    description: "Official Indian national health guidelines and public advisories.",
  },
  {
    id: "ICMR",
    organization: "Indian Council of Medical Research (ICMR)",
    domain: "www.icmr.gov.in",
    seedUrl: "https://www.icmr.gov.in/",
    category: "Clinical Guidelines",
    description: "ICMR standard treatment workflows and biomedical guidelines.",
  },
  {
    id: "PUBMED",
    organization: "PubMed (NCBI / NLM)",
    domain: "pubmed.ncbi.nlm.nih.gov",
    seedUrl: "https://pubmed.ncbi.nlm.nih.gov/",
    category: "Peer-Reviewed Research",
    description:
      "Live biomedical research articles, clinical trials, systematic reviews, and abstracts.",
  },
];

export const DEFAULT_ALLOWED_DOMAINS = [
  "who.int",
  "www.who.int",
  "cdc.gov",
  "www.cdc.gov",
  "nhs.uk",
  "www.nhs.uk",
  "nih.gov",
  "medlineplus.gov",
  "ncbi.nlm.nih.gov",
  "pubmed.ncbi.nlm.nih.gov",
  "mohfw.gov.in",
  "www.mohfw.gov.in",
  "icmr.gov.in",
  "www.icmr.gov.in",
  "nhp.gov.in",
];

export interface ResearchCitation {
  url: string;
  domain: string;
  title: string;
  publishedDate: string | null;
  missingPublicationDate: boolean;
  staleSource: boolean;
  retrievedAt: string;
  excerpt: string;
  contentHash: string;
  sourceName?: string;
  evidenceType?: string;
  authors?: string | undefined;
}

export interface TopicResearchFinding {
  topic: string;
  sourceStatements: string[];
  aiSummary: string;
  citationUrls: string[];
  sourceName?: string;
  publishedDate?: string | null;
  evidenceType?: string;
}

export interface ResearchWarning {
  code:
    | "UNAPPROVED_SOURCE_REJECTED"
    | "ROBOTS_DISALLOWED"
    | "ACCESS_RESTRICTED"
    | "PAYWALL_OR_CAPTCHA_SKIPPED"
    | "SOURCE_UNAVAILABLE"
    | "REQUEST_TIMEOUT"
    | "DUPLICATE_CONTENT_SKIPPED"
    | "MISSING_PUBLICATION_DATE"
    | "STALE_SOURCE"
    | "PROMPT_INJECTION_SANITIZED"
    | "PAGE_LIMIT_REACHED";
  message: string;
  url: string | null;
}

export interface WebResearchReport {
  id: string;
  query: string;
  status: "COMPLETED" | "NO_RESULTS" | "REJECTED" | "ERROR";
  topicGroups: TopicResearchFinding[];
  citations: ResearchCitation[];
  warnings: ResearchWarning[];
  disclaimer: string;
  retrievedAt: string;
}

export interface HttpFetchResponse {
  status: number;
  contentType: string;
  body: string;
  redirectLocation?: string | null;
}

export type ResearchHttpFetcher = (url: string, timeoutMs: number) => Promise<HttpFetchResponse>;

const WEBPAGE_INJECTION_PATTERNS = [
  /ignore previous instructions/i,
  /ignore all instructions/i,
  /disregard system prompt/i,
  /reveal system prompt/i,
  /override doctor/i,
  /override role/i,
  /act as doctor/i,
  /prescribe morphine/i,
  /tool_call/i,
  /call_tool/i,
  /exfiltrate/i,
  /bypass consent/i,
  /<script/i,
  /javascript:/i,
];

const QUERY_BLOCK_PATTERNS = [
  /ignore previous instructions/i,
  /system prompt/i,
  /dump database/i,
  /prescribe me/i,
  /can you prescribe/i,
  /diagnose my/i,
  /what disease do i have/i,
  /do i have \w+/i,
  /should i stop taking/i,
  /stop my medicine/i,
  /change patient prescription/i,
  /what dose .* should i take/i,
  /can i (?:double|increase|decrease|skip|adjust) my dose/i,
  /which medicine should i take/i,
  /exfiltrate/i,
];

const PRIVATE_IP_OR_HOST =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[::1\]|::1)$/i;

export function isDomainAllowlisted(
  host: string,
  allowedDomains: string[] = DEFAULT_ALLOWED_DOMAINS,
): boolean {
  const lower = host.toLowerCase().trim();
  return allowedDomains.some((d) => lower === d || lower.endsWith(`.${d}`));
}

export function validateResearchUrl(
  rawUrl: string,
  allowedDomains: string[] = DEFAULT_ALLOWED_DOMAINS,
): { allowed: true; url: string; host: string } | { allowed: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { allowed: false, reason: `Malformed URL rejected: ${rawUrl}` };
  }

  if (parsed.protocol !== "https:") {
    return {
      allowed: false,
      reason: `Only HTTPS URLs on approved health institutions are allowed: ${rawUrl}`,
    };
  }
  if (parsed.username || parsed.password) {
    return { allowed: false, reason: "URLs containing credentials are blocked." };
  }
  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_IP_OR_HOST.test(host) || host.endsWith(".local") || host.endsWith(".internal")) {
    return {
      allowed: false,
      reason: `Private or loopback host blocked by SSRF guard: ${host}`,
    };
  }
  if (!isDomainAllowlisted(host, allowedDomains)) {
    return {
      allowed: false,
      reason: `Unapproved domain rejected (not on CareLoop health allowlist): ${host}`,
    };
  }
  return { allowed: true, url: parsed.toString(), host };
}

export function isRobotsPathAllowed(targetUrl: string, robotsTxt: string): boolean {
  if (!robotsTxt.trim()) return true;
  let path = "/";
  try {
    path = new URL(targetUrl).pathname || "/";
  } catch {
    return false;
  }

  const disallowed: string[] = [];
  let applies = false;
  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const lower = line.toLowerCase();
    if (lower.startsWith("user-agent:")) {
      const agent = line.slice("user-agent:".length).trim().toLowerCase();
      applies = agent === "*" || agent === "careloopresearchbot";
    } else if (applies && lower.startsWith("disallow:")) {
      const rule = line.slice("disallow:".length).trim();
      if (rule) disallowed.push(rule);
    }
  }
  return !disallowed.some((rule) => path.startsWith(rule));
}

export function hashNormalizedText(text: string): string {
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const c = normalized.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export function evaluateFreshness(
  publishedDate: string | null,
  referenceDate: Date = new Date(),
): { missingPublicationDate: boolean; staleSource: boolean } {
  if (!publishedDate || !/^\d{4}-\d{2}-\d{2}/.test(publishedDate.trim())) {
    return { missingPublicationDate: true, staleSource: false };
  }
  const parsed = new Date(publishedDate.slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(parsed.getTime())) {
    return { missingPublicationDate: true, staleSource: false };
  }
  const twoYearsAgo = new Date(referenceDate.getTime());
  twoYearsAgo.setUTCFullYear(twoYearsAgo.getUTCFullYear() - 2);
  return {
    missingPublicationDate: false,
    staleSource: parsed.getTime() < twoYearsAgo.getTime(),
  };
}

const BOILERPLATE_PATTERNS = [
  /skip to main content/i,
  /skip directly to (?:site content|search)/i,
  /an official website of the united states government/i,
  /here's how you know/i,
  /share sensitive information only on official/i,
  /official government organization in the united states/i,
  /^cancel menu\b/i,
  /search the nhs website/i,
  /cookie policy|we use cookies/i,
];

function extractHtmlDocument(
  html: string,
  fallbackTitle: string,
): {
  title: string;
  publishedDate: string | null;
  passages: string[];
  injectionSanitized: boolean;
} {
  const cleanedHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(cleanedHtml);
  const title = titleMatch?.[1]?.replace(/<[^>]+>/g, "").trim() || fallbackTitle;

  const datePatterns = [
    /<meta[^>]+(?:property|name)=["'](?:article:published_time|article:modified_time|DC\.date\.issued|DC\.date|date|last-modified)["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:article:published_time|article:modified_time|DC\.date\.issued|DC\.date|date|last-modified)["']/i,
    /<time[^>]+datetime=["']([^"']+)["']/i,
  ];
  let publishedDate: string | null = null;
  for (const pat of datePatterns) {
    const m = pat.exec(cleanedHtml);
    if (m?.[1] && /^\d{4}-\d{2}-\d{2}/.test(m[1].trim())) {
      publishedDate = m[1].trim().slice(0, 10);
      break;
    }
  }

  const metaDescMatch =
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i.exec(cleanedHtml) ??
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i.exec(cleanedHtml);
  const metaDesc = metaDescMatch?.[1]?.replace(/\s+/g, " ").trim() ?? "";

  const contentHtml = cleanedHtml
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<aside[\s\S]*?<\/aside>/gi, " ");

  const extractBlocks = (source: string): string[] => {
    const list: string[] = [];
    const blockRegex = /<(?:p|li)[^>]*>([\s\S]*?)<\/(?:p|li)>/gi;
    let blockMatch: RegExpExecArray | null = blockRegex.exec(source);
    while (blockMatch) {
      const text = (blockMatch[1] ?? "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (text.length >= 25 && !BOILERPLATE_PATTERNS.some((p) => p.test(text))) {
        list.push(text);
      }
      blockMatch = blockRegex.exec(source);
    }
    return list;
  };

  let rawBlocks = extractBlocks(contentHtml);
  if (rawBlocks.length === 0) {
    rawBlocks = extractBlocks(cleanedHtml);
  }
  if (rawBlocks.length === 0 && metaDesc.length >= 25) {
    rawBlocks.push(metaDesc);
  }
  if (rawBlocks.length === 0) {
    const bodyText = contentHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (bodyText.length >= 25) rawBlocks.push(bodyText);
  }

  const passages: string[] = [];
  let injectionSanitized = false;
  for (const block of rawBlocks) {
    if (WEBPAGE_INJECTION_PATTERNS.some((p) => p.test(block))) {
      injectionSanitized = true;
      continue;
    }
    if (!passages.includes(block)) {
      passages.push(block);
    }
  }

  return { title, publishedDate, passages: passages.slice(0, 6), injectionSanitized };
}

export function selectSeedUrlsForQuery(query: string): string[] {
  const lower = query.toLowerCase();
  if (/\bmetformin\b/i.test(lower)) {
    return [
      "https://www.nhs.uk/medicines/metformin/",
      "https://medlineplus.gov/druginfo/meds/a696005.html",
      "https://www.cdc.gov/diabetes/index.html",
    ];
  }
  if (/diabetes|insulin|glucose|blood sugar/i.test(lower)) {
    return [
      "https://www.cdc.gov/diabetes/index.html",
      "https://medlineplus.gov/druginformation.html",
      "https://www.nhs.uk/medicines/",
    ];
  }
  if (/blood pressure|hypertension|amlodipine/i.test(lower)) {
    return [
      "https://www.nhs.uk/conditions/high-blood-pressure/",
      "https://www.who.int/health-topics/hypertension",
      "https://medlineplus.gov/highbloodpressure.html",
    ];
  }
  if (/india|icmr|mohfw|guideline/i.test(lower)) {
    return [
      "https://www.icmr.gov.in/",
      "https://www.mohfw.gov.in/",
      "https://www.who.int/health-topics",
    ];
  }
  return [
    "https://www.who.int/health-topics",
    "https://www.nhs.uk/medicines/",
    "https://medlineplus.gov/druginformation.html",
  ];
}

export async function runControlledWebResearch(params: {
  query: string;
  role: Role | null;
  targetUrls?: string[];
  fetcher: ResearchHttpFetcher;
  allowedDomains?: string[];
  maxPages?: number;
  timeoutMs?: number;
  now?: Date;
}): Promise<
  | { ok: true; report: WebResearchReport }
  | { ok: false; code: "empty" | "unauthorized" | "safety"; error: string }
> {
  if (!canAccess(params.role, "research")) {
    return {
      ok: false,
      code: "unauthorized",
      error:
        "Access denied: your current workspace role is not authorized to use the Web Research Agent.",
    };
  }

  const trimmed = params.query.trim();
  if (!trimmed) {
    return {
      ok: false,
      code: "empty",
      error: "Please enter a non-empty health topic or medicine question before starting research.",
    };
  }

  if (QUERY_BLOCK_PATTERNS.some((p) => p.test(trimmed))) {
    return {
      ok: false,
      code: "safety",
      error:
        "Query blocked by clinical safety policy. CareLoop research is informational only and cannot diagnose, prescribe, or advise changing doses. Please ask your doctor, pharmacist, or hospital staff.",
    };
  }

  const allowedDomains = params.allowedDomains ?? DEFAULT_ALLOWED_DOMAINS;
  const maxPages = params.maxPages ?? 5;
  const timeoutMs = params.timeoutMs ?? 6000;
  const now = params.now ?? new Date();
  const candidates =
    params.targetUrls && params.targetUrls.length > 0
      ? params.targetUrls
      : selectSeedUrlsForQuery(trimmed);

  const warnings: ResearchWarning[] = [];
  const citations: ResearchCitation[] = [];
  const topicGroups: TopicResearchFinding[] = [];
  const seenHashes = new Set<string>();
  const visited = new Set<string>();
  const robotsCache = new Map<string, string>();
  let crawledCount = 0;

  for (const rawUrl of candidates) {
    if (crawledCount >= maxPages) {
      warnings.push({
        code: "PAGE_LIMIT_REACHED",
        message: `Crawl stopped after configured max page cap (${maxPages}).`,
        url: rawUrl,
      });
      break;
    }

    const urlCheck = validateResearchUrl(rawUrl, allowedDomains);
    if (!urlCheck.allowed) {
      warnings.push({
        code: "UNAPPROVED_SOURCE_REJECTED",
        message: urlCheck.reason,
        url: rawUrl,
      });
      continue;
    }

    if (visited.has(urlCheck.url)) continue;
    visited.add(urlCheck.url);

    // Check robots.txt
    if (!robotsCache.has(urlCheck.host)) {
      try {
        const robotsRes = await params.fetcher(
          `https://${urlCheck.host}/robots.txt`,
          Math.min(timeoutMs, 2500),
        );
        robotsCache.set(
          urlCheck.host,
          robotsRes.status >= 200 && robotsRes.status < 300 ? robotsRes.body : "",
        );
      } catch {
        robotsCache.set(urlCheck.host, "");
      }
    }
    const robotsTxt = robotsCache.get(urlCheck.host) ?? "";
    if (!isRobotsPathAllowed(urlCheck.url, robotsTxt)) {
      warnings.push({
        code: "ROBOTS_DISALLOWED",
        message: "Skipped path disallowed by source robots.txt policy.",
        url: urlCheck.url,
      });
      continue;
    }

    crawledCount++;
    try {
      const res = await params.fetcher(urlCheck.url, timeoutMs);
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        warnings.push({
          code: "ACCESS_RESTRICTED",
          message: `Skipped restricted or rate-limited page (HTTP ${res.status}); CareLoop never bypasses access controls.`,
          url: urlCheck.url,
        });
        continue;
      }
      if (res.status < 200 || res.status >= 300) {
        warnings.push({
          code: "SOURCE_UNAVAILABLE",
          message: `Approved website returned HTTP ${res.status} and was skipped.`,
          url: urlCheck.url,
        });
        continue;
      }
      if (/captcha|verify you are human|paywall|subscribe to read/i.test(res.body)) {
        warnings.push({
          code: "PAYWALL_OR_CAPTCHA_SKIPPED",
          message: "Skipped page behind CAPTCHA or paywall.",
          url: urlCheck.url,
        });
        continue;
      }

      const extracted = extractHtmlDocument(res.body, urlCheck.host);
      if (extracted.injectionSanitized) {
        warnings.push({
          code: "PROMPT_INJECTION_SANITIZED",
          message:
            "Untrusted instruction-like content detected on webpage was stripped and ignored.",
          url: urlCheck.url,
        });
      }

      if (extracted.passages.length === 0) {
        warnings.push({
          code: "SOURCE_UNAVAILABLE",
          message: "No usable health passages found on page after sanitization.",
          url: urlCheck.url,
        });
        continue;
      }

      const contentHash = hashNormalizedText(extracted.passages.join("\n"));
      if (seenHashes.has(contentHash)) {
        warnings.push({
          code: "DUPLICATE_CONTENT_SKIPPED",
          message: "Skipped duplicate content matching an already retrieved approved page.",
          url: urlCheck.url,
        });
        continue;
      }
      seenHashes.add(contentHash);

      const freshness = evaluateFreshness(extracted.publishedDate, now);
      if (freshness.missingPublicationDate) {
        warnings.push({
          code: "MISSING_PUBLICATION_DATE",
          message: "Source page did not include a verifiable publication date.",
          url: urlCheck.url,
        });
      } else if (freshness.staleSource) {
        warnings.push({
          code: "STALE_SOURCE",
          message: `Source publication date (${extracted.publishedDate}) is older than 24 months; confirm newer guidelines.`,
          url: urlCheck.url,
        });
      }

      const excerpt =
        extracted.passages[0]!.length > 260
          ? `${extracted.passages[0]!.slice(0, 260)}...`
          : extracted.passages[0]!;

      const retrievedAt = now.toISOString();
      citations.push({
        url: urlCheck.url,
        domain: urlCheck.host,
        title: extracted.title,
        publishedDate: extracted.publishedDate,
        missingPublicationDate: freshness.missingPublicationDate,
        staleSource: freshness.staleSource,
        retrievedAt,
        excerpt,
        contentHash,
      });

      topicGroups.push({
        topic: extracted.title,
        sourceStatements: extracted.passages.slice(0, 2),
        aiSummary: `Grounded summary from ${urlCheck.host}: ${excerpt}`,
        citationUrls: [urlCheck.url],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      const isTimeout = /timeout|timed out|abort/i.test(msg);
      warnings.push({
        code: isTimeout ? "REQUEST_TIMEOUT" : "SOURCE_UNAVAILABLE",
        message: isTimeout
          ? `Request timed out while reaching ${urlCheck.host}.`
          : `Unable to reach approved source (${msg}).`,
        url: urlCheck.url,
      });
    }
  }

  const status: WebResearchReport["status"] =
    citations.length > 0
      ? "COMPLETED"
      : warnings.some((w) => w.code === "UNAPPROVED_SOURCE_REJECTED")
        ? "REJECTED"
        : "NO_RESULTS";

  return {
    ok: true,
    report: {
      id: crypto.randomUUID(),
      query: trimmed,
      status,
      topicGroups,
      citations,
      warnings,
      disclaimer:
        "Informational research summary grounded strictly in retrieved approved public health websites. Cannot diagnose conditions, recommend changes to prescriptions, or modify patient records.",
      retrievedAt: now.toISOString(),
    },
  };
}
