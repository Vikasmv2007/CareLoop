import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Globe2,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import { canAccess } from "@/lib/careloop/data";
import {
  getWebResearchHistoryBackend,
  runWebResearchBackend,
  type BackendWebResearchResponse,
} from "@/lib/careloop/api";
import {
  APPROVED_HEALTH_SOURCES,
  validateResearchUrl,
  type WebResearchReport,
} from "@/lib/careloop/web-research";
import { runDirectPubMedResearch } from "@/lib/careloop/web-research-browser";
import { Field, Note, PageHeading, Section, Status } from "./shared";

function mapBackendResearch(res: BackendWebResearchResponse): WebResearchReport {
  return {
    id: res.id,
    query: res.query,
    status: res.status,
    topicGroups: res.topicGroups,
    citations: res.citations,
    warnings: res.warnings.map((w) => ({
      code: w.code as WebResearchReport["warnings"][number]["code"],
      message: w.message,
      url: w.url,
    })),
    disclaimer: res.disclaimer,
    retrievedAt: res.retrievedAt,
  };
}

export function WebResearchView() {
  const { state, dispatch, language, sessionMode, t } = useCare();
  const [query, setQuery] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [report, setReport] = useState<WebResearchReport | null>(null);
  const [history, setHistory] = useState<WebResearchReport[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  if (!canAccess(state.role, "research")) {
    return (
      <section className="care-panel" role="alert">
        <PageHeading title={t("accessDenied")} subtitle={t("researchUnauthorized")} />
      </section>
    );
  }

  async function executeResearch(e?: FormEvent) {
    e?.preventDefault();
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setErrorMsg(t("researchEmptyQueryError"));
      return;
    }

    const targetUrls: string[] = [];
    if (customUrl.trim()) {
      const urlCheck = validateResearchUrl(customUrl.trim());
      if (!urlCheck.allowed) {
        setErrorMsg(urlCheck.reason);
        toast.error(urlCheck.reason);
        return;
      }
      targetUrls.push(urlCheck.url);
    }

    setErrorMsg("");
    setLoading(true);

    try {
      if (sessionMode === "backend") {
        const res = await runWebResearchBackend(trimmedQuery, targetUrls, language);
        const mapped = mapBackendResearch(res);
        setReport(mapped);
        setHistory((prev) => [mapped, ...prev].slice(0, 10));
        dispatch({
          type: "log",
          message: `Executed trusted web research query (${mapped.status}, ${mapped.citations.length} source(s))`,
        });
      } else {
        const response = await fetch("/careloop-research", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: trimmedQuery,
            targetUrls,
            role: state.role,
          }),
        });
        const rawText = await response.text();
        let data: { ok: true; report: WebResearchReport } | { ok: false; error?: string } | null =
          null;
        try {
          data = JSON.parse(rawText) as
            { ok: true; report: WebResearchReport } | { ok: false; error?: string };
        } catch {
          data = null;
        }
        // Static SPA / preview hosting does not serve POST /careloop-research (returns 404/405 HTML or JSON).
        if (response.status === 404 || response.status === 405 || (!data && !response.ok)) {
          const directReport = await runDirectPubMedResearch(trimmedQuery, targetUrls);
          setReport(directReport);
          setHistory((prev) => [directReport, ...prev].slice(0, 10));
          dispatch({
            type: "log",
            message: `Executed direct PubMed research query (${directReport.status}, ${directReport.citations.length} source(s))`,
          });
          if (directReport.status === "NO_RESULTS" && directReport.warnings.length > 0) {
            toast.warning(directReport.warnings[0]!.message);
          }
          return;
        }
        if (!data || !response.ok || !data.ok) {
          const msg =
            data && !data.ok && data.error
              ? data.error
              : `${t("researchFailedError")} (HTTP ${response.status})`;
          setReport(null);
          setErrorMsg(msg);
          toast.error(msg);
          return;
        }
        setReport(data.report);
        setHistory((prev) => [data.report, ...prev].slice(0, 10));
        dispatch({
          type: "log",
          message: `Executed trusted web research query (${data.report.status}, ${data.report.citations.length} source(s))`,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("researchFailedError");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  async function loadHistory() {
    if (sessionMode !== "backend") {
      setHistoryLoaded(true);
      return;
    }
    try {
      const items = await getWebResearchHistoryBackend();
      setHistory(items.map(mapBackendResearch));
      setHistoryLoaded(true);
    } catch {
      setHistoryLoaded(true);
    }
  }

  return (
    <>
      <PageHeading
        title={t("research")}
        subtitle={t("researchSub")}
        action={
          <Status tone="blue">
            <ShieldCheck size={13} className="inline mr-1" aria-hidden="true" />
            {t("researchAllowlistBadge")}
          </Status>
        }
      />

      <div className="view-stack">
        <Note>{t("researchSafetyBanner")}</Note>

        <Section
          title={t("researchQuerySectionTitle")}
          action={
            sessionMode === "backend" && !historyLoaded ? (
              <Button size="sm" variant="outline" onClick={() => void loadHistory()}>
                {t("researchLoadHistory")}
              </Button>
            ) : undefined
          }
        >
          <form onSubmit={(e) => void executeResearch(e)} className="space-y-4">
            <div className="form-grid">
              <Field label={t("researchQueryLabel")}>
                <input
                  type="text"
                  aria-label={t("researchQueryLabel")}
                  placeholder={t("researchQueryPlaceholder")}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (errorMsg) setErrorMsg("");
                  }}
                />
              </Field>
              <Field label={t("researchOptionalUrlLabel")}>
                <input
                  type="url"
                  aria-label={t("researchOptionalUrlLabel")}
                  placeholder="https://www.who.int/health-topics"
                  value={customUrl}
                  onChange={(e) => {
                    setCustomUrl(e.target.value);
                    if (errorMsg) setErrorMsg("");
                  }}
                />
              </Field>
            </div>

            {errorMsg && (
              <div role="alert" className="error-summary">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{errorMsg}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void executeResearch()}
                    disabled={loading}
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    {t("researchRetry")}
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {(state.role === "ayurveda"
                ? [
                    "Ashwagandha safety",
                    "Triphala digestion",
                    "Turmeric drug interactions",
                    "Ayurveda diabetes evidence",
                  ]
                : [
                    "Metformin guidance",
                    "Diabetes prevention",
                    "Blood pressure monitoring",
                    "ICMR guidelines",
                  ]
              ).map((topic) => (
                <Button
                  key={topic}
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2.5 text-xs border border-border bg-secondary/40"
                  onClick={() => {
                    setQuery(topic);
                    if (errorMsg) setErrorMsg("");
                  }}
                >
                  {topic}
                </Button>
              ))}
            </div>

            <div className="row-actions">
              <Button type="submit" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                    {t("researchInProgress")}
                  </>
                ) : (
                  <>
                    <Search size={15} aria-hidden="true" />
                    {t("researchStartButton")}
                  </>
                )}
              </Button>
            </div>
          </form>
        </Section>

        {report && (
          <Section
            title={t("researchFindingsTitle")}
            action={
              <Status
                tone={
                  report.status === "COMPLETED"
                    ? "green"
                    : report.status === "NO_RESULTS"
                      ? "amber"
                      : "red"
                }
              >
                {report.status}
              </Status>
            }
          >
            {report.warnings.length > 0 && (
              <div className="mb-4 space-y-2">
                {report.warnings.map((w, idx) => (
                  <div
                    key={idx}
                    role="status"
                    className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground"
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>{w.code}</span>
                    </div>
                    <p className="mt-1">{w.message}</p>
                    {w.url && <p className="mt-0.5 text-muted-foreground break-all">{w.url}</p>}
                  </div>
                ))}
              </div>
            )}

            {report.topicGroups.length === 0 ? (
              <Note warning>{t("researchNoResultsMessage")}</Note>
            ) : (
              <div className="space-y-4">
                {report.topicGroups.map((group, idx) => {
                  const primaryUrl = group.citationUrls[0];
                  const matchedCitation = report.citations.find((c) => c.url === primaryUrl);
                  return (
                    <article
                      key={idx}
                      className="rounded-lg border border-border bg-secondary/20 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <h3 className="text-sm font-semibold leading-snug">{group.topic}</h3>
                          <p className="text-xs text-muted-foreground">
                            {group.sourceName ||
                              matchedCitation?.sourceName ||
                              matchedCitation?.domain ||
                              "Approved source"}
                            {" · "}
                            {group.publishedDate || matchedCitation?.publishedDate
                              ? `${t("researchPublishedLabel")}: ${group.publishedDate || matchedCitation?.publishedDate}`
                              : t("researchMissingDateLabel")}
                          </p>
                        </div>
                        {(group.evidenceType || matchedCitation?.evidenceType) && (
                          <Status tone="blue">
                            {group.evidenceType || matchedCitation?.evidenceType}
                          </Status>
                        )}
                      </div>
                      <div>
                        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {t("researchSourceStatementsHeading")}
                        </span>
                        <ul className="mt-1 list-disc pl-5 text-sm space-y-1">
                          {group.sourceStatements.map((stmt, sIdx) => (
                            <li key={sIdx}>{stmt}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-md border border-border bg-card p-3">
                        <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                          {t("researchAiSummaryHeading")}
                        </span>
                        <p className="mt-1 text-sm">{group.aiSummary}</p>
                      </div>
                      {primaryUrl && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <a
                            href={primaryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary underline underline-offset-4"
                          >
                            <span>Open original article</span>
                            <ExternalLink size={12} aria-hidden="true" />
                          </a>
                          <span className="text-[11px] text-muted-foreground">
                            Evidence limitation: verify applicability to individual patient history.
                          </span>
                        </div>
                      )}
                    </article>
                  );
                })}

                <div>
                  <h3 className="mb-2 text-sm font-semibold">{t("researchCitationsTitle")}</h3>
                  <div className="space-y-2">
                    {report.citations.map((c, idx) => (
                      <div key={idx} className="list-row">
                        <div className="space-y-1">
                          <a
                            href={c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-medium text-primary underline underline-offset-4"
                          >
                            <span>{c.title}</span>
                            <ExternalLink size={13} aria-hidden="true" />
                          </a>
                          <p className="text-xs text-muted-foreground">
                            {c.sourceName || c.domain}
                            {c.evidenceType ? ` · ${c.evidenceType}` : ""}
                            {" · "}
                            {c.missingPublicationDate
                              ? t("researchMissingDateLabel")
                              : `${t("researchPublishedLabel")}: ${c.publishedDate}`}{" "}
                            · {t("researchRetrievedLabel")}: {c.retrievedAt}
                          </p>
                        </div>
                        <Status
                          tone={c.staleSource || c.missingPublicationDate ? "amber" : "green"}
                        >
                          {c.staleSource
                            ? t("researchStaleBadge")
                            : c.missingPublicationDate
                              ? t("researchUndatedBadge")
                              : t("researchVerifiedBadge")}
                        </Status>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <p className="small-copy mt-4">{report.disclaimer}</p>
          </Section>
        )}

        <Section title={t("researchApprovedSourcesTitle")}>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("researchOrgCol")}</th>
                  <th>{t("researchDomainCol")}</th>
                  <th>{t("researchCategoryCol")}</th>
                  <th>{t("researchScopeCol")}</th>
                </tr>
              </thead>
              <tbody>
                {APPROVED_HEALTH_SOURCES.map((src) => (
                  <tr key={src.id}>
                    <td>
                      <strong>{src.organization}</strong>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1 text-xs">
                        <Globe2 size={12} aria-hidden="true" />
                        {src.domain}
                      </span>
                    </td>
                    <td>{src.category}</td>
                    <td className="text-left!">{src.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Note>
            <ShieldAlert size={14} className="inline mr-1" aria-hidden="true" />
            {t("researchAllowlistFooter")}
          </Note>
        </Section>

        {history.length > 0 && (
          <Section title={t("researchHistoryTitle")}>
            <div className="space-y-2">
              {history.map((item) => (
                <div key={item.id} className="list-row">
                  <div>
                    <strong>{item.query}</strong>
                    <p className="text-xs text-muted-foreground">
                      {item.citations.length} source(s) · {item.retrievedAt}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setReport(item)}>
                    {t("viewDetails")}
                  </Button>
                </div>
              ))}
            </div>
          </Section>
        )}
      </div>
    </>
  );
}
