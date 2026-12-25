import {
  evaluateFreshness,
  type ResearchCitation,
  type ResearchWarning,
  type TopicResearchFinding,
  type WebResearchReport,
} from "./web-research";

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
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
  const ymd = /^(\d{4})\s+([A-Za-z]{3})\s+(\d{1,2})/.exec(trimmed);
  if (ymd) {
    const mm = monthMap[ymd[2]!.toLowerCase()] ?? "01";
    const dd = ymd[3]!.padStart(2, "0");
    return `${ymd[1]}-${mm}-${dd}`;
  }
  const ym = /^(\d{4})\s+([A-Za-z]{3})/.exec(trimmed);
  if (ym) {
    const mm = monthMap[ym[2]!.toLowerCase()] ?? "01";
    return `${ym[1]}-${mm}-01`;
  }
  const y = /^(\d{4})/.exec(trimmed);
  return y ? `${y[1]}-01-01` : null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchBrowserWithRetry(url: string, accept: string): Promise<Response> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(url, {
        method: "GET",
        signal: controller.signal,
        headers: { Accept: accept },
      });
      if ((res.status === 429 || res.status === 503) && attempt < 2) {
        clearTimeout(timer);
        await sleep(600);
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return res;
    } catch (err) {
      if (attempt < 2 && err instanceof Error && /429|503/.test(err.message)) {
        await sleep(600);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("Request failed");
}

function extractAbstracts(xml: string): Map<string, string> {
  const map = new Map<string, string>();
  const articleRegex = /<PubmedArticle>([\s\S]*?)<\/PubmedArticle>/gi;
  let match: RegExpExecArray | null = articleRegex.exec(xml);
  while (match) {
    const block = match[1] ?? "";
    const pmid = /<PMID[^>]*>(\d+)<\/PMID>/i.exec(block)?.[1];
    if (pmid) {
      const parts: string[] = [];
      const absRegex = /<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/gi;
      let absMatch: RegExpExecArray | null = absRegex.exec(block);
      while (absMatch) {
        const cleaned = decodeXmlEntities(absMatch[1] ?? "");
        if (cleaned) parts.push(cleaned);
        absMatch = absRegex.exec(block);
      }
      if (parts.length > 0) map.set(pmid, parts.join(" "));
    }
    match = articleRegex.exec(xml);
  }
  return map;
}

interface EsearchPayload {
  esearchresult?: { idlist?: string[] };
}

interface SummaryDoc {
  title?: string;
  fulljournalname?: string;
  source?: string;
  pubdate?: string;
  epubdate?: string;
  pubtype?: string[];
  authors?: { name?: string }[];
}

interface EsummaryPayload {
  result?: Record<string, SummaryDoc | string[]>;
}

/**
 * Direct CORS-enabled NCBI PubMed E-utilities lookup used automatically
 * when the `/careloop-research` server route is unavailable (e.g., static SPA hosting).
 */
export async function runDirectPubMedResearch(
  query: string,
  targetUrls: string[] = [],
  now: Date = new Date(),
): Promise<WebResearchReport> {
  const retrievedAt = now.toISOString();
  const warnings: ResearchWarning[] = [];
  const citations: ResearchCitation[] = [];
  const topicGroups: TopicResearchFinding[] = [];

  if (targetUrls.length > 0) {
    for (const url of targetUrls) {
      warnings.push({
        code: "SOURCE_UNAVAILABLE",
        message:
          "Direct URL inspection requires the CareLoop server proxy (unavailable on static preview hosting). Returning live PubMed results for your query instead.",
        url,
      });
    }
  }

  try {
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=5&sort=relevance&retmode=json`;
    const searchRes = await fetchBrowserWithRetry(searchUrl, "application/json");
    const searchData = (await searchRes.json()) as EsearchPayload;
    const ids = (searchData.esearchresult?.idlist ?? []).filter((id) => /^\d+$/.test(id));

    if (ids.length > 0) {
      const idCsv = ids.join(",");
      await sleep(380);
      const summaryRes = await fetchBrowserWithRetry(
        `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${idCsv}&retmode=json`,
        "application/json",
      );
      const summaryData = (await summaryRes.json()) as EsummaryPayload;

      await sleep(380);
      const abstractXml = await fetchBrowserWithRetry(
        `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${idCsv}&retmode=xml`,
        "application/xml,text/xml,text/plain;q=0.8",
      )
        .then((r) => r.text())
        .catch(() => "");
      const abstracts = abstractXml ? extractAbstracts(abstractXml) : new Map<string, string>();

      for (const pmid of ids) {
        const doc = summaryData.result?.[pmid];
        if (!doc || Array.isArray(doc)) continue;
        const title =
          decodeXmlEntities(doc.title ?? "").replace(/\.$/, "") || `PubMed Article ${pmid}`;
        const journal = doc.fulljournalname || doc.source || "PubMed Indexed Journal";
        const pubDate = normalizePubDate(doc.epubdate || doc.pubdate);
        const freshness = evaluateFreshness(pubDate, now);
        const url = `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
        const abstract = abstracts.get(pmid) ?? "";
        const authors = (doc.authors ?? [])
          .map((a) => a.name)
          .filter((n): n is string => Boolean(n))
          .slice(0, 3)
          .join(", ");
        const evidenceType =
          (doc.pubtype ?? []).find((pt) =>
            /systematic review|meta-analysis|randomized controlled trial|clinical trial|guideline|review/i.test(
              pt,
            ),
          ) ??
          doc.pubtype?.[0] ??
          "Peer-reviewed article";
        const excerpt = abstract
          ? abstract.length > 360
            ? `${abstract.slice(0, 357).trim()}...`
            : abstract
          : `Published in ${journal}${authors ? ` by ${authors}` : ""}. Open the original PubMed record to review the full abstract and methodology.`;

        citations.push({
          url,
          domain: "pubmed.ncbi.nlm.nih.gov",
          title,
          publishedDate: pubDate,
          missingPublicationDate: freshness.missingPublicationDate,
          staleSource: freshness.staleSource,
          retrievedAt,
          excerpt,
          contentHash: `pmid-${pmid}`,
          sourceName: `PubMed · ${journal}`,
          evidenceType,
          authors: authors || undefined,
        });

        topicGroups.push({
          topic: title,
          sourceStatements: [excerpt],
          aiSummary: abstract
            ? `Extractive summary from PubMed (${journal}${pubDate ? `, ${pubDate}` : ""}): ${excerpt} Evidence type: ${evidenceType}. Limitations: Review full study design, sample size, and applicability with a clinician.`
            : `PubMed citation retrieved (${journal}${pubDate ? `, ${pubDate}` : ""}). No abstract text was returned by the source; consult the linked PubMed article directly.`,
          citationUrls: [url],
          sourceName: `PubMed · ${journal}`,
          publishedDate: pubDate,
          evidenceType,
        });
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    warnings.push({
      code: /abort|timeout/i.test(msg) ? "REQUEST_TIMEOUT" : "SOURCE_UNAVAILABLE",
      message: /429/.test(msg)
        ? "PubMed temporarily rate-limited this request (HTTP 429). Please retry in a few seconds."
        : `Direct PubMed lookup failed (${msg}).`,
      url: "https://pubmed.ncbi.nlm.nih.gov/",
    });
  }

  const status = citations.length > 0 ? "COMPLETED" : "NO_RESULTS";
  const disclaimer =
    status === "COMPLETED"
      ? "Live peer-reviewed evidence retrieved directly from NCBI PubMed (pubmed.ncbi.nlm.nih.gov). For clinician review only; does not diagnose or replace medical judgment."
      : "No matching PubMed records were retrieved. Try broadening your search terms or retry in a few seconds.";

  return {
    id: `res-pubmed-${crypto.randomUUID().slice(0, 8)}`,
    query,
    status,
    topicGroups,
    citations,
    warnings,
    disclaimer,
    retrievedAt,
  };
}
