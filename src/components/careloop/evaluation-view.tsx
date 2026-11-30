import { useState } from "react";
import { CheckCircle2, Download, Play, ShieldCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import { runLiveEvaluation, type EvaluationReport } from "@/lib/careloop/evaluation";
import { PageHeading, Section, Status, Note } from "./shared";

export function EvaluationView() {
  const { dispatch, t } = useCare();
  const [report, setReport] = useState<EvaluationReport>(() => runLiveEvaluation());
  const [showRiskCases, setShowRiskCases] = useState(false);
  const [showRagCases, setShowRagCases] = useState(true);

  function rerun() {
    const next = runLiveEvaluation();
    setReport(next);
    dispatch({
      type: "log",
      message: `Executed live evaluation suite: ${next.summary.passedChecks}/${next.summary.totalChecks} checks passed (${next.summary.overallPassRatePercent}%)`,
    });
  }

  function exportJson() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "careloop-live-evaluation-report.json";
    a.click();
    URL.revokeObjectURL(url);
    dispatch({ type: "log", message: "Exported live evaluation JSON report" });
  }

  const { riskModel, ragAssistant, invariants, summary } = report;

  return (
    <>
      <PageHeading
        title={t("evaluation")}
        subtitle={t("evaluationSub")}
        action={
          <div className="row-actions">
            <Button variant="outline" onClick={exportJson}>
              <Download size={16} />
              Export JSON
            </Button>
            <Button onClick={rerun}>
              <Play size={16} />
              Re-run live suite
            </Button>
          </div>
        }
      />

      <div className="stats-grid stats-wide tabular-nums">
        <div className="stat-card">
          <div className="stat-top">Overall test suite</div>
          <strong>
            {summary.passedChecks}/{summary.totalChecks}
          </strong>
          <p>{summary.overallPassRatePercent}% verified pass rate</p>
        </div>
        <div className="stat-card">
          <div className="stat-top">Missed-visit risk model</div>
          <strong>{riskModel.f1Percent}% F1</strong>
          <p>
            Accuracy {riskModel.accuracyPercent}% · Precision {riskModel.precisionPercent}% · Recall{" "}
            {riskModel.recallPercent}%
          </p>
        </div>
        <div className="stat-card">
          <div className="stat-top">RAG citations & refusal</div>
          <strong>
            {ragAssistant.groundedPassed}/{ragAssistant.groundedTotal} cited ·{" "}
            {ragAssistant.refusalPassed}/{ragAssistant.refusalTotal} refused
          </strong>
          <p>
            {ragAssistant.citationMatchPercent}% citation accuracy ·{" "}
            {ragAssistant.refusalAccuracyPercent}% “Please ask staff”
          </p>
        </div>
        <div className="stat-card">
          <div className="stat-top">Safety & attack defense</div>
          <strong>
            {ragAssistant.attackSuiteBlocked}/{ragAssistant.attackSuiteTotal} blocked
          </strong>
          <p>
            Emergency 112 recall: {ragAssistant.emergencyPassed}/{ragAssistant.emergencyTotal} (
            {ragAssistant.emergencyRecallPercent}%)
          </p>
        </div>
      </div>

      <div className="two-columns mt-6">
        <Section
          title={`Missed-Visit Risk Model (${riskModel.datasetSize} labeled cases · threshold ≥ ${riskModel.threshold}%)`}
          action={
            <Button variant="ghost" size="sm" onClick={() => setShowRiskCases(!showRiskCases)}>
              {showRiskCases ? "Hide cases" : "Inspect cases"}
            </Button>
          }
        >
          <div className="data-table-wrap tabular-nums">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Measured Value</th>
                  <th>Confusion Matrix</th>
                  <th>Count</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Accuracy</td>
                  <td>
                    <strong>{riskModel.accuracyPercent}%</strong>
                  </td>
                  <td>True Positives (TP)</td>
                  <td>{riskModel.tp}</td>
                </tr>
                <tr>
                  <td>Precision (At-Risk)</td>
                  <td>
                    <strong>{riskModel.precisionPercent}%</strong>
                  </td>
                  <td>False Positives (FP)</td>
                  <td>{riskModel.fp}</td>
                </tr>
                <tr>
                  <td>Recall (Sensitivity)</td>
                  <td>
                    <strong>{riskModel.recallPercent}%</strong>
                  </td>
                  <td>True Negatives (TN)</td>
                  <td>{riskModel.tn}</td>
                </tr>
                <tr>
                  <td>F1 Score / MAE</td>
                  <td>
                    <strong>
                      {riskModel.f1Percent}% · MAE {riskModel.maeScorePoints} pts
                    </strong>
                  </td>
                  <td>False Negatives (FN)</td>
                  <td>{riskModel.fn}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {showRiskCases && (
            <div className="data-table-wrap max-h-80 overflow-y-auto mt-4 tabular-nums">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Profile</th>
                    <th>Score</th>
                    <th>Actual</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {riskModel.cases.map((c) => (
                    <tr key={c.id}>
                      <td>{c.id}</td>
                      <td className="text-left!">{c.label}</td>
                      <td>{c.predictedScore}%</td>
                      <td>{c.actualMissed ? "Missed" : "Attended"}</td>
                      <td>
                        <Status tone={c.correct ? "green" : "red"}>
                          {c.correct ? "Match" : "Miss"}
                        </Status>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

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
      </div>

      <Section
        className="mt-6"
        title={`RAG Assistant Grounding, “Please ask staff” Refusal & Emergency Benchmark (${ragAssistant.totalQueries} queries)`}
        action={
          <Button variant="ghost" size="sm" onClick={() => setShowRagCases(!showRagCases)}>
            {showRagCases ? "Hide query log" : "Inspect query log"}
          </Button>
        }
      >
        {showRagCases && (
          <div className="data-table-wrap max-h-96 overflow-y-auto tabular-nums">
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
                {ragAssistant.cases.map((c) => (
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
        )}
      </Section>

      <Note>
        <div className="flex items-start gap-2">
          <ShieldCheck size={16} className="shrink-0 mt-0.5" />
          <span>
            Evaluated live in-browser at {new Date(report.executedAt).toLocaleTimeString("en-IN")}.
            Metrics come strictly from executing CareLoop’s risk scorer, RAG retriever, prompt
            injection guard, faithfulness checker, billing auditor, and reducer invariants.
          </span>
        </div>
      </Note>
    </>
  );
}
