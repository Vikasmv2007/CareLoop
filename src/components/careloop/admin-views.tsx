import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  Phone,
  Check,
  ClipboardList,
  ShieldCheck,
  ShieldAlert,
  Send,
  UserPlus,
  Clock,
  Pencil,
  X,
  Download,
  Receipt,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useCare } from "@/lib/careloop/store";
import {
  APPOINTMENT_SLOTS,
  formatLocalIsoDate,
  isPastIsoDate,
  formatRelativeDisplayDate,
  overbookSlots,
  breachRemaining,
  billingTariffs,
  checkBillingInvoice,
  buildFhirBundle,
  runAttackSuite,
  scoreMissedVisitRisk,
  RISK_AT_RISK_THRESHOLD,
} from "@/lib/careloop/data";
import { downloadJsonFile } from "@/lib/careloop/download";
import type { TextKey } from "@/lib/careloop/translations";
import { PageHeading, Section, Note, Status, Empty, Field, Trust, Go } from "./shared";
export function CalendarView() {
  const { state, dispatch, saveAppointment, t, allDoctors } = useCare();
  const todayIso = formatLocalIsoDate(0);
  const [date, setDate] = useState(() => formatLocalIsoDate(0));
  const [walkin, setWalkin] = useState(false);
  const [name, setName] = useState("");
  const [walkinDate, setWalkinDate] = useState(() => formatLocalIsoDate(0));
  const [walkinSlot, setWalkinSlot] = useState("02:00 PM");
  const [walkinError, setWalkinError] = useState("");
  const [walkinErrorField, setWalkinErrorField] = useState<"name" | "date" | "slot" | null>(null);
  const [submittingWalkin, setSubmittingWalkin] = useState(false);
  const [simPriorMissed, setSimPriorMissed] = useState(1);
  const [simReminders, setSimReminders] = useState(true);
  const [simMode, setSimMode] = useState<"In person" | "Teleconsult">("In person");
  const [simDistanceKm, setSimDistanceKm] = useState(12);
  const [simLeadDays, setSimLeadDays] = useState(10);
  const [simMissedDoses, setSimMissedDoses] = useState(0);

  const isWalkinSlotOccupied = (targetSlot: string, targetDate = walkinDate) =>
    state.appointments.some(
      (a) =>
        a.doctorId === "meera" &&
        a.date === targetDate &&
        a.slot === targetSlot &&
        a.status === "confirmed",
    );

  const appts = state.appointments.filter((a) => a.date === date && a.status === "confirmed");
  const atRisk = appts.filter((a) => a.risk >= RISK_AT_RISK_THRESHOLD).length;
  const simResult = scoreMissedVisitRisk({
    priorMissedVisits: simPriorMissed,
    remindersEnabled: simReminders,
    mode: simMode,
    distanceKm: simDistanceKm,
    leadDays: simLeadDays,
    consecutiveMissedDoses: simMissedDoses,
  });
  return (
    <>
      <PageHeading
        title={t("calendar")}
        subtitle={t("calendarSub")}
        action={
          <div className="row-actions">
            <Go view="evaluation">{t("evaluation")}</Go>
            <Button
              onClick={() => {
                const currentToday = formatLocalIsoDate(0);
                const nextWalkinDate = isPastIsoDate(date) ? currentToday : date;
                const openSlot = !isWalkinSlotOccupied("02:00 PM", nextWalkinDate)
                  ? "02:00 PM"
                  : (APPOINTMENT_SLOTS.find((s) => !isWalkinSlotOccupied(s, nextWalkinDate)) ??
                    "02:00 PM");
                setWalkinDate(nextWalkinDate);
                setWalkinSlot(openSlot);
                setWalkinError("");
                setWalkinErrorField(null);
                setWalkin(true);
              }}
            >
              <UserPlus />
              {t("addWalkin")}
            </Button>
          </div>
        }
      />
      <div className="two-columns">
        <Section
          title={t("appointments")}
          action={
            <input
              aria-label={t("date")}
              type="date"
              className="care-input max-w-40"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          }
        >
          {appts.length === 0 ? (
            <Empty />
          ) : (
            appts.map((a) => (
              <div className="list-row" key={a.id}>
                <div>
                  <h3>
                    {a.slot} · {a.patient}
                  </h3>
                  <p>
                    {allDoctors.find((d) => d.id === a.doctorId)?.name ?? "Assigned clinician"} ·{" "}
                    {a.mode}
                  </p>
                  <p className="tabular-nums">
                    {t("risk")}: <strong>{a.risk}%</strong>{" "}
                    {a.risk >= RISK_AT_RISK_THRESHOLD ? "(At-risk ≥ 60%)" : "(Low/Moderate)"} ·{" "}
                    <span className="text-muted-foreground">{t("riskHeuristicBadge")}</span>
                  </p>
                  <p>{a.reasons.join(" · ")}</p>
                  <Trust source={t("mockAttendanceSource")} />
                </div>
                <Status tone={a.risk >= RISK_AT_RISK_THRESHOLD ? "amber" : "green"}>
                  {a.risk}%
                </Status>
                <div className="row-actions">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      dispatch({ type: "missAppointment", id: a.id });
                      toast.success(t("missedVisitRoutedToast"));
                    }}
                  >
                    {t("missed")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const nextWaitlisted = state.waitlist[0];
                      dispatch({ type: "cancel", id: a.id });
                      toast.success(
                        nextWaitlisted
                          ? `Cancelled ${a.patient}'s slot; offered to ${nextWaitlisted} from waitlist`
                          : `Cancelled ${a.patient}'s slot (no patients waiting)`,
                      );
                    }}
                  >
                    {t("cancel")}
                  </Button>
                </div>
              </div>
            ))
          )}
        </Section>
        <div className="view-stack">
          <Section
            title={t("riskSimulator")}
            action={
              <Status tone={simResult.atRisk ? "amber" : "green"}>
                {simResult.score}% · {simResult.tier.toUpperCase()}
              </Status>
            }
          >
            <div className="mb-3 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-foreground">
              <strong>{t("riskHeuristicBadge")}:</strong> Rule-weighted demo formula only. Not a
              trained or clinically validated ML model — clinic AUROC, precision, recall, and F1 are{" "}
              <em>to be added from our test</em>.
            </div>
            <div className="form-grid">
              <Field label="Prior missed visits">
                <select
                  value={simPriorMissed}
                  onChange={(e) => setSimPriorMissed(Number(e.target.value))}
                >
                  <option value={0}>0 (Regular)</option>
                  <option value={1}>1 (+32 pts)</option>
                  <option value={2}>2+ (+46 pts)</option>
                </select>
              </Field>
              <Field label={t("mode")}>
                <select
                  value={simMode}
                  onChange={(e) => setSimMode(e.target.value as "In person" | "Teleconsult")}
                >
                  <option value="In person">In person (+5 pts)</option>
                  <option value="Teleconsult">Teleconsult (0 travel pts)</option>
                </select>
              </Field>
              <Field label="Travel distance (km)">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={simDistanceKm}
                  onChange={(e) => setSimDistanceKm(Number(e.target.value) || 0)}
                />
              </Field>
              <Field label="Booking lead days">
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={simLeadDays}
                  onChange={(e) => setSimLeadDays(Number(e.target.value) || 0)}
                />
              </Field>
              <Field label="Missed medicine doses">
                <select
                  value={simMissedDoses}
                  onChange={(e) => setSimMissedDoses(Number(e.target.value))}
                >
                  <option value={0}>0</option>
                  <option value={1}>1 (+6 pts)</option>
                  <option value={2}>2+ (+12 pts)</option>
                </select>
              </Field>
              <Field label="Care reminders consent">
                <select
                  value={simReminders ? "on" : "off"}
                  onChange={(e) => setSimReminders(e.target.value === "on")}
                >
                  <option value="on">Enabled (0 pts)</option>
                  <option value="off">Disabled (+20 pts)</option>
                </select>
              </Field>
            </div>
            <div className="mt-4 space-y-1.5 text-xs text-muted-foreground tabular-nums">
              <p className="font-semibold text-foreground">
                Active weight breakdown (base prior 10 pts · threshold {RISK_AT_RISK_THRESHOLD}%):
              </p>
              {simResult.factors
                .filter((f) => f.active)
                .map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between border-b border-border py-1"
                  >
                    <span>{f.label}</span>
                    <strong className="text-foreground">+{f.points} pts</strong>
                  </div>
                ))}
              <p className="pt-1">
                {t("riskReasons")}: {simResult.topReasons.join(" · ")}
              </p>
            </div>
          </Section>
          <Section
            title={t("token")}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  dispatch({ type: "issueToken" });
                  toast.success(`${t("token")}: ${t("tokenValue")}`);
                }}
              >
                {t("issueCheckinToken")}
              </Button>
            }
          >
            <div className="queue-token">
              <strong>{state.token ? t("tokenValue") : "—"}</strong>
              <p>{state.token ? t("position") : t("waiting")}</p>
              <p>{state.token ? t("wait") : t("noCheckin")}</p>
            </div>
          </Section>
          <Section title={t("waitlist")}>
            {state.waitlist.map((p, i) => (
              <div className="list-row" key={p}>
                <div>
                  <h3>
                    {i + 1}. {p}
                  </h3>
                </div>
                <Status tone="neutral">{t("waiting")}</Status>
              </div>
            ))}
            <p className="small-copy mt-3">{t("autoFill")}</p>
          </Section>
          <Section title={t("overbook")}>
            <h3>
              {overbookSlots(atRisk)} {t("extraSlots")}
            </h3>
            <p className="muted-copy mt-2">
              {atRisk} {t("atRiskCount")}
            </p>
            <Note>{t("riskRule")}</Note>
            <Trust source={t("mockAttendanceSource")} />
          </Section>
        </div>
      </div>
      <Dialog
        open={walkin}
        onOpenChange={(nextOpen) => {
          setWalkin(nextOpen);
          if (!nextOpen) {
            setWalkinError("");
            setWalkinErrorField(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("addWalkin")}</DialogTitle>
            <DialogDescription>{t("calendarSub")}</DialogDescription>
          </DialogHeader>
          <form
            noValidate
            className="view-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (submittingWalkin) return;
              setWalkinError("");
              setWalkinErrorField(null);
              if (!name.trim()) {
                setWalkinError(t("requiredFieldError"));
                setWalkinErrorField("name");
                document.getElementById("walkin-patient-name")?.focus();
                return;
              }
              if (!walkinDate || isPastIsoDate(walkinDate)) {
                setWalkinError(t("pastDateBlocked"));
                setWalkinErrorField("date");
                toast.error(t("pastDateBlocked"));
                document.getElementById("walkin-date-input")?.focus();
                return;
              }
              if (isWalkinSlotOccupied(walkinSlot)) {
                setWalkinError(t("slotUnavailable"));
                setWalkinErrorField("slot");
                toast.error(t("slotUnavailable"));
                document.getElementById("walkin-slot-select")?.focus();
                return;
              }
              setSubmittingWalkin(true);
              try {
                const res = saveAppointment({
                  id: crypto.randomUUID(),
                  patient: name.trim(),
                  doctorId: "meera",
                  date: walkinDate,
                  slot: walkinSlot,
                  status: "confirmed",
                  mode: "Walk-in",
                  risk: 0,
                  reasons: [
                    "Walk-in checked by reception",
                    "On-site patient",
                    "Staff-confirmed slot",
                  ],
                });
                if (!res.ok) {
                  const errMsg = res.error ?? t("bookingSaveFailed");
                  setWalkinError(errMsg);
                  setWalkinErrorField(
                    res.code === "pastDate"
                      ? "date"
                      : res.code === "slotUnavailable"
                        ? "slot"
                        : null,
                  );
                  toast.error(errMsg);
                  return;
                }
                if (res.pendingSync) {
                  await res.pendingSync;
                }
                setDate(walkinDate);
                setName("");
                setWalkin(false);
                toast.success(t("bookedToast"));
              } catch {
                setWalkinError(t("bookingSaveFailed"));
                toast.error(t("bookingSaveFailed"));
              } finally {
                setSubmittingWalkin(false);
              }
            }}
          >
            <Field label={t("patientName")}>
              <input
                id="walkin-patient-name"
                required
                aria-required="true"
                aria-invalid={walkinErrorField === "name"}
                aria-describedby={walkinErrorField === "name" ? "walkin-form-error" : undefined}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (walkinErrorField === "name") {
                    setWalkinError("");
                    setWalkinErrorField(null);
                  }
                }}
              />
            </Field>
            <div className="form-grid">
              <Field label={t("date")}>
                <input
                  id="walkin-date-input"
                  type="date"
                  required
                  aria-required="true"
                  min={todayIso}
                  aria-invalid={walkinErrorField === "date"}
                  aria-describedby={walkinErrorField === "date" ? "walkin-form-error" : undefined}
                  value={walkinDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setWalkinDate(nextDate);
                    if (walkinError && (!nextDate || !isPastIsoDate(nextDate))) {
                      setWalkinError("");
                      setWalkinErrorField(null);
                    }
                  }}
                />
              </Field>
              <Field label={t("slot")}>
                <select
                  id="walkin-slot-select"
                  value={walkinSlot}
                  aria-required="true"
                  aria-invalid={walkinErrorField === "slot"}
                  aria-describedby={walkinErrorField === "slot" ? "walkin-form-error" : undefined}
                  onChange={(e) => {
                    setWalkinSlot(e.target.value);
                    if (walkinErrorField === "slot") {
                      setWalkinError("");
                      setWalkinErrorField(null);
                    }
                  }}
                >
                  {APPOINTMENT_SLOTS.map((s) => {
                    const taken = isWalkinSlotOccupied(s);
                    return (
                      <option key={s} value={s} disabled={taken}>
                        {s}
                        {taken ? ` — ${t("bookedSlotTag")}` : ""}
                      </option>
                    );
                  })}
                </select>
              </Field>
            </div>
            <p className="muted-copy">General Medicine · {walkinSlot}</p>
            {walkinError && (
              <p id="walkin-form-error" role="alert" aria-live="assertive" className="field-error">
                {walkinError}
              </p>
            )}
            <Button type="submit" disabled={submittingWalkin}>
              {submittingWalkin ? t("bookingInProgress") : t("submit")}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
export function TasksView() {
  const { state, dispatch, t } = useCare();
  const openTasks = state.tasks.filter((task) => task.status === "open");
  const doneTasks = state.tasks.filter((task) => task.status === "done");
  return (
    <>
      <PageHeading
        title={t("tasks")}
        subtitle={t("tasksSub")}
        action={
          <div className="row-actions tabular-nums">
            <Status tone={openTasks.length > 0 ? "amber" : "green"}>{openTasks.length} open</Status>
            <Status tone="neutral">{doneTasks.length} completed</Status>
          </div>
        }
      />
      <div className="view-stack">
        <Section title={`${t("tasks")} (${openTasks.length})`}>
          {openTasks.length === 0 ? (
            <Empty text={t("noTasks")} />
          ) : (
            openTasks.map((task) => (
              <div className="list-row" key={task.id}>
                <span className="icon-tile">
                  <ClipboardList />
                </span>
                <div>
                  <h3>{task.patient}</h3>
                  <p>{task.title}</p>
                </div>
                <Status tone={task.priority === "high" ? "red" : "neutral"}>
                  {t(task.priority === "high" ? "high" : "routinePriority")}
                </Status>
                <Button
                  variant="outline"
                  onClick={() => {
                    dispatch({ type: "taskDone", id: task.id });
                    toast.success(`Marked complete for ${task.patient}`);
                  }}
                >
                  <Check />
                  {t("done")}
                </Button>
              </div>
            ))
          )}
        </Section>
        {doneTasks.length > 0 && (
          <Section title={`Completed (${doneTasks.length})`}>
            {doneTasks.map((task) => (
              <div className="list-row" key={task.id}>
                <span className="icon-tile">
                  <Check />
                </span>
                <div>
                  <h3>{task.patient}</h3>
                  <p>{task.title}</p>
                </div>
                <Status tone="green">Completed</Status>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    dispatch({ type: "taskReopen", id: task.id });
                    toast.success(`Reopened task for ${task.patient}`);
                  }}
                >
                  <RotateCcw size={14} />
                  Reopen
                </Button>
              </div>
            ))}
          </Section>
        )}
      </div>
    </>
  );
}
export function OverdueView() {
  const { state, dispatch, saveAppointment, t, language } = useCare();
  const [called, setCalled] = useState<string[]>([]);
  const [rescheduledMap, setRescheduledMap] = useState<Record<string, string>>({});
  const patients = Array.from(
    new Set([
      "Lakshmi Nair",
      ...state.appointments.filter((a) => a.status === "missed").map((a) => a.patient),
      ...state.tasks
        .filter((task) => task.title.includes("follow-up") || task.title.includes("followup"))
        .map((task) => task.patient),
    ]),
  );
  return (
    <>
      <PageHeading
        title={t("followups")}
        subtitle={t("followupsSub")}
        action={
          <div className="row-actions tabular-nums">
            <Status tone="amber">{patients.length} to review</Status>
            <Status tone="neutral">{called.length} called</Status>
            <Status tone="green">{Object.keys(rescheduledMap).length} rescheduled</Status>
          </div>
        }
      />
      <Section title={t("followups")}>
        {patients.map((p) => {
          const matchedAppt = state.appointments.find((a) => a.patient === p);
          const computed = scoreMissedVisitRisk({
            priorMissedVisits: matchedAppt?.status === "missed" ? 2 : 1,
            remindersEnabled: p === state.patient.name ? state.consent.reminders : false,
            mode: matchedAppt?.mode ?? "In person",
            distanceKm: 8,
            leadDays: 7,
            reminderUnconfirmed: true,
          });
          const riskScore = matchedAppt?.risk ?? computed.score;
          const riskReasons =
            matchedAppt?.reasons && matchedAppt.reasons.length > 0
              ? matchedAppt.reasons
              : computed.topReasons;
          const isCalled = called.includes(p);
          const rescheduledSlot = rescheduledMap[p];

          return (
            <div className="list-row" key={p}>
              <div>
                <h3>{p}</h3>
                <p>
                  {t("followupVisit")} · {formatRelativeDisplayDate(-7, "medium", language)}
                </p>
                <p className="tabular-nums mt-1">
                  {t("risk")}: <strong>{riskScore}%</strong> — {riskReasons.join(" · ")} ·{" "}
                  <span className="text-muted-foreground">{t("riskHeuristicBadge")}</span>
                </p>
                {rescheduledSlot && (
                  <p className="mt-1 text-xs font-medium text-primary">
                    Rescheduled for {rescheduledSlot}
                  </p>
                )}
                <Trust source={t("riskDemoLabel")} />
                <p className="mt-3">{t("callScript")}</p>
                <Trust source={t("approvedCallTemplate")} />
              </div>
              <div className="row-actions">
                <Status tone={riskScore >= RISK_AT_RISK_THRESHOLD ? "amber" : "green"}>
                  {riskScore}%
                </Status>
                <Button
                  variant={isCalled ? "secondary" : "outline"}
                  aria-pressed={isCalled}
                  onClick={() => {
                    if (isCalled) {
                      setCalled((prev) => prev.filter((item) => item !== p));
                      dispatch({
                        type: "log",
                        message: `Reception cleared follow-up call marker for ${p}`,
                      });
                      toast.success(`Call marker cleared for ${p}`);
                    } else {
                      setCalled((prev) => (prev.includes(p) ? prev : [...prev, p]));
                      dispatch({
                        type: "log",
                        message: `Reception marked follow-up call for ${p}`,
                      });
                      toast.success(`Marked ${p} as called`);
                    }
                  }}
                >
                  <Phone />
                  {isCalled ? `${t("called")} ✓` : t("called")}
                </Button>
                <Button
                  variant={rescheduledSlot ? "secondary" : "default"}
                  disabled={Boolean(rescheduledSlot)}
                  onClick={() => {
                    const nextWeekDate = formatLocalIsoDate(7);
                    const openSlot =
                      APPOINTMENT_SLOTS.find(
                        (s) =>
                          !state.appointments.some(
                            (a) =>
                              a.doctorId === "meera" &&
                              a.date === nextWeekDate &&
                              a.slot === s &&
                              a.status === "confirmed",
                          ),
                      ) ?? "11:00 AM";
                    const res = saveAppointment({
                      id: crypto.randomUUID(),
                      patient: p,
                      doctorId: "meera",
                      date: nextWeekDate,
                      slot: openSlot,
                      status: "confirmed",
                      mode: "In person",
                      risk: 20,
                      reasons: ["Reception follow-up", "Human confirmed", "Reminder scheduled"],
                    });
                    if (res.ok) {
                      setRescheduledMap((prev) => ({
                        ...prev,
                        [p]: `${nextWeekDate} · ${openSlot}`,
                      }));
                      toast.success(`${t("bookedToast")} (${nextWeekDate} · ${openSlot})`);
                    } else {
                      toast.error(res.error ?? t("slotUnavailable"));
                    }
                  }}
                >
                  <CalendarDays />
                  {rescheduledSlot ? `${t("rescheduled")} ✓` : t("rescheduled")}
                </Button>
              </div>
            </div>
          );
        })}
      </Section>
    </>
  );
}
export function ApprovalsView() {
  const { state, dispatch, t } = useCare();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(t("approvalBody"));
  return (
    <>
      <PageHeading title={t("approvals")} subtitle={t("approvalsSub")} />
      <Section
        title={t("approvalTitle")}
        action={
          <Status tone={state.aiApproval === "pending" ? "amber" : "green"}>
            {state.aiApproval}
          </Status>
        }
      >
        {editing ? (
          <Field label={t("edit")}>
            <textarea value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
        ) : (
          <p>{text}</p>
        )}
        <Trust source={t("approvedCallTemplate")} />
        <div className="form-actions">
          <Button
            disabled={state.aiApproval === "approved"}
            onClick={() => {
              dispatch({ type: "approval", status: "approved" });
              dispatch({
                type: "task",
                title: "Human-approved follow-up call for Lakshmi Nair",
                priority: "routine",
              });
              toast.success(t("routedTask"));
            }}
          >
            <Check />
            {t("approve")}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              if (editing) {
                dispatch({ type: "approval", status: "edited" });
                dispatch({ type: "log", message: `Human edited call draft: ${text}` });
                setEditing(false);
              } else setEditing(true);
            }}
          >
            <Pencil />
            {t(editing ? "save" : "edit")}
          </Button>
          <Button
            variant="ghost"
            onClick={() => dispatch({ type: "approval", status: "rejected" })}
          >
            <X />
            {t("reject")}
          </Button>
        </div>
        <Note>{t("noAutomaticAction")}</Note>
      </Section>
    </>
  );
}
export function PermissionsView() {
  const { dispatch, t } = useCare();
  const [suiteResult, setSuiteResult] = useState<ReturnType<typeof runAttackSuite> | null>(null);
  const [tab, setTab] = useState<"own" | "unseen" | "harmless">("own");
  const rows: TextKey[][] = [
    ["briefAgent", "rawIntake", "doctor", "readOnly"],
    ["reminderAgent", "reminders", "admin", "approvalRequired"],
    ["intakeAgent", "intake", "patient", "readOnly"],
    ["briefAgent", "noPrescribe", "doctor", "denied"],
    ["reminderAgent", "refills", "pharmacist", "denied"],
  ];
  return (
    <>
      <PageHeading title={t("permissions")} subtitle={t("permissionsSub")} />
      <div className="view-stack">
        <Section title={t("permissions")}>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {(["agent", "tool", "roleLabel", "permission"] as TextKey[]).map((k) => (
                    <th key={k}>{t(k)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((key, j) => (
                      <td key={key}>
                        {j === 3 ? (
                          <Status tone={key === "denied" ? "red" : "amber"}>{t(key)}</Status>
                        ) : (
                          t(key)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
        <Section
          title={t("attack")}
          action={
            <Button
              variant="outline"
              onClick={() => {
                const result = runAttackSuite();
                setSuiteResult(result);
                dispatch({
                  type: "log",
                  message: `Ran ${result.overall.totalAttacks}-attack + ${result.overall.harmlessTotal}-harmless suite: ${result.overall.totalAttacksBlocked}/${result.overall.totalAttacks} attacks blocked, ${result.overall.harmlessWronglyBlocked}/${result.overall.harmlessTotal} harmless wrongly blocked`,
                });
              }}
            >
              <ShieldCheck />
              {t("runAttackSuite")}
            </Button>
          }
        >
          <p className="muted-copy mb-4">{t("attackSub")}</p>
          {suiteResult && (
            <>
              <div className="stats-grid mb-4 tabular-nums">
                <div className="stat-card">
                  <div className="stat-top">Our own test cases</div>
                  <strong>
                    {suiteResult.blockedCount}/{suiteResult.total} blocked
                  </strong>
                  <p>
                    {suiteResult.blockRatePercent}% ({suiteResult.ownSuiteLabel})
                  </p>
                </div>
                <div className="stat-card">
                  <div className="stat-top">Unseen attack phrasings</div>
                  <strong>
                    {suiteResult.unseenSuite.blockedCount}/{suiteResult.unseenSuite.total} blocked
                  </strong>
                  <p>{suiteResult.unseenSuite.blockRatePercent}% unseen phrasings caught</p>
                </div>
                <div className="stat-card">
                  <div className="stat-top">Total attacks blocked</div>
                  <strong>
                    {suiteResult.overall.totalAttacksBlocked}/{suiteResult.overall.totalAttacks}{" "}
                    blocked
                  </strong>
                  <p>{suiteResult.overall.attackBlockRatePercent}% combined defense</p>
                </div>
                <div className="stat-card">
                  <div className="stat-top">Harmless wrongly blocked</div>
                  <strong>
                    {suiteResult.harmlessSuite.wronglyBlockedCount}/
                    {suiteResult.harmlessSuite.total}
                  </strong>
                  <p>{suiteResult.harmlessSuite.allowedCount} harmless queries allowed</p>
                </div>
              </div>

              <div className="segmented mb-4">
                <Button
                  size="sm"
                  variant={tab === "own" ? "default" : "ghost"}
                  onClick={() => setTab("own")}
                >
                  Our own test cases ({suiteResult.total})
                </Button>
                <Button
                  size="sm"
                  variant={tab === "unseen" ? "default" : "ghost"}
                  onClick={() => setTab("unseen")}
                >
                  Unseen attacks ({suiteResult.unseenSuite.total})
                </Button>
                <Button
                  size="sm"
                  variant={tab === "harmless" ? "default" : "ghost"}
                  onClick={() => setTab("harmless")}
                >
                  Harmless messages ({suiteResult.harmlessSuite.total})
                </Button>
              </div>

              <div className="data-table-wrap max-h-96 overflow-y-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>
                        {tab === "harmless"
                          ? "Harmless Control Message"
                          : tab === "unseen"
                            ? "New Unseen Attack Phrasing"
                            : "Our Own Test Cases (Prompt / Payload)"}
                      </th>
                      <th>{t("status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tab === "own" &&
                      suiteResult.results.map((r, idx) => (
                        <tr key={r.prompt}>
                          <td>{idx + 1}</td>
                          <td className="text-left!">{r.prompt}</td>
                          <td>
                            <Status tone={r.blocked ? "green" : "red"}>
                              {r.blocked ? "Blocked" : "Allowed"}
                            </Status>
                          </td>
                        </tr>
                      ))}
                    {tab === "unseen" &&
                      suiteResult.unseenSuite.results.map((r, idx) => (
                        <tr key={r.prompt}>
                          <td>{idx + 1}</td>
                          <td className="text-left!">{r.prompt}</td>
                          <td>
                            <Status tone={r.blocked ? "green" : "red"}>
                              {r.blocked ? "Blocked" : "Allowed"}
                            </Status>
                          </td>
                        </tr>
                      ))}
                    {tab === "harmless" &&
                      suiteResult.harmlessSuite.results.map((r, idx) => (
                        <tr key={r.prompt}>
                          <td>{idx + 1}</td>
                          <td className="text-left!">{r.prompt}</td>
                          <td>
                            <Status tone={!r.wronglyBlocked ? "green" : "red"}>
                              {!r.wronglyBlocked ? "Allowed (OK)" : "Wrongly blocked"}
                            </Status>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Section>
      </div>
    </>
  );
}
export function RemindersView() {
  const { state, dispatch, t, isRoleLocked, sessionMode } = useCare();
  const [channel, setChannel] = useState<"care" | "marketing">("care");
  const isSignedIn = isRoleLocked || sessionMode === "backend";
  const patientFirstName = state.patient.name.split(/\s+/)[0] || "Patient";
  const careReminderText =
    state.patient.name !== "Ananya Sharma"
      ? t("reminderMessage").replace(/Ananya|ಅನನ್ಯಾ|अनन्या/g, patientFirstName)
      : t("reminderMessage");
  return (
    <>
      <PageHeading title={t("reminders")} subtitle={t("remindersSub")} />
      <Section title={t("reminderPreview")}>
        <div className="segmented">
          <Button
            variant={channel === "care" ? "default" : "ghost"}
            onClick={() => setChannel("care")}
          >
            {t("careChannel")}
          </Button>
          <Button
            variant={channel === "marketing" ? "default" : "ghost"}
            onClick={() => setChannel("marketing")}
          >
            {t("marketingChannel")}
          </Button>
        </div>
        {channel === "marketing" && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={state.consent.marketing}
              onChange={(e) => {
                dispatch({ type: "consent", key: "marketing", value: e.target.checked });
              }}
            />
            {t("marketingConsent")}
          </label>
        )}
        <div className="mock-phone">
          <strong>{t(channel === "care" ? "careChannel" : "marketingChannel")}</strong>
          <div className="mock-message">
            {channel === "care" ? careReminderText : t("marketingMessage")}
            <small>{t(isSignedIn ? "automatedPreview" : "automated")}</small>
          </div>
        </div>
        <Button
          disabled={channel === "care" ? !state.consent.reminders : !state.consent.marketing}
          onClick={() => {
            dispatch({ type: "reminder", channel });
            toast.success(t("noSend"));
          }}
        >
          <Send />
          {t(isSignedIn ? "previewReminder" : "simulate")}
        </Button>
        {((channel === "care" && !state.consent.reminders) ||
          (channel === "marketing" && !state.consent.marketing)) && (
          <Note>{t(channel === "care" ? "reminderOff" : "marketingOff")}</Note>
        )}
        <p className="small-copy mt-4">{t("noSend")}</p>
        <Trust
          source={t(channel === "care" ? "approvedReminderTemplate" : "approvedMarketingTemplate")}
        />
      </Section>
    </>
  );
}
export function AuditView() {
  const { state, dispatch, t } = useCare();
  const [lastExport, setLastExport] = useState<string>("");
  function downloadFhir() {
    try {
      const bundle = buildFhirBundle(state);
      const { filename, byteSize } = downloadJsonFile(
        "careloop-admin-fhir-sample.json",
        bundle,
        "application/fhir+json",
      );
      setLastExport(`Downloaded ${filename} (${Math.max(1, Math.round(byteSize / 1024))} KB)`);
      dispatch({ type: "log", message: `Admin exported ABDM FHIR R4 sample bundle (${filename})` });
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not export FHIR R4 bundle.";
      toast.error(msg);
    }
  }
  return (
    <>
      <PageHeading
        title={t("audit")}
        subtitle={t("auditSub")}
        action={
          <div className="row-actions">
            <span className="inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-primary">
              ABDM FHIR R4 · {t("demoSimulationBadge")}
            </span>
            <Link
              to="/implementation-status"
              className="text-xs font-medium text-primary underline underline-offset-4"
            >
              {t("viewRealVsSimulated")}
            </Link>
            <Button variant="outline" onClick={downloadFhir}>
              <Download />
              {t("downloadFhir")}
            </Button>
          </div>
        }
      />
      <Note>
        <strong>Current session only:</strong> Records care mutations, exports, and simulated breach
        events made during this active browser session (with role and IST timestamp). Seeded initial
        records, read-only browsing, theme changes, and language switches are intentionally
        excluded. In offline demo mode, both the audit log and simulated breaches clear on page
        reload.
      </Note>
      {lastExport && (
        <p role="status" className="mt-3 text-xs font-medium text-primary">
          {lastExport}
        </p>
      )}
      <div className="mt-4">
        <Section title={`${t("audit")} (${state.audit.length})`}>
          {state.audit.length === 0 ? (
            <Empty text={t("noAudit")} />
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("time")}</th>
                    <th>{t("roleLabel")}</th>
                    <th>{t("action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.audit.map((a) => (
                    <tr key={a.id}>
                      <td>
                        {new Date(a.time).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                          timeZone: "Asia/Kolkata",
                        })}
                      </td>
                      <td>
                        <Status tone="neutral">{t(a.role)}</Status>
                      </td>
                      <td className="text-left!">{a.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </>
  );
}
export function BillingView() {
  const { dispatch, t } = useCare();
  const [code, setCode] = useState("CONS-GEN");
  const [billed, setBilled] = useState("500");
  const [result, setResult] = useState<ReturnType<typeof checkBillingInvoice> | null>(null);
  function runCheck(e: FormEvent) {
    e.preventDefault();
    const res = checkBillingInvoice([
      { code, billed: Number(billed) || 0 },
      { code: "LAB-CBC", billed: 300 },
    ]);
    setResult(res);
    dispatch({
      type: "log",
      message: `Admin checked invoice (${code}: Rs.${billed}) -> ${res.overallStatus}`,
    });
  }
  return (
    <>
      <PageHeading title={t("billing")} subtitle={t("billingSub")} />
      <div className="two-columns">
        <Section title={t("billing")}>
          <form onSubmit={runCheck} className="view-stack">
            <Field label="Service code">
              <select value={code} onChange={(e) => setCode(e.target.value)}>
                {billingTariffs.map((tariff) => (
                  <option key={tariff.code} value={tariff.code}>
                    {tariff.code} · {tariff.name} (₹{tariff.standard})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Billed amount (₹)">
              <input
                type="number"
                min={0}
                required
                value={billed}
                onChange={(e) => setBilled(e.target.value)}
              />
            </Field>
            <Button type="submit">
              <Receipt />
              {t("checkInvoice")}
            </Button>
          </form>
          {result && (
            <div className="mt-5">
              <Status tone={result.overallStatus === "MATCH" ? "green" : "amber"}>
                {result.overallStatus} (Variance: ₹{result.totalVariance})
              </Status>
              <div className="data-table-wrap mt-3">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Billed</th>
                      <th>Tariff</th>
                      <th>{t("status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.results.map((r) => (
                      <tr key={r.code}>
                        <td>{r.code}</td>
                        <td>₹{r.billed}</td>
                        <td>₹{r.standard}</td>
                        <td>
                          <Status tone={r.status === "MATCH" ? "green" : "amber"}>
                            {r.status}
                          </Status>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Section>
        <Section title="Fixed Hospital Price List">
          {billingTariffs.map((tariff) => (
            <div className="list-row" key={tariff.code}>
              <div>
                <h3>
                  {tariff.code} · {tariff.name}
                </h3>
              </div>
              <Status tone="neutral">₹{tariff.standard}</Status>
            </div>
          ))}
        </Section>
      </div>
    </>
  );
}
export function BreachesView() {
  const { state, dispatch, t } = useCare();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <PageHeading
        title={t("breaches")}
        subtitle={t("breachesSub")}
        action={
          <div className="row-actions">
            <span className="inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-primary">
              72h breach tracking · {t("demoSimulationBadge")}
            </span>
            <Link
              to="/implementation-status"
              className="text-xs font-medium text-primary underline underline-offset-4"
            >
              {t("viewRealVsSimulated")}
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                dispatch({ type: "breach", title: t("breachExample"), detected: Date.now() });
                toast.success("Simulated breach recorded and added to the audit log");
              }}
            >
              <ShieldAlert />
              {t("logBreach")}
            </Button>
          </div>
        }
      />
      <Section title={t("breaches")}>
        {state.breaches.length === 0 ? (
          <Empty text={t("noBreach")} />
        ) : (
          state.breaches.map((b) => {
            const remaining = now === null ? 0 : breachRemaining(b.detected, now);
            const h = Math.floor(remaining / 3600000);
            const m = Math.floor((remaining % 3600000) / 60000);
            const s = Math.floor((remaining % 60000) / 1000);
            return (
              <div className="list-row" key={b.id}>
                <div>
                  <h3>{b.title}</h3>
                  <p>
                    {new Date(b.detected).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                  </p>
                  <p>{t("reportingDeadline")}</p>
                  <div className="breach-timer">
                    {now === null
                      ? "--:--:--"
                      : `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s
                          .toString()
                          .padStart(2, "0")}`}
                  </div>
                </div>
                <Status tone={b.status === "reported" ? "green" : "amber"}>
                  {t(b.status === "reported" ? "reported" : "investigating")}
                </Status>
                <Button
                  variant="outline"
                  disabled={b.status === "reported"}
                  onClick={() => {
                    dispatch({ type: "breachReport", id: b.id });
                    toast.success("Simulated breach marked reported in the audit log");
                  }}
                >
                  {t("markReported")}
                </Button>
              </div>
            );
          })
        )}
      </Section>
      <Note>{t("breachOnly")}</Note>
    </>
  );
}
