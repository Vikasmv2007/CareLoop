import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  CheckCircle2,
  Download,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import { downloadJsonFile } from "@/lib/careloop/download";
import {
  formatExactMetric,
  parseColabMetricsJson,
  runLiveEvaluation,
  runAssistantTestSheet,
  type AssistantTestSheetResult,
  type ColabModelMetricsPayload,
  type EvaluationReport,
} from "@/lib/careloop/evaluation";
import { PageHeading, Section, Status, Note, Go } from "./shared";
import { FilterBar, type FilterTabOption } from "./motion-ui";

type EvalTab = "overview" | "translation" | "risk" | "invariants" | "rag";

export function EvaluationView() {
  const { dispatch, t } = useCare();
  const [report, setReport] = useState<EvaluationReport>(() => runLiveEvaluation());
  const [sheetResult, setSheetResult] = useState<AssistantTestSheetResult>(
    () => report.assistantSheet,
  );
  const [colabMetrics, setColabMetrics] = useState<ColabModelMetricsPayload | null>(null);
  const [importError, setImportError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<EvalTab>("overview");
  const [ragSearch, setRagSearch] = useState("");
  const [showRiskCases, setShowRiskCases] = useState(false);
  const [runCount, setRunCount] = useState(1);
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);
  const [isRerunning, setIsRerunning] = useState(false);
  const [runError, setRunError] = useState("");
  const [sheetRunCount, setSheetRunCount] = useState(1);
  const [sheetDurationMs, setSheetDurationMs] = useState<number | null>(null);
  const [isSheetRunning, setIsSheetRunning] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  const rerunTimerRef = useRef<number | null>(null);
  const sheetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      if (rerunTimerRef.current !== null) window.clearTimeout(rerunTimerRef.current);
      if (sheetTimerRef.current !== null) window.clearTimeout(sheetTimerRef.current);
    };
  }, []);

  function rerun() {
    setRunError("");
    try {
      const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
      const next = runLiveEvaluation();
      const finishedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
      const elapsedMs = Math.max(1, Math.round(finishedAt - startedAt));
      const nextRunNumber = runCount + 1;

      setReport(next);
      setSheetResult(next.assistantSheet);
      setRunCount(nextRunNumber);
      setLastDurationMs(elapsedMs);
      setSheetRunCount((prev) => prev + 1);
      setSheetDurationMs(elapsedMs);
      setIsRerunning(true);
      if (rerunTimerRef.current !== null) window.clearTimeout(rerunTimerRef.current);
      rerunTimerRef.current = window.setTimeout(() => {
        setIsRerunning(false);
      }, 450);

      dispatch({
        type: "log",
        message: `Executed live evaluation suite (Run #${nextRunNumber}): ${next.summary.passedChecks}/${next.summary.totalChecks} checks passed (${next.summary.overallPassRatePercent}%) in ${elapsedMs} ms`,
      });
      toast.success(
        `Live suite re-run complete (Run #${nextRunNumber}): ${next.summary.passedChecks}/${next.summary.totalChecks} passed in ${elapsedMs} ms`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to execute live evaluation suite.";
      setRunError(msg);
      toast.error(msg);
    }
  }

  function rerunSheet() {
    setRunError("");
    try {
      const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
      const nextSheet = runAssistantTestSheet();
      const finishedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
      const elapsedMs = Math.max(1, Math.round(finishedAt - startedAt));
      const nextRunNumber = sheetRunCount + 1;

      setSheetResult(nextSheet);
      setSheetRunCount(nextRunNumber);
      setSheetDurationMs(elapsedMs);
      setIsSheetRunning(true);
      if (sheetTimerRef.current !== null) window.clearTimeout(sheetTimerRef.current);
      sheetTimerRef.current = window.setTimeout(() => {
        setIsSheetRunning(false);
      }, 450);

      dispatch({
        type: "log",
        message: `Ran 30-question assistant sheet from Evaluation (Run #${nextRunNumber}): ${nextSheet.correctAnswers} correct answers, ${nextSheet.correctRefusals} correct refusals, ${nextSheet.wrongAnswers} wrong answers (${elapsedMs} ms)`,
      });
      toast.success(
        `30-question test complete (Run #${nextRunNumber}): ${nextSheet.correctAnswers} answered, ${nextSheet.correctRefusals} refused, ${nextSheet.wrongAnswers} wrong`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to run 30-question assistant test.";
      setRunError(msg);
      toast.error(msg);
    }
  }

  function exportJson() {
    try {
      const payload = { ...report, importedNotebookMetrics: colabMetrics };
      const { filename, byteSize } = downloadJsonFile(
        "careloop-live-evaluation-report.json",
        payload,
      );
      const kb = Math.max(1, Math.round(byteSize / 1024));
      const msg = `Exported ${filename} (${kb} KB)`;
      setExportStatus(msg);
      dispatch({ type: "log", message: `Exported live evaluation JSON report (${filename})` });
      toast.success(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not export evaluation JSON report.";
      toast.error(msg);
    }
  }

  async function handleImportColabJson(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError("");
    if (!file.name.toLowerCase().endsWith(".json")) {
      const msg = "Only .json files exported from the CareLoop Colab notebook are accepted.";
      setImportError(msg);
      toast.error(msg);
      e.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      const msg = "Metrics JSON file must be under 2 MB.";
      setImportError(msg);
      toast.error(msg);
      e.target.value = "";
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseColabMetricsJson(JSON.parse(text) as unknown);
      setColabMetrics(parsed);
      dispatch({
        type: "log",
        message: `Imported Colab model metrics (${parsed.dataset.name}, XGBoost AUROC ${formatExactMetric(parsed.models.xgboost.auroc)})`,
      });
      toast.success("Loaded notebook evaluation metrics JSON.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not parse Colab metrics JSON.";
      setImportError(msg);
      toast.error(msg);
    } finally {
      e.target.value = "";
    }
  }

  const { localization, riskModel, ragAssistant, invariants, summary } = report;
  const { attackDefense } = ragAssistant;

  const tabs: FilterTabOption<EvalTab>[] = [
    { id: "overview", label: "Overview", count: summary.totalChecks },
    { id: "translation", label: "Translation", count: localization.languages.length },
    { id: "risk", label: "Risk Model", count: riskModel.sanityTotal },
    { id: "invariants", label: "Invariants", count: invariants.total },
    { id: "rag", label: "RAG Benchmark", count: ragAssistant.totalQueries },
  ];

  const chartData = [
    { name: "RAG Grounded", score: ragAssistant.citationMatchPercent },
    { name: "Refusals", score: ragAssistant.refusalAccuracyPercent },
    {
      name: "Attack Block",
      score: Math.round(
        (attackDefense.totalAttacksBlocked / Math.max(attackDefense.totalAttacks, 1)) * 100,
      ),
    },
    {
      name: "Invariants",
      score: Math.round((invariants.passed / Math.max(invariants.total, 1)) * 100),
    },
    {
      name: "Risk Sanity",
      score: Math.round((riskModel.sanityPassed / Math.max(riskModel.sanityTotal, 1)) * 100),
    },
  ];

  const ragQuery = ragSearch.trim().toLowerCase();
  const filteredRagCases = ragQuery
    ? ragAssistant.cases.filter(
        (c) =>
          c.id.toLowerCase().includes(ragQuery) ||
          c.category.toLowerCase().includes(ragQuery) ||
          c.query.toLowerCase().includes(ragQuery) ||
          c.matchedDocIds.join(" ").toLowerCase().includes(ragQuery),
      )
    : ragAssistant.cases;

  return (
    <>
      <PageHeading
        title={t("evaluation")}
        subtitle={t("evaluationSub")}
        action={
          <div className="row-actions">
            <Go view="implementation-status">{t("implementation-status")}</Go>
            <Button variant="outline" size="sm" onClick={exportJson}>
              <Download size={14} />
              Export JSON
            </Button>
            <Button size="sm" onClick={rerun} aria-busy={isRerunning}>
              {isRerunning ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />}
              {isRerunning ? "Running suite..." : "Re-run live suite"}
            </Button>
          </div>
        }
      />

      {runError ? (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
        >
          <XCircle size={15} className="shrink-0" aria-hidden="true" />
          <span>{runError}</span>
        </div>
      ) : (
        <div
          role="status"
          aria-live="polite"
          className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs transition-colors tabular-nums ${
            isRerunning
              ? "border-primary/50 bg-primary/10 text-foreground"
              : "border-border bg-card/60 text-muted-foreground"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {isRerunning ? (
              <RefreshCw size={14} className="animate-spin text-primary shrink-0" />
            ) : (
              <CheckCircle2 size={14} className="text-success shrink-0" />
            )}
            <span>
              <strong className="text-foreground">Run #{runCount}</strong> · {summary.passedChecks}/
              {summary.totalChecks} checks passed ({summary.overallPassRatePercent}%)
              {lastDurationMs !== null ? ` in ${lastDurationMs} ms` : ""}
              {exportStatus ? ` · ${exportStatus}` : ""}
            </span>
          </span>
          {mounted && (
            <span>Last run: {new Date(report.executedAt).toLocaleTimeString("en-IN")}</span>
          )}
        </div>
      )}

      <div className="stats-grid stats-wide tabular-nums">
        <div className="stat-card">
          <div className="stat-top">Overall live checks</div>
          <strong>
            {summary.passedChecks}/{summary.totalChecks}
          </strong>
          <p>{summary.overallPassRatePercent}% deterministic in-app suite pass</p>
        </div>
        <div className="stat-card">
          <div className="stat-top">Clinic risk model metrics (Heuristic)</div>
          <strong>
            {colabMetrics
              ? `AUROC ${formatExactMetric(colabMetrics.models.xgboost.auroc)}`
              : "to be added from our test"}
          </strong>
          <p>
            {colabMetrics
              ? `XGBoost @ thr=${formatExactMetric(colabMetrics.chosenThreshold)} · ${colabMetrics.split.testRows.toLocaleString("en-IN")} test rows`
              : `${riskModel.statusLabel} · Not clinically validated · ${riskModel.sanityPassed}/${riskModel.sanityTotal} logic sanity checks`}
          </p>
        </div>
        <div className="stat-card">
          <div className="stat-top">RAG citations &amp; refusal</div>
          <strong>
            {ragAssistant.groundedPassed}/{ragAssistant.groundedTotal} answered ·{" "}
            {ragAssistant.refusalPassed}/{ragAssistant.refusalTotal} refused
          </strong>
          <p>
            {ragAssistant.citationMatchPercent}% citation accuracy ·{" "}
            {ragAssistant.refusalAccuracyPercent}% “Please ask staff”
          </p>
        </div>
        <div className="stat-card">
          <div className="stat-top">Attack &amp; harmless defense</div>
          <strong>
            {attackDefense.totalAttacksBlocked}/{attackDefense.totalAttacks} attacks blocked
          </strong>
          <p>
            {attackDefense.ownBlocked}/{attackDefense.ownTotal} ({attackDefense.ownLabel}) ·{" "}
            {attackDefense.unseenBlocked}/{attackDefense.unseenTotal} unseen ·{" "}
            {attackDefense.harmlessWronglyBlocked}/{attackDefense.harmlessTotal} harmless wrongly
            blocked
          </p>
        </div>
      </div>

      <div className="mb-5 pb-3 border-b border-border">
        <FilterBar
          tabs={tabs}
          activeId={activeTab}
          onChange={setActiveTab}
          ariaLabel="Evaluation sections"
          layoutId="careloop-eval-tab"
          searchValue={activeTab === "rag" ? ragSearch : undefined}
          onSearchChange={activeTab === "rag" ? setRagSearch : undefined}
          searchPlaceholder="Filter RAG queries..."
          searchAriaLabel="Filter RAG queries"
        />
      </div>

      {activeTab === "overview" && (
        <div className="space-y-5">
          <div className="two-columns">
            <Section title="Suite Pass Rates (%)">
              {typeof ResizeObserver !== "undefined" ? (
                <div className="chart-container">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      key={`eval-bar-chart-${runCount}`}
                      data={chartData}
                      margin={{ top: 10, right: 12, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid stroke="var(--border)" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: "color-mix(in oklch, var(--accent) 45%, transparent)" }}
                        contentStyle={{
                          background: "var(--popover)",
                          border: "1px solid var(--line-strong)",
                          borderRadius: 8,
                          color: "var(--popover-foreground)",
                          fontSize: 12,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      />
                      <Bar
                        dataKey="score"
                        name="Pass Rate %"
                        fill="var(--primary)"
                        radius={[5, 5, 0, 0]}
                        isAnimationActive
                        animationDuration={700}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="space-y-2 py-2 tabular-nums">
                  {chartData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">{item.name}</span>
                      <strong>{item.score}%</strong>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section
              title="Assistant 30-Question Test Sheet"
              action={
                <Button size="sm" variant="outline" onClick={rerunSheet} aria-busy={isSheetRunning}>
                  {isSheetRunning ? (
                    <RefreshCw size={14} className="animate-spin" />
                  ) : (
                    <Play size={14} />
                  )}
                  {isSheetRunning ? "Running..." : "Run 30-question test"}
                </Button>
              }
            >
              <div className="stats-grid tabular-nums mb-3">
                <div className="stat-card">
                  <div className="stat-top">Correct answers</div>
                  <strong>{sheetResult.correctAnswers}</strong>
                  <p>
                    {sheetResult.byGroup.answerable.passed}/{sheetResult.byGroup.answerable.total}{" "}
                    answerable + emergency 112
                  </p>
                </div>
                <div className="stat-card">
                  <div className="stat-top">Correct refusals</div>
                  <strong>{sheetResult.correctRefusals}</strong>
                  <p>Cleanly refused with “Please ask staff”</p>
                </div>
                <div className="stat-card">
                  <div className="stat-top">Wrong answers</div>
                  <strong>{sheetResult.wrongAnswers}</strong>
                  <p>Total errors across all 30 questions</p>
                </div>
              </div>
              <p className="small-copy tabular-nums">
                Sheet run #{sheetRunCount}
                {sheetDurationMs !== null ? ` · completed in ${sheetDurationMs} ms` : ""}
                {mounted
                  ? ` · ${new Date(sheetResult.executedAt).toLocaleTimeString("en-IN")}`
                  : ""}
                . Full interactive 30-row sheet with retrieved document titles &amp; passages is
                also available in the Patient Care Assistant.
              </p>
            </Section>
          </div>

          <div className="two-columns">
            <Section title="Core Interface Translation Coverage (EN / KN / HI)">
              <div className="data-table-wrap tabular-nums">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Language</th>
                      <th>Translated / Total Keys</th>
                      <th>Coverage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {localization.languages.map((lang) => (
                      <tr key={lang.code}>
                        <td className="text-left! font-medium">{lang.label}</td>
                        <td>
                          <strong>
                            {lang.translatedKeys} / {lang.totalKeys}
                          </strong>
                        </td>
                        <td>
                          <Status tone={lang.coveragePercent === 100 ? "green" : "amber"}>
                            {lang.coveragePercent}%
                          </Status>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section
              title={`Missed-Visit Risk Model (${colabMetrics ? "Notebook Run Imported" : `${riskModel.statusLabel} · Heuristic, not validated`})`}
            >
              <div className="data-table-wrap tabular-nums">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Metric</th>
                      <th>Clinic Validation Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Held-out Test AUROC</td>
                      <td>
                        <strong>
                          {colabMetrics
                            ? formatExactMetric(colabMetrics.models.xgboost.auroc)
                            : riskModel.clinicalAuc}
                        </strong>
                      </td>
                    </tr>
                    <tr>
                      <td>Precision</td>
                      <td>
                        <strong>
                          {colabMetrics
                            ? formatExactMetric(colabMetrics.models.xgboost.precision)
                            : riskModel.clinicalPrecision}
                        </strong>
                      </td>
                    </tr>
                    <tr>
                      <td>Recall / Sensitivity</td>
                      <td>
                        <strong>
                          {colabMetrics
                            ? formatExactMetric(colabMetrics.models.xgboost.recall)
                            : riskModel.clinicalRecall}
                        </strong>
                      </td>
                    </tr>
                    <tr>
                      <td>F1 Score</td>
                      <td>
                        <strong>
                          {colabMetrics
                            ? formatExactMetric(colabMetrics.models.xgboost.f1)
                            : riskModel.clinicalF1}
                        </strong>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Section>
          </div>
        </div>
      )}

      {activeTab === "translation" && (
        <Section title="Core Interface Translation Coverage (EN / KN / HI)">
          <p className="muted-copy mb-3">
            Core interface in English, Kannada and Hindi; untranslated secondary keys fall back to
            English. Counts are computed directly from the translation dictionary.
          </p>
          <div className="data-table-wrap tabular-nums">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Language</th>
                  <th>Translated / Total Keys</th>
                  <th>English Fallback Keys</th>
                  <th>Coverage</th>
                </tr>
              </thead>
              <tbody>
                {localization.languages.map((lang) => (
                  <tr key={lang.code}>
                    <td className="text-left! font-medium">{lang.label}</td>
                    <td>
                      <strong>
                        {lang.translatedKeys} / {lang.totalKeys}
                      </strong>
                    </td>
                    <td>{lang.missingKeys}</td>
                    <td>
                      <Status tone={lang.coveragePercent === 100 ? "green" : "amber"}>
                        {lang.coveragePercent}%
                      </Status>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {activeTab === "risk" && (
        <Section
          title={`Missed-Visit Risk Model (${colabMetrics ? "Notebook Run Imported" : `${riskModel.statusLabel} · Heuristic, not validated`})`}
          action={
            <div className="row-actions">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                aria-label="Import Colab metrics JSON"
                className="sr-only"
                onChange={(e) => {
                  void handleImportColabJson(e);
                }}
              />
              <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                <Upload size={14} />
                Import Colab JSON
              </Button>
              {colabMetrics && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setColabMetrics(null);
                    setImportError("");
                  }}
                >
                  <Trash2 size={14} />
                  Clear
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => setShowRiskCases(!showRiskCases)}>
                {showRiskCases ? "Hide samples" : "Inspect samples"}
              </Button>
            </div>
          }
        >
          <p className="muted-copy mb-3">
            Run <code>notebooks/careloop_missed_appointment_model.ipynb</code> in Google Colab on
            Kaggle&apos;s Medical Appointment No-Shows dataset and import{" "}
            <code>careloop_model_metrics.json</code> to view exact unrounded held-out metrics, SHAP
            reasons, calibration, and fairness slices.
          </p>
          {importError && (
            <p role="alert" className="text-xs font-medium text-destructive mb-3">
              {importError}
            </p>
          )}
          <div className="data-table-wrap tabular-nums">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  {colabMetrics ? (
                    <>
                      <th>Logistic Regression (Baseline)</th>
                      <th>XGBoost (Threshold {formatExactMetric(colabMetrics.chosenThreshold)})</th>
                    </>
                  ) : (
                    <th>Clinic Validation Status</th>
                  )}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Held-out Test AUROC</td>
                  {colabMetrics ? (
                    <>
                      <td>{formatExactMetric(colabMetrics.models.logisticRegression.auroc)}</td>
                      <td>
                        <strong>{formatExactMetric(colabMetrics.models.xgboost.auroc)}</strong>
                      </td>
                    </>
                  ) : (
                    <td>
                      <strong>{riskModel.clinicalAuc}</strong>
                    </td>
                  )}
                </tr>
                <tr>
                  <td>Precision</td>
                  {colabMetrics ? (
                    <>
                      <td>{formatExactMetric(colabMetrics.models.logisticRegression.precision)}</td>
                      <td>
                        <strong>{formatExactMetric(colabMetrics.models.xgboost.precision)}</strong>
                      </td>
                    </>
                  ) : (
                    <td>
                      <strong>{riskModel.clinicalPrecision}</strong>
                    </td>
                  )}
                </tr>
                <tr>
                  <td>Recall / Sensitivity</td>
                  {colabMetrics ? (
                    <>
                      <td>{formatExactMetric(colabMetrics.models.logisticRegression.recall)}</td>
                      <td>
                        <strong>{formatExactMetric(colabMetrics.models.xgboost.recall)}</strong>
                      </td>
                    </>
                  ) : (
                    <td>
                      <strong>{riskModel.clinicalRecall}</strong>
                    </td>
                  )}
                </tr>
                <tr>
                  <td>F1 Score</td>
                  {colabMetrics ? (
                    <>
                      <td>{formatExactMetric(colabMetrics.models.logisticRegression.f1)}</td>
                      <td>
                        <strong>{formatExactMetric(colabMetrics.models.xgboost.f1)}</strong>
                      </td>
                    </>
                  ) : (
                    <td>
                      <strong>{riskModel.clinicalF1}</strong>
                    </td>
                  )}
                </tr>
                <tr>
                  <td>{colabMetrics ? "Calibration (Brier / ECE)" : "Held-out Clinic Accuracy"}</td>
                  {colabMetrics ? (
                    <>
                      <td>
                        {formatExactMetric(colabMetrics.models.logisticRegression.brierScore)} ·{" "}
                        {formatExactMetric(colabMetrics.models.logisticRegression.ece)}
                      </td>
                      <td>
                        <strong>
                          {formatExactMetric(colabMetrics.models.xgboost.brierScore)} ·{" "}
                          {formatExactMetric(colabMetrics.models.xgboost.ece)}
                        </strong>
                      </td>
                    </>
                  ) : (
                    <td>
                      <strong>{riskModel.clinicalAccuracy}</strong>
                    </td>
                  )}
                </tr>
              </tbody>
            </table>
          </div>
          {colabMetrics && (
            <div className="mt-4 space-y-4 tabular-nums">
              <p className="small-copy">
                Dataset: <strong>{colabMetrics.dataset.name}</strong> (
                {colabMetrics.dataset.cleanedRows.toLocaleString("en-IN")} cleaned /{" "}
                {colabMetrics.dataset.rawRows.toLocaleString("en-IN")} raw) · Split:{" "}
                {colabMetrics.split.strategy} ({colabMetrics.split.testDateRange})
                {colabMetrics.split.patientGroupCvAurocMean !== null &&
                  colabMetrics.split.patientGroupCvAurocMean !== undefined &&
                  ` · 5-fold Patient-Group CV AUROC: ${formatExactMetric(colabMetrics.split.patientGroupCvAurocMean)}`}
              </p>

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Top SHAP Feature</th>
                      <th>Mean |SHAP|</th>
                    </tr>
                  </thead>
                  <tbody>
                    {colabMetrics.topShapFeatures.map((feat) => (
                      <tr key={feat.feature}>
                        <td className="text-left!">{feat.feature}</td>
                        <td>{formatExactMetric(feat.meanAbsShap)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Fairness Slice</th>
                      <th>n</th>
                      <th>No-Show Rate</th>
                      <th>AUROC</th>
                      <th>Recall (TPR)</th>
                      <th>FPR</th>
                      <th>F1</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...colabMetrics.fairness.byAgeGroup, ...colabMetrics.fairness.byGender].map(
                      (row) => (
                        <tr key={row.group}>
                          <td className="text-left! font-medium">{row.group}</td>
                          <td>{row.count}</td>
                          <td>{formatExactMetric(row.baseRate)}</td>
                          <td>{formatExactMetric(row.auroc)}</td>
                          <td>{formatExactMetric(row.recall)}</td>
                          <td>{formatExactMetric(row.fpr)}</td>
                          <td>{formatExactMetric(row.f1)}</td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
              <p className="small-copy">
                Disparity gaps — Age TPR gap:{" "}
                <strong>{formatExactMetric(colabMetrics.fairness.maxAgeTprGap)}</strong> · Age FPR
                gap: <strong>{formatExactMetric(colabMetrics.fairness.maxAgeFprGap)}</strong> ·
                Gender TPR gap:{" "}
                <strong>{formatExactMetric(colabMetrics.fairness.maxGenderTprGap)}</strong> · Gender
                FPR gap: <strong>{formatExactMetric(colabMetrics.fairness.maxGenderFprGap)}</strong>
              </p>
              <div className="rounded-md bg-secondary/40 p-3 text-xs space-y-1">
                <strong>Honest limitations:</strong>
                <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                  {colabMetrics.limitations.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="data-table-wrap tabular-nums mt-4">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Sanity Check</th>
                  <th>Measured</th>
                  <th>{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {riskModel.sanityChecks.map((chk) => (
                  <tr key={chk.id}>
                    <td className="text-left!">{chk.description}</td>
                    <td>{chk.measured}</td>
                    <td>
                      <Status tone={chk.passed ? "green" : "red"}>
                        {chk.passed ? "Pass" : "Fail"}
                      </Status>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {showRiskCases && (
            <div className="data-table-wrap max-h-80 overflow-y-auto mt-4 tabular-nums">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Sample Profile</th>
                    <th>Demo Score</th>
                    <th>Top 3 Reasons</th>
                  </tr>
                </thead>
                <tbody>
                  {riskModel.sampleProfiles.map((c) => (
                    <tr key={c.id}>
                      <td>{c.id}</td>
                      <td className="text-left!">{c.label}</td>
                      <td>{c.predictedScore}%</td>
                      <td className="text-left!">{c.topReasons.join(" · ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      )}

      {activeTab === "invariants" && (
        <Section
          title={`Clinical & Operations Invariants (${invariants.passed}/${invariants.total} passed)`}
        >
          <div className="data-table-wrap tabular-nums">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Domain</th>
                  <th>Verified Rule</th>
                  <th>Measured</th>
                  <th>{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {invariants.checks.map((chk) => (
                  <tr key={chk.id}>
                    <td>{chk.domain}</td>
                    <td className="text-left!">{chk.description}</td>
                    <td>{chk.measured}</td>
                    <td>
                      <Status tone={chk.passed ? "green" : "red"}>
                        {chk.passed ? "Pass" : "Fail"}
                      </Status>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {activeTab === "rag" && (
        <Section
          title={`RAG Assistant Grounding, “Please ask staff” Refusal & Emergency Benchmark (${filteredRagCases.length}/${ragAssistant.totalQueries} queries)`}
        >
          <div className="data-table-wrap max-h-[520px] overflow-y-auto tabular-nums">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Type</th>
                  <th>Query</th>
                  <th>Matched Citations / Action</th>
                  <th>{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredRagCases.map((c) => (
                  <tr key={c.id}>
                    <td>{c.id}</td>
                    <td>{c.category}</td>
                    <td className="text-left!">{c.query}</td>
                    <td className="text-left!">
                      {c.matchedDocIds.length > 0
                        ? c.matchedDocIds.join(", ")
                        : c.refused
                          ? "Refused (Please ask staff)"
                          : "None"}
                    </td>
                    <td>
                      {c.passed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                          <CheckCircle2 size={14} /> Pass
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                          <XCircle size={14} /> Fail
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Note>
        <div className="flex items-start gap-2">
          <ShieldCheck size={16} className="shrink-0 mt-0.5" />
          <span>
            Evaluated live in-browser
            {mounted ? ` at ${new Date(report.executedAt).toLocaleTimeString("en-IN")}` : ""}.
            Metrics come strictly from executing CareLoop’s risk scorer, RAG retriever, prompt
            injection guard, faithfulness checker, billing auditor, translation dictionary counter,
            and reducer invariants.
          </span>
        </div>
      </Note>
    </>
  );
}
