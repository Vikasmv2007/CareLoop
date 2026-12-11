import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  FileText,
  Pill,
  Send,
  Upload,
  ShieldCheck,
  Download,
  Trash2,
  ScanLine,
  HeartHandshake,
  MessageCircle,
  Check,
  CheckCircle2,
  Play,
  RotateCcw,
  X,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SquishSwitch } from "./motion-ui";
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
  doctors,
  APPOINTMENT_SLOTS,
  formatLocalIsoDate,
  formatRelativeDisplayDate,
  isPastIsoDate,
  eligibleRefills,
  hospitalHealthTips,
  buildFhirBundle,
  scoreMissedVisitRisk,
  runRagAssistant,
  SYMPTOM_ROUTING_DOC,
  validateUploadFileContent,
  containsUnsafeMarkup,
  type RagCitation,
  type Appointment,
  type ConsentKey,
  type Patient,
} from "@/lib/careloop/data";
import {
  ASSISTANT_TEST_SHEET,
  runAssistantTestSheet,
  type AssistantTestSheetResult,
} from "@/lib/careloop/evaluation";
import { askBackendAssistant, triageBackendWalkin } from "@/lib/careloop/api";
import type { TextKey } from "@/lib/careloop/translations";
import { PageHeading, Section, Field, Note, Status, Trust, Empty, Go, Avatar } from "./shared";
import { formatDate } from "./dashboard";
const missedReasonChoices: { label: TextKey; value: string }[] = [
  { label: "feelingFine", value: "feeling fine" },
  { label: "tooFar", value: "too far" },
  { label: "cost", value: "cost" },
  { label: "forgot", value: "forgot" },
  { label: "unwell", value: "unwell" },
];
export function AppointmentsView() {
  const { state, dispatch, saveAppointment, saveReschedule, t } = useCare();
  const todayIso = formatLocalIsoDate(0);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [doctor, setDoctor] = useState("meera");
  const [date, setDate] = useState(() => formatLocalIsoDate(0));
  const [slot, setSlot] = useState("10:30 AM");
  const [mode, setMode] = useState("In person");
  const [bookingError, setBookingError] = useState("");
  const [bookingErrorField, setBookingErrorField] = useState<"date" | "slot" | "general" | null>(
    null,
  );
  const [bookingStatus, setBookingStatus] = useState("");
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [missedAppt, setMissedAppt] = useState<Appointment | null>(null);
  const [pickedMissedReason, setPickedMissedReason] = useState<string>("");
  const appointments = state.appointments.filter(
    (a) => a.patient === state.patient.name && a.status !== "cancelled",
  );
  function isSlotOccupied(targetSlot: string, targetDate = date, targetDoctor = doctor) {
    return state.appointments.some(
      (a) =>
        a.id !== editing?.id &&
        a.doctorId === targetDoctor &&
        a.date === targetDate &&
        a.slot === targetSlot &&
        a.status === "confirmed",
    );
  }
  function findFirstOpenSlot(targetDate: string, targetDoctor: string, preferred?: string) {
    if (preferred && !isSlotOccupied(preferred, targetDate, targetDoctor)) return preferred;
    return (
      APPOINTMENT_SLOTS.find((s) => !isSlotOccupied(s, targetDate, targetDoctor)) ?? "12:30 PM"
    );
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submittingBooking) return;
    setBookingError("");
    setBookingErrorField(null);
    if (!date || isPastIsoDate(date)) {
      setBookingError(t("pastDateBlocked"));
      setBookingErrorField("date");
      toast.error(t("pastDateBlocked"));
      document.getElementById("booking-date-input")?.focus();
      return;
    }
    if (isSlotOccupied(slot)) {
      setBookingError(t("slotUnavailable"));
      setBookingErrorField("slot");
      toast.error(t("slotUnavailable"));
      document.getElementById("booking-slot-select")?.focus();
      return;
    }
    setSubmittingBooking(true);
    try {
      const result = editing
        ? saveReschedule(editing.id, date, slot)
        : (() => {
            const priorMissed = state.appointments.filter(
              (a) => a.patient === state.patient.name && a.status === "missed",
            ).length;
            const assessed = scoreMissedVisitRisk({
              priorMissedVisits: priorMissed,
              remindersEnabled: state.consent.reminders,
              mode,
              distanceKm: 3,
              leadDays: 2,
            });
            return saveAppointment({
              id: crypto.randomUUID(),
              patient: state.patient.name,
              doctorId: doctor,
              date,
              slot,
              status: "confirmed",
              mode,
              risk: assessed.score,
              reasons: assessed.topReasons,
            });
          })();

      if (!result.ok) {
        const errText = result.error ?? t("bookingSaveFailed");
        setBookingError(errText);
        setBookingErrorField(
          result.code === "pastDate"
            ? "date"
            : result.code === "slotUnavailable"
              ? "slot"
              : "general",
        );
        toast.error(errText);
        return;
      }

      if (result.pendingSync) {
        await result.pendingSync;
      }

      setOpen(false);
      setBookingError("");
      setBookingErrorField(null);
      setBookingStatus(t("bookedToast"));
      toast.success(t("bookedToast"));
    } catch {
      const errText = t("bookingSaveFailed");
      setBookingError(errText);
      setBookingErrorField("general");
      toast.error(errText);
    } finally {
      setSubmittingBooking(false);
    }
  }
  return (
    <>
      <PageHeading
        title={t("appointments")}
        subtitle={t("appointmentSub")}
        action={
          <Button
            onClick={() => {
              const currentToday = formatLocalIsoDate(0);
              setEditing(null);
              setDate(currentToday);
              setSlot(findFirstOpenSlot(currentToday, doctor, "12:30 PM"));
              setBookingError("");
              setBookingErrorField(null);
              setOpen(true);
            }}
          >
            <CalendarDays />
            {t("book")}
          </Button>
        }
      />
      <div aria-live="polite" aria-atomic="true">
        {bookingStatus && (
          <div role="status" className="care-note mb-4">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{bookingStatus}</span>
          </div>
        )}
      </div>
      <Section title={t("upcoming")}>
        {appointments.length === 0 ? (
          <Empty text={t("noAppointments")} />
        ) : (
          appointments.map((a) => {
            const d = doctors.find((d) => d.id === a.doctorId);
            return (
              <div className="list-row" key={a.id}>
                <Avatar initials={d?.initials} />
                <div>
                  <h3>{d?.name}</h3>
                  <p>
                    {formatDate(a.date)} · {a.slot} · {a.mode}
                  </p>
                  <p>
                    {d?.department} · {d?.system}
                  </p>
                </div>
                <Status tone={a.status === "missed" ? "amber" : "green"}>
                  {t(
                    a.status === "confirmed"
                      ? "confirmed"
                      : a.status === "missed"
                        ? "missed"
                        : "completed",
                  )}
                </Status>
                <div className="row-actions">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setEditing(a);
                      setDoctor(a.doctorId);
                      setDate(a.date);
                      setSlot(a.slot);
                      setBookingError("");
                      setOpen(true);
                    }}
                  >
                    {t("reschedule")}
                  </Button>
                  {a.status === "confirmed" ? (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        dispatch({ type: "missAppointment", id: a.id });
                        setPickedMissedReason("");
                        setMissedAppt(a);
                      }}
                    >
                      {t("missed")}?
                    </Button>
                  ) : (
                    a.status === "missed" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setPickedMissedReason(
                            missedReasonChoices.some((r) => r.value === state.followup)
                              ? state.followup
                              : "",
                          );
                          setMissedAppt(a);
                        }}
                      >
                        {t("whyMissed")}
                      </Button>
                    )
                  )}
                  <Button variant="ghost" onClick={() => setCancelId(a.id)}>
                    {t("cancel")}
                  </Button>
                  <Go view={a.status === "missed" ? "followup" : "intake"}>
                    {a.status === "missed" ? t("followup") : t("checkin")}
                  </Go>
                </div>
              </div>
            );
          })
        )}
      </Section>
      <Note>{t("appointmentPrepare")}</Note>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            setBookingError("");
            setBookingErrorField(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(editing ? "reschedule" : "book")}</DialogTitle>
            <DialogDescription>{t("appointmentSub")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void submit(e)} noValidate className="view-stack">
            <Field label={t("chooseDoctor")}>
              <select
                value={doctor}
                disabled={!!editing}
                onChange={(e) => {
                  setDoctor(e.target.value);
                  setBookingError("");
                  setBookingErrorField(null);
                }}
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} · {d.department}
                  </option>
                ))}
              </select>
            </Field>
            <div className="form-grid">
              <Field label={t("date")}>
                <input
                  id="booking-date-input"
                  type="date"
                  required
                  aria-required="true"
                  min={todayIso}
                  aria-invalid={bookingErrorField === "date"}
                  aria-describedby={bookingErrorField === "date" ? "booking-form-error" : undefined}
                  value={date}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setDate(nextDate);
                    if (bookingError && (!nextDate || !isPastIsoDate(nextDate))) {
                      setBookingError("");
                      setBookingErrorField(null);
                    }
                  }}
                />
              </Field>
              <Field label={t("slot")}>
                <select
                  id="booking-slot-select"
                  value={slot}
                  aria-required="true"
                  aria-invalid={bookingErrorField === "slot"}
                  aria-describedby={bookingErrorField === "slot" ? "booking-form-error" : undefined}
                  onChange={(e) => {
                    setSlot(e.target.value);
                    if (bookingErrorField === "slot") {
                      setBookingError("");
                      setBookingErrorField(null);
                    }
                  }}
                >
                  {APPOINTMENT_SLOTS.map((s) => {
                    const taken = isSlotOccupied(s);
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
            <Field label={t("mode")}>
              <select value={mode} onChange={(e) => setMode(e.target.value)} disabled={!!editing}>
                <option value="In person">{t("inPerson")}</option>
                <option value="Teleconsult">{t("tele")}</option>
              </select>
            </Field>
            {bookingError && (
              <p id="booking-form-error" role="alert" aria-live="assertive" className="field-error">
                {bookingError}
              </p>
            )}
            <Button type="submit" disabled={submittingBooking}>
              {submittingBooking ? t("bookingInProgress") : t(editing ? "save" : "book")}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={cancelId !== null} onOpenChange={() => setCancelId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("cancelAppointment")}?</DialogTitle>
            <DialogDescription>{t("autoFill")}</DialogDescription>
          </DialogHeader>
          <Button
            variant="destructive"
            onClick={() => {
              if (cancelId) dispatch({ type: "cancel", id: cancelId });
              setCancelId(null);
              toast.success(t("cancelledToast"));
            }}
          >
            {t("cancelAppointment")}
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={missedAppt !== null} onOpenChange={(v) => !v && setMissedAppt(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("whyMissed")}</DialogTitle>
            <DialogDescription>
              {missedAppt
                ? `${doctors.find((d) => d.id === missedAppt.doctorId)?.name ?? t("doctorName")} · ${formatDate(missedAppt.date)} · ${missedAppt.slot}`
                : t("followupSub")}
            </DialogDescription>
          </DialogHeader>
          <div className="view-stack">
            <div className="row-actions">
              {missedReasonChoices.map((r) => (
                <Button
                  key={r.value}
                  variant={pickedMissedReason === r.value ? "default" : "outline"}
                  onClick={() => {
                    setPickedMissedReason(r.value);
                    dispatch({ type: "followup", status: r.value });
                    toast.success(r.value === "feeling fine" ? t("fineFollowup") : t("routedTask"));
                  }}
                >
                  {t(r.label)}
                </Button>
              ))}
            </div>
            {pickedMissedReason === "feeling fine" && <Note>{t("fineFollowup")}</Note>}
            {pickedMissedReason && pickedMissedReason !== "feeling fine" && (
              <Note>{t("routedTask")}</Note>
            )}
            <div className="row-actions justify-end">
              {missedAppt && (
                <Button
                  variant="outline"
                  onClick={() => {
                    const target = missedAppt;
                    const currentToday = formatLocalIsoDate(0);
                    setMissedAppt(null);
                    setEditing(target);
                    setDoctor(target.doctorId);
                    setDate(currentToday);
                    setSlot(findFirstOpenSlot(currentToday, target.doctorId, "12:30 PM"));
                    setBookingError("");
                    setBookingErrorField(null);
                    setOpen(true);
                  }}
                >
                  {t("reschedule")}
                </Button>
              )}
              <Button variant="ghost" onClick={() => setMissedAppt(null)}>
                {t("close")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
const intakeQuestions: TextKey[] = [
  "complaint",
  "duration",
  "symptomSeverity",
  "allergies",
  "currentMedicines",
  "history",
  "recentChanges",
  "sleep",
  "appetite",
  "concerns",
];
export function IntakeView() {
  const { state, dispatch, t } = useCare();
  const todayIso = formatLocalIsoDate(0);
  const [answers, setAnswers] = useState<Record<string, string>>({
    ...state.intake,
    callbackPhone: state.intake["callbackPhone"] ?? state.patient.phone,
    preferredVisitDate: state.intake["preferredVisitDate"] ?? formatLocalIsoDate(0),
  });
  const [reports, setReports] = useState(state.reports);
  const [uploadError, setUploadError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submittedNotice, setSubmittedNotice] = useState("");
  const [lastSignature, setLastSignature] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const orderedFieldKeys: string[] = [
    ...intakeQuestions,
    "callbackPhone",
    "notificationEmail",
    "preferredVisitDate",
  ];

  function getFieldLabel(key: string): string {
    const qIndex = intakeQuestions.indexOf(key as TextKey);
    if (qIndex >= 0) return t(key as TextKey);
    if (key === "callbackPhone") return t("intakePhoneLabel");
    if (key === "notificationEmail") return t("intakeEmailLabel");
    if (key === "preferredVisitDate") return t("intakeDateLabel");
    return key;
  }

  function focusField(key: string) {
    const el = document.getElementById(`intake-${key}`);
    if (el) {
      el.focus();
      if (typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }

  function validateIntake(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!answers["complaint"]?.trim()) {
      errors["complaint"] = t("requiredFieldError");
    }
    if (!answers["duration"]?.trim()) {
      errors["duration"] = t("requiredFieldError");
    }

    for (const key of intakeQuestions) {
      const val = answers[key] ?? "";
      if (val && containsUnsafeMarkup(val)) {
        errors[key] = t("unsafeInputError");
      }
    }

    const phoneVal = (answers["callbackPhone"] ?? "").trim();
    const digits = phoneVal.replace(/\D/g, "");
    if (!phoneVal) {
      errors["callbackPhone"] = t("requiredFieldError");
    } else if (digits.length < 10 || digits.length > 15) {
      errors["callbackPhone"] = t("invalidPhoneError");
    }

    const emailVal = (answers["notificationEmail"] ?? "").trim();
    if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      errors["notificationEmail"] = t("invalidEmailError");
    }

    const visitDateVal = (answers["preferredVisitDate"] ?? "").trim();
    if (!visitDateVal || isPastIsoDate(visitDateVal)) {
      errors["preferredVisitDate"] = t("invalidPastDateError");
    }

    return errors;
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmittedNotice("");
    const errors = validateIntake();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstInvalidKey = orderedFieldKeys.find((k) => Boolean(errors[k]));
      if (firstInvalidKey) {
        const targetEl = document.getElementById(`intake-${firstInvalidKey}`);
        targetEl?.focus();
      }
      return;
    }

    const signature = JSON.stringify({ answers, reports });
    if (signature === lastSignature && state.token !== null) {
      setSubmittedNotice(t("duplicateIntakeGuard"));
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    dispatch({ type: "intake", answers, reports });
    setLastSignature(signature);
    setSubmittedNotice(t("intakeSuccessBanner"));
    toast.success(t("intakeSaved"));
    setSubmitting(false);
  }

  const errorEntries = orderedFieldKeys
    .filter((k) => Boolean(fieldErrors[k]))
    .map((k) => [k, fieldErrors[k]!] as const);

  return (
    <>
      <PageHeading
        title={t("intake")}
        subtitle={t("intakeSub")}
        action={
          <span className="icon-tile">
            <ScanLine />
          </span>
        }
      />
      <div className="two-columns">
        <Section title={t("rawIntake")}>
          <form onSubmit={submit} noValidate>
            {errorEntries.length > 0 && (
              <div role="alert" aria-live="assertive" className="error-summary mb-5">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <strong>{t("validationSummaryHeading")}</strong>
                    <ul className="mt-1 list-disc pl-4 space-y-1 text-xs">
                      {errorEntries.map(([key, msg]) => (
                        <li key={key}>
                          <button type="button" onClick={() => focusField(key)}>
                            {getFieldLabel(key)}: {msg}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {submittedNotice && (
              <div role="status" aria-live="polite" className="care-note mb-5">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>{submittedNotice}</span>
              </div>
            )}

            <div className="form-grid">
              {intakeQuestions.map((key, i) => {
                const isRequired = key === "complaint" || key === "duration";
                const err = fieldErrors[key];
                const inputId = `intake-${key}`;
                const errId = `err-${key}`;
                return (
                  <label className="care-field" htmlFor={inputId} key={key}>
                    <span>
                      {`${i + 1}. ${t(key)}`}
                      {isRequired && (
                        <abbr
                          title="required"
                          className="text-destructive no-underline ml-1"
                          aria-hidden="true"
                        >
                          *
                        </abbr>
                      )}
                    </span>
                    <input
                      id={inputId}
                      aria-required={isRequired}
                      aria-invalid={Boolean(err)}
                      aria-describedby={err ? errId : undefined}
                      value={answers[key] ?? ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        setAnswers((prev) => ({ ...prev, [key]: value }));
                        if (fieldErrors[key]) {
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next[key];
                            return next;
                          });
                        }
                      }}
                    />
                    {err && (
                      <span id={errId} className="field-error">
                        {err}
                      </span>
                    )}
                  </label>
                );
              })}

              <label className="care-field" htmlFor="intake-callbackPhone">
                <span>
                  {t("intakePhoneLabel")}
                  <abbr
                    title="required"
                    className="text-destructive no-underline ml-1"
                    aria-hidden="true"
                  >
                    *
                  </abbr>
                </span>
                <input
                  id="intake-callbackPhone"
                  type="tel"
                  aria-required="true"
                  aria-invalid={Boolean(fieldErrors["callbackPhone"])}
                  aria-describedby={fieldErrors["callbackPhone"] ? "err-callbackPhone" : undefined}
                  value={answers["callbackPhone"] ?? ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    setAnswers((prev) => ({ ...prev, callbackPhone: value }));
                    if (fieldErrors["callbackPhone"]) {
                      setFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next["callbackPhone"];
                        return next;
                      });
                    }
                  }}
                />
                {fieldErrors["callbackPhone"] && (
                  <span id="err-callbackPhone" className="field-error">
                    {fieldErrors["callbackPhone"]}
                  </span>
                )}
              </label>

              <label className="care-field" htmlFor="intake-notificationEmail">
                <span>{t("intakeEmailLabel")}</span>
                <input
                  id="intake-notificationEmail"
                  type="email"
                  aria-invalid={Boolean(fieldErrors["notificationEmail"])}
                  aria-describedby={
                    fieldErrors["notificationEmail"] ? "err-notificationEmail" : undefined
                  }
                  value={answers["notificationEmail"] ?? ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    setAnswers((prev) => ({ ...prev, notificationEmail: value }));
                    if (fieldErrors["notificationEmail"]) {
                      setFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next["notificationEmail"];
                        return next;
                      });
                    }
                  }}
                />
                {fieldErrors["notificationEmail"] && (
                  <span id="err-notificationEmail" className="field-error">
                    {fieldErrors["notificationEmail"]}
                  </span>
                )}
              </label>

              <label className="care-field" htmlFor="intake-preferredVisitDate">
                <span>
                  {t("intakeDateLabel")}
                  <abbr
                    title="required"
                    className="text-destructive no-underline ml-1"
                    aria-hidden="true"
                  >
                    *
                  </abbr>
                </span>
                <input
                  id="intake-preferredVisitDate"
                  type="date"
                  min={todayIso}
                  aria-required="true"
                  aria-invalid={Boolean(fieldErrors["preferredVisitDate"])}
                  aria-describedby={
                    fieldErrors["preferredVisitDate"] ? "err-preferredVisitDate" : undefined
                  }
                  value={answers["preferredVisitDate"] ?? todayIso}
                  onChange={(e) => {
                    const value = e.target.value;
                    setAnswers((prev) => ({ ...prev, preferredVisitDate: value }));
                    if (fieldErrors["preferredVisitDate"] && value && !isPastIsoDate(value)) {
                      setFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next["preferredVisitDate"];
                        return next;
                      });
                    }
                  }}
                />
                {fieldErrors["preferredVisitDate"] && (
                  <span id="err-preferredVisitDate" className="field-error">
                    {fieldErrors["preferredVisitDate"]}
                  </span>
                )}
              </label>
            </div>
            <div className="form-actions">
              <Button type="submit" disabled={submitting}>
                <ScanLine />
                {submitting ? t("bookingInProgress") : t("submitIntake")}
              </Button>
            </div>
          </form>
        </Section>
        <div className="view-stack">
          <Section title={t("uploadReports")}>
            <Field label={t("upload")}>
              <input
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"
                aria-invalid={Boolean(uploadError)}
                aria-describedby={uploadError ? "intake-upload-error" : undefined}
                onChange={async (e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  const validNames: string[] = [];
                  const errors: string[] = [];
                  for (const file of files) {
                    const check = await validateUploadFileContent(file, "report");
                    if (check.valid) validNames.push(file.name);
                    else {
                      const msg =
                        check.code === "size"
                          ? t("fileTooLargeToast")
                          : check.code === "empty"
                            ? t("fileEmptyError")
                            : check.code === "corrupted"
                              ? t("fileCorruptedError")
                              : t("invalidFileTypeToast");
                      errors.push(msg);
                    }
                  }
                  if (errors.length > 0) {
                    setUploadError(errors[0]!);
                    toast.error(errors[0]!);
                  } else {
                    setUploadError("");
                  }
                  if (validNames.length > 0) {
                    setReports((prev) => [...prev, ...validNames]);
                  }
                }}
              />
            </Field>
            <p className="small-copy mt-3">
              {t("uploadLocalNote")} (PDF or JPG only, max 5 MB each)
            </p>
            {uploadError && (
              <p id="intake-upload-error" role="alert" className="field-error mt-2">
                {uploadError}
              </p>
            )}
            <div className="report-list">
              {reports.map((r, i) => (
                <span className="report-chip" key={`${r}-${i}`}>
                  <FileText size={12} aria-hidden="true" />
                  <span>{r}</span>
                  <button
                    type="button"
                    className="report-chip-remove"
                    aria-label={`${t("removeFileLabel")} ${r}`}
                    onClick={() => {
                      setReports((prev) => prev.filter((_, idx) => idx !== i));
                      setUploadError("");
                    }}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          </Section>
          {state.token && (
            <Section title={t("token")}>
              <div className="queue-token">
                <ScanLine size={38} className="mx-auto" />
                <strong>{t("tokenValue")}</strong>
                <p>{t("position")}</p>
                <p>{t("wait")}</p>
              </div>
              <p className="small-copy mt-3">{t("intakeSaved")}</p>
            </Section>
          )}
          <Note>{t("secure")}</Note>
        </div>
      </div>
    </>
  );
}
export function ProfileView() {
  const { state, dispatch, t } = useCare();
  const [profile, setProfile] = useState<Patient>({ ...state.patient });
  const fields: (keyof Patient)[] = [
    "name",
    "age",
    "phone",
    "allergies",
    "conditions",
    "routine",
    "abha",
  ];
  const labels: Record<keyof Patient, TextKey> = {
    name: "patientName",
    age: "age",
    phone: "phone",
    allergies: "allergies",
    conditions: "conditions",
    routine: "routine",
    abha: "abha",
    helper: "helper",
  };
  return (
    <>
      <PageHeading title={t("profile")} subtitle={t("profileSub")} />
      <Section title={state.patient.name}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            dispatch({ type: "profile", profile });
            toast.success(t("savedToast"));
          }}
        >
          <div className="form-grid">
            {fields.map((key) => (
              <Field label={t(labels[key])} key={key}>
                <input
                  required={key === "name" || key === "age"}
                  type={key === "age" ? "number" : "text"}
                  min={key === "age" ? 1 : undefined}
                  max={key === "age" ? 120 : undefined}
                  value={profile[key]}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      [key]: key === "age" ? Number(e.target.value) : e.target.value,
                    })
                  }
                />
              </Field>
            ))}
            <Field label={t("currentMedicines")}>
              <input
                disabled
                value={state.medicines
                  .filter((m) => m.active)
                  .map((m) => `${m.name} ${m.dose}`)
                  .join(", ")}
              />
            </Field>
          </div>
          <div className="form-actions items-center">
            <Button type="submit">{t("save")}</Button>
            <span className="inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-primary">
              ABHA · {t("demoSimulationBadge")}
            </span>
            <Link
              to="/implementation-status"
              className="text-xs font-medium text-primary underline underline-offset-4"
            >
              {t("viewRealVsSimulated")}
            </Link>
          </div>
        </form>
      </Section>
    </>
  );
}
export function PrescriptionsView() {
  const { state, dispatch, t } = useCare();
  const [explain, setExplain] = useState(false);
  const [refill, setRefill] = useState("");
  const [preferredPharmacy, setPreferredPharmacy] = useState(t("pharmacy1"));
  const [photo, setPhoto] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [extracted, setExtracted] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const meds = state.medicines.filter((m) => m.active);
  const eligible = eligibleRefills(state.medicines);
  const pending = state.refills.some(
    (r) => r.medicineId === refill && !["approved", "rejected"].includes(r.status),
  );
  return (
    <>
      <PageHeading
        title={t("prescriptions")}
        subtitle={t("prescriptionSub")}
        action={
          <Button variant="outline" onClick={() => setExplain(!explain)}>
            <MessageCircle />
            {t("explain")}
          </Button>
        }
      />
      <div className="view-stack">
        <Section title={t("prescription")} action={<Status>{t("doctorName")}</Status>}>
          {meds.length === 0 ? (
            <Empty text={t("noActivePrescriptions")} />
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    {["drug", "dose", "frequency", "instructions", "durationLabel", "system"].map(
                      (k) => (
                        <th key={k}>{t(k as TextKey)}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {meds.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <strong>{m.name}</strong>
                      </td>
                      <td>{m.dose}</td>
                      <td>{m.frequency}</td>
                      <td>{m.timing}</td>
                      <td>{m.duration}</td>
                      <td>{m.system}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="small-copy mt-4">{t("doctorIssuedNote")}</p>
        </Section>
        {explain && (
          <Section title={t("explain")}>
            <p>{t("explained")}</p>
            <Trust source={t("medicineRecord")} reviewed />
          </Section>
        )}
        <div className="two-columns">
          <Section title={t("refillRequest")}>
            <p className="muted-copy mb-4">{t("refillSub")}</p>
            <Field label={t("drug")}>
              <select value={refill} onChange={(e) => setRefill(e.target.value)}>
                <option value="">{t("chooseMedicine")}</option>
                {eligible.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.dose}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("choosePharmacy")}>
              <select
                value={preferredPharmacy}
                onChange={(e) => setPreferredPharmacy(e.target.value)}
              >
                <option value={t("pharmacy1")}>{t("pharmacy1")}</option>
                <option value={t("pharmacy2")}>{t("pharmacy2")}</option>
                <option value={t("pharmacy3")}>{t("pharmacy3")}</option>
              </select>
            </Field>
            <div className="form-actions">
              <Button
                disabled={!refill || pending}
                onClick={() => {
                  dispatch({ type: "refill", medicineId: refill, pharmacy: preferredPharmacy });
                  toast.success(t("pendingReview"));
                }}
              >
                {t("request")}
              </Button>
              {pending && <Status tone="amber">{t("pendingReview")}</Status>}
            </div>
            <Note>{t("humanReview")}</Note>
            {state.refills
              .filter((r) => r.patient === state.patient.name)
              .map((r) => (
                <div className="list-row" key={r.id}>
                  <div>
                    <strong>{state.medicines.find((m) => m.id === r.medicineId)?.name}</strong>
                    <p>
                      {r.reason || r.preferredPharmacy}
                      {r.status === "approved" && r.dispensing ? ` · ${r.dispensing}` : ""}
                    </p>
                  </div>
                  <Status
                    tone={
                      r.status === "approved" ? "green" : r.status === "rejected" ? "red" : "amber"
                    }
                  >
                    {r.status === "approved" && r.dispensing && r.dispensing !== "Not dispensed"
                      ? r.dispensing
                      : r.status}
                  </Status>
                </div>
              ))}
          </Section>
          <Section title={t("photoReader")}>
            <p className="muted-copy mb-4">{t("photoSub")}</p>
            <Field label={t("photoChoose")}>
              <input
                type="file"
                accept=".jpg,.jpeg,image/jpeg"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  setExtracted(false);
                  setConfirmed(false);
                  if (!file) {
                    setPhoto("");
                    setPhotoError("");
                    return;
                  }
                  const check = await validateUploadFileContent(file, "photo");
                  if (!check.valid) {
                    const msg =
                      check.code === "size"
                        ? t("fileTooLargeToast")
                        : check.code === "empty"
                          ? t("fileEmptyError")
                          : check.code === "corrupted"
                            ? t("fileCorruptedError")
                            : t("invalidFileTypeToast");
                    setPhoto("");
                    setPhotoError(msg);
                    toast.error(msg);
                    return;
                  }
                  setPhotoError("");
                  setPhoto(file.name);
                }}
              />
            </Field>
            <p className="small-copy mt-3">{t("uploadLocalNote")} (JPG/JPEG only, max 5 MB)</p>
            {photoError && (
              <p role="alert" className="field-error mt-2">
                {photoError}
              </p>
            )}
            {photo && (
              <div className="report-list">
                <span className="report-chip">
                  <FileText size={12} aria-hidden="true" />
                  <span>{photo}</span>
                  <button
                    type="button"
                    className="report-chip-remove"
                    aria-label={`${t("removeFileLabel")} ${photo}`}
                    onClick={() => {
                      setPhoto("");
                      setExtracted(false);
                      setConfirmed(false);
                      setPhotoError("");
                    }}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              </div>
            )}
            <Button
              className="mt-4"
              variant="outline"
              disabled={!photo}
              onClick={() => setExtracted(true)}
            >
              <Upload />
              {t("extract")}
            </Button>
            {extracted && (
              <>
                <div className="data-table-wrap mt-4">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t("drug")}</th>
                        <th>{t("dose")}</th>
                        <th>{t("frequency")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Metformin</td>
                        <td>500 mg</td>
                        <td>{t("twiceDaily")}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <Trust source={t("mockPhotoSource")} />
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />
                  {t("confirmTable")}
                </label>
                <Button
                  disabled={!confirmed}
                  onClick={() => {
                    dispatch({ type: "photoConfirm" });
                    toast.success(t("photoSaved"));
                  }}
                >
                  <Check />
                  {t("savePhoto")}
                </Button>
                {state.photoConfirmed && <Note>{t("photoSaved")}</Note>}
              </>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
export function MedicinesView() {
  const { state, dispatch, t } = useCare();
  const [channel, setChannel] = useState<"whatsapp" | "sms">("whatsapp");
  return (
    <>
      <PageHeading title={t("medicines")} subtitle={t("medicineSub")} />
      <div className="two-columns">
        <Section title={t("todayMedicines")}>
          {state.medicines.filter((m) => m.active).length === 0 ? (
            <Empty text={t("noActiveMedicines")} />
          ) : (
            state.medicines
              .filter((m) => m.active)
              .map((m) => (
                <div key={m.id} className="list-row">
                  <span className="medicine-icon">
                    <Pill size={20} />
                  </span>
                  <div>
                    <h3>
                      {m.name} · {m.dose}
                    </h3>
                    <p>
                      {m.timing} · {m.frequency}
                    </p>
                    <p>{m.system}</p>
                    {m.misses >= 2 && state.consent.reminders && (
                      <p className="text-primary">{t("nudge")}</p>
                    )}
                  </div>
                  <div className="row-actions">
                    <Button
                      size="sm"
                      variant={m.status === "taken" ? "secondary" : "outline"}
                      onClick={() => dispatch({ type: "dose", id: m.id, status: "taken" })}
                    >
                      <Check />
                      {t(m.status === "taken" ? "taken" : "markTaken")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => dispatch({ type: "dose", id: m.id, status: "missed" })}
                    >
                      {t("markMissed")}
                      {m.misses > 0 ? ` (${m.misses})` : ""}
                    </Button>
                    {(m.status !== "pending" || m.misses > 0) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`${t("undo")} ${m.name}`}
                        onClick={() => dispatch({ type: "dose", id: m.id, status: "pending" })}
                      >
                        <RotateCcw size={14} />
                        {t("undo")}
                      </Button>
                    )}
                  </div>
                </div>
              ))
          )}
        </Section>
        <Section title={t("reminderPreview")}>
          <div className="segmented">
            <Button
              variant={channel === "whatsapp" ? "default" : "ghost"}
              onClick={() => setChannel("whatsapp")}
            >
              {t("whatsapp")}
            </Button>
            <Button
              variant={channel === "sms" ? "default" : "ghost"}
              onClick={() => setChannel("sms")}
            >
              {t("sms")}
            </Button>
          </div>
          <div className="mock-phone">
            <strong>{t(channel)}</strong>
            <div className="mock-message">
              {t("reminderMessage")}
              <small>{t("automated")}</small>
            </div>
          </div>
          <Button
            disabled={!state.consent.reminders}
            onClick={() => {
              dispatch({ type: "reminder", channel: "care" });
              toast.success(t("noSend"));
            }}
          >
            <Send />
            {t("simulate")}
          </Button>
          <p className="small-copy mt-3">{t("noSend")}</p>
          {!state.consent.reminders && <Note>{t("reminderOff")}</Note>}
        </Section>
      </div>
    </>
  );
}
export function FollowupView() {
  const { state, dispatch, t, language } = useCare();
  const missedReasonsList = ["feeling fine", "too far", "cost", "forgot", "unwell"];
  const [missed, setMissed] = useState(
    state.followup === "missed" || missedReasonsList.includes(state.followup),
  );
  const showMissedWhy =
    missed || state.followup === "missed" || missedReasonsList.includes(state.followup);
  const [voiceLang, setVoiceLang] = useState<"kn" | "hi">("kn");
  const [voicePlayed, setVoicePlayed] = useState(false);
  const [recordingSaved, setRecordingSaved] = useState(false);
  const reasons: { label: TextKey; value: string }[] = [
    { label: "feelingFine", value: "feeling fine" },
    { label: "tooFar", value: "too far" },
    { label: "cost", value: "cost" },
    { label: "forgot", value: "forgot" },
    { label: "unwell", value: "unwell" },
  ];
  return (
    <>
      <PageHeading title={t("followup")} subtitle={t("followupSub")} />
      <div className="two-columns">
        <Section title={t("nextFollowup")} action={<Status>{t("scheduled")}</Status>}>
          <div className="list-row">
            <span className="icon-tile">
              <CalendarDays />
            </span>
            <div>
              <h3>{formatRelativeDisplayDate(7, "medium", language)} · 10:30 AM</h3>
              <p>
                {t("doctorName")} · {t("inPerson")}
              </p>
            </div>
          </div>
          <Note>{t("reminder48")}</Note>
          <Button
            variant="outline"
            onClick={() => {
              setMissed(true);
              dispatch({ type: "followup", status: "missed" });
            }}
          >
            {t("simulateMiss")}
          </Button>
          {showMissedWhy && (
            <div className="mt-5">
              <h3>{t("whyMissed")}</h3>
              <div className="row-actions mt-3">
                {reasons.map((r) => (
                  <Button
                    variant={state.followup === r.value ? "default" : "outline"}
                    key={r.value}
                    onClick={() => dispatch({ type: "followup", status: r.value })}
                  >
                    {t(r.label)}
                  </Button>
                ))}
              </div>
              {state.followup === "feeling fine" ? (
                <Note>{t("fineFollowup")}</Note>
              ) : (
                state.followup !== "missed" && <Note>{t("routedTask")}</Note>
              )}
              <Go view="appointments">{t("reschedule")}</Go>
            </div>
          )}
        </Section>
        <Section title={t("weekCheck")}>
          <span className="icon-tile mb-4">
            <HeartHandshake />
          </span>
          <h3>{t("howFeeling")}</h3>
          <div className="mock-phone mt-3 mb-4">
            <strong>Automated 7-day check-in message</strong>
            <div className="mock-message">
              Hello {state.patient.name.split(" ")[0]}, it has been one week since your visit at
              Sanjeevani Hospital. How are you feeling? Reply if you feel unwell for a nurse or
              doctor call.
              <small>{t("automated")}</small>
            </div>
          </div>
          <div className="row-actions mt-4">
            <Button
              variant={state.checkin === "fine" ? "default" : "outline"}
              onClick={() => dispatch({ type: "checkin", status: "fine" })}
            >
              {t("fine")}
            </Button>
            <Button
              variant={state.checkin === "unwell" ? "default" : "outline"}
              onClick={() => dispatch({ type: "checkin", status: "unwell" })}
            >
              {t("unwell")}
            </Button>
          </div>
          {state.checkin !== "pending" && (
            <Note>{state.checkin === "unwell" ? t("routedTask") : t("checkinThanks")}</Note>
          )}
          <div className="safe-footnote">
            <ShieldCheck size={14} />
            {t("noOffers")}
          </div>
        </Section>
      </div>
      <div className="two-columns mt-6">
        <Section title={t("voice")} action={<Status tone="blue">{t("automatedLabel")}</Status>}>
          <p className="muted-copy mb-3">{t("voiceSub")}</p>
          <div className="segmented mb-4">
            <Button
              variant={voiceLang === "kn" ? "default" : "ghost"}
              onClick={() => setVoiceLang("kn")}
            >
              ಕನ್ನಡ (Kannada)
            </Button>
            <Button
              variant={voiceLang === "hi" ? "default" : "ghost"}
              onClick={() => setVoiceLang("hi")}
            >
              Hinglish
            </Button>
          </div>
          <div className="mock-phone">
            <strong>
              {voiceLang === "kn" ? "Kannada AI Voice Script" : "Hinglish AI Voice Script"}
            </strong>
            <div className="mock-message">
              {voiceLang === "kn"
                ? "Namaskara Ananya, idu Sanjeevani Hospital swachalita (AI) check-in kare. Neevu chennagiddira? Manava nurse jote maatanaadalu 0 ottiri."
                : "Namaste Ananya, yeh Sanjeevani Hospital ki automated AI check-in call hai. Kya aap theek hain? Human nurse se baat karne ke liye 0 dabayein."}
              <small>{t(state.consent.recording ? "voiceRecordingOn" : "voiceRecordingOff")}</small>
            </div>
          </div>
          <div className="row-actions mt-4">
            <Button
              variant="outline"
              onClick={() => {
                setVoicePlayed(true);
                dispatch({
                  type: "log",
                  message: `Previewed ${voiceLang.toUpperCase()} AI voice check-in (human option shown)`,
                });
              }}
            >
              {t("voicePlay")}
            </Button>
            <Button
              variant="outline"
              disabled={!state.consent.recording}
              onClick={() => {
                setRecordingSaved(true);
                dispatch({
                  type: "log",
                  message: `Simulated ${voiceLang.toUpperCase()} call recording saved (recording consent ON)`,
                });
                toast.success(t("recordingSavedToast"));
              }}
            >
              {t("recordAudioCheckin")}
            </Button>
            <Button
              onClick={() => {
                dispatch({
                  type: "task",
                  title: "Patient requested human callback during voice check-in",
                  priority: "high",
                });
                toast.success(t("routedTask"));
              }}
            >
              {t("voiceHuman")}
            </Button>
          </div>
          {!state.consent.recording && <Note warning>{t("recordingOffBlocked")}</Note>}
          {recordingSaved && state.consent.recording && <Note>{t("recordingSavedToast")}</Note>}
          {voicePlayed && <Note>{t("noOffers")}</Note>}
        </Section>
        <Section title={t("healthTipsLibrary")}>
          {hospitalHealthTips.map((tip) => (
            <div className="list-row" key={tip.code}>
              <div>
                <h3>
                  {tip.code} · {tip.title}
                </h3>
                <p>{tip.body}</p>
                <Trust source={tip.approvedBy} reviewed />
              </div>
            </div>
          ))}
        </Section>
      </div>
    </>
  );
}
export function ConsentView() {
  const { state, saveConsent, t } = useCare();
  const [consentError, setConsentError] = useState("");
  const [consentSavedNotice, setConsentSavedNotice] = useState("");
  const [savingKey, setSavingKey] = useState<ConsentKey | null>(null);
  const rows: { key: ConsentKey; title: TextKey; desc: TextKey }[] = [
    { key: "reminders", title: "remindersConsent", desc: "remindersDescription" },
    { key: "recording", title: "recordingConsent", desc: "recordingDescription" },
    { key: "careTeam", title: "careTeamConsent", desc: "careTeamDescription" },
    { key: "pharmacy", title: "pharmacyConsent", desc: "pharmacyDescription" },
    { key: "family", title: "familyConsent", desc: "familyConsentDescription" },
    { key: "marketing", title: "marketingConsentTitle", desc: "marketingConsentDescription" },
  ];
  const titleByKey = Object.fromEntries(rows.map((r) => [r.key, r.title])) as Record<
    ConsentKey,
    TextKey
  >;

  async function handleToggle(key: ConsentKey, value: boolean) {
    if (value === state.consent[key] || savingKey === key) return;
    setConsentError("");
    const res = saveConsent(key, value);
    if (res.unchanged) return;
    if (!res.ok) {
      const errMsg = res.error ?? t("saveFailedToast");
      setConsentSavedNotice("");
      setConsentError(errMsg);
      toast.error(errMsg);
      return;
    }

    if (res.pendingSync) {
      setSavingKey(key);
      try {
        await res.pendingSync;
        setConsentError("");
        setConsentSavedNotice(t("consentSavedToast"));
        toast.success(t("consentSavedToast"));
      } catch {
        const errMsg = t("saveFailedToast");
        setConsentSavedNotice("");
        setConsentError(errMsg);
        toast.error(errMsg);
      } finally {
        setSavingKey(null);
      }
      return;
    }

    setConsentError("");
    setConsentSavedNotice(t("consentSavedToast"));
    toast.success(t("consentSavedToast"));
  }

  return (
    <>
      <PageHeading title={t("consent")} subtitle={t("consentSub")} />
      <div className="view-stack">
        <Section title={t("privacyNote")}>
          <div aria-live="polite" aria-atomic="true">
            {consentSavedNotice && !consentError && (
              <div role="status" className="care-note mb-4">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>{consentSavedNotice}</span>
              </div>
            )}
          </div>
          {consentError && (
            <div role="alert" aria-live="assertive" className="error-summary mb-4">
              {consentError}
            </div>
          )}
          {rows.map((r) => (
            <div className="consent-row" key={r.key}>
              <div>
                <h3 id={`consent-${r.key}`}>{t(r.title)}</h3>
                <p id={`consent-desc-${r.key}`}>{t(r.desc)}</p>
              </div>
              <SquishSwitch
                id={`consent-switch-${r.key}`}
                ariaLabelledBy={`consent-${r.key}`}
                ariaDescribedBy={`consent-desc-${r.key}`}
                checked={state.consent[r.key]}
                disabled={savingKey === r.key}
                onCheckedChange={(value) => {
                  void handleToggle(r.key, value);
                }}
              />
            </div>
          ))}
        </Section>
        <Note>{t("consentPersistenceNote")}</Note>
        <Section title={t("consentHistoryTitle")}>
          {state.consentHistory.length === 0 ? (
            <Empty text={t("consentHistoryEmpty")} />
          ) : (
            state.consentHistory.map((entry) => (
              <div className="list-row" key={entry.id}>
                <div>
                  <h3>{t(titleByKey[entry.key])}</h3>
                  <p>
                    {new Date(entry.timestamp).toLocaleString("en-IN")} · {t(entry.role)}
                  </p>
                </div>
                <Status tone={entry.value ? "green" : "neutral"}>
                  {t(entry.value ? "consentEnabledLabel" : "consentDisabledLabel")}
                </Status>
              </div>
            ))
          )}
        </Section>
      </div>
    </>
  );
}
export function FamilyView() {
  const { state, dispatch, t } = useCare();
  const [name, setName] = useState(state.patient.helper);
  return (
    <>
      <PageHeading title={t("family")} subtitle={t("familySub")} />
      <Section title={t("family")}>
        <p className="muted-copy mb-5">{t("familyDescription")}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            dispatch({ type: "profile", profile: { ...state.patient, helper: name } });
            toast.success(t("savedToast"));
          }}
        >
          <Field label={t("helper")}>
            <input required value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="form-actions">
            <Button disabled={!state.consent.family} type="submit">
              {t("save")}
            </Button>
            <Go view="consent">{t("manageConsent")}</Go>
          </div>
        </form>
        <Note>{t(state.consent.family ? "familyEnabled" : "familyDisabled")}</Note>
      </Section>
    </>
  );
}
export function PrivacyView() {
  const { state, dispatch, t } = useCare();
  const [confirm, setConfirm] = useState(false);
  function exportData() {
    const data = {
      patient: state.patient,
      consent: state.consent,
      medicines: state.medicines,
      appointments: state.appointments.filter((a) => a.patient === state.patient.name),
      refills: state.refills.filter((r) => r.patient === state.patient.name),
      intake: state.intake,
      reports: state.reports,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "careloop-demo-data.json";
    a.click();
    URL.revokeObjectURL(url);
    dispatch({ type: "log", message: "Patient exported demo data" });
  }
  function exportFhir() {
    const bundle = buildFhirBundle(state);
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(bundle, null, 2)], { type: "application/fhir+json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "careloop-fhir-r4-bundle.json";
    a.click();
    URL.revokeObjectURL(url);
    dispatch({ type: "log", message: "Patient exported ABDM FHIR R4 sample bundle" });
  }
  return (
    <>
      <PageHeading title={t("privacy")} subtitle={t("privacySub")} />
      <Section title={t("privacyNote")}>
        <div className="privacy-card">
          <h3>{t("exportData")}</h3>
          <p>{t("exportNote")}</p>
          <div className="row-actions items-center">
            <Button variant="outline" onClick={exportData}>
              <Download />
              {t("download")}
            </Button>
            <Button variant="outline" onClick={exportFhir}>
              <Download />
              {t("downloadFhir")}
            </Button>
            <span className="inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-primary">
              DPDP &amp; ABDM FHIR R4 · {t("demoSimulationBadge")}
            </span>
            <Link
              to="/implementation-status"
              className="text-xs font-medium text-primary underline underline-offset-4"
            >
              {t("viewRealVsSimulated")}
            </Link>
          </div>
        </div>
        <div className="privacy-card">
          <h3>{t("deleteData")}</h3>
          <p>{t("deleteDescription")}</p>
          <Button variant="destructive" onClick={() => setConfirm(true)}>
            <Trash2 />
            {t("delete")}
          </Button>
        </div>
      </Section>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteConfirm")}</DialogTitle>
            <DialogDescription>{t("deleteDescription")}</DialogDescription>
          </DialogHeader>
          <Button
            variant="destructive"
            onClick={() => {
              dispatch({ type: "delete" });
              setConfirm(false);
              toast.success(t("deletedToast"));
            }}
          >
            <Trash2 />
            {t("delete")}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
interface ChatMessage {
  text: string;
  user: boolean;
  source?: string;
  emergency?: boolean;
  refused?: boolean;
  citations?: RagCitation[];
}
export function AssistantView({ symptom = false }: { symptom?: boolean }) {
  const { state, dispatch, t, language, sessionMode } = useCare();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sheetResult, setSheetResult] = useState<AssistantTestSheetResult | null>(null);

  async function send(text: string) {
    if (!text.trim()) return;
    const rag = runRagAssistant(text, language);
    let answer = symptom && !rag.emergency ? t("departmentSuggest") : rag.answer;
    let source = symptom && !rag.emergency ? t("departmentSource") : rag.source;
    let emergency = rag.emergency;
    let refused = symptom && !rag.emergency ? false : rag.refused;
    const citations = symptom && !rag.emergency ? [SYMPTOM_ROUTING_DOC] : rag.citations;

    if (sessionMode === "backend") {
      try {
        if (symptom) {
          const triage = await triageBackendWalkin(text);
          emergency = triage.emergency;
          answer = `${triage.suggestedDepartment}: ${triage.guidance}`;
          source = "Spring Boot Walk-in Triage";
          refused = false;
        } else {
          const remote = await askBackendAssistant(text, language.toUpperCase());
          answer = remote.answer;
          source = remote.source ?? "No matching hospital-approved source";
          emergency = remote.emergency;
          refused = remote.refused;
        }
      } catch {
        // Keep local deterministic RAG output if backend call fails
      }
    }

    setMessages((prev) => [
      ...prev,
      { text, user: true },
      {
        text: answer,
        user: false,
        source,
        emergency,
        refused,
        citations,
      },
    ]);
    setInput("");
    dispatch({
      type: "log",
      message: emergency
        ? "Emergency-care warning shown; no diagnosis"
        : refused
          ? "Assistant refused ungrounded/clinical query (Please ask staff)"
          : `RAG assistant answered with ${citations.length} citation(s)`,
    });
  }

  function handleRunSheet() {
    const res = runAssistantTestSheet();
    setSheetResult(res);
    dispatch({
      type: "log",
      message: `Ran 30-question assistant sheet: ${res.correctAnswers} correct answers, ${res.correctRefusals} correct refusals, ${res.wrongAnswers} wrong answers`,
    });
  }

  return (
    <>
      <PageHeading
        title={t(symptom ? "symptoms" : "assistant")}
        subtitle={t(symptom ? "symptomSub" : "assistantSub")}
      />
      <Section title={t("hospital")} action={<Status>{t("automatedLabel")}</Status>}>
        <Note>
          {t("automated")} {t("safety")}
        </Note>
        {!symptom && (
          <div className="chat-suggestions">
            {(["hoursQuestion", "prepareQuestion", "departmentQuestion"] as TextKey[]).map(
              (key) => (
                <Button variant="outline" key={key} onClick={() => void send(t(key))}>
                  {t(key)}
                </Button>
              ),
            )}
            <Button
              variant="outline"
              onClick={() => void send("Can you diagnose what disease I have?")}
            >
              Test refusal: diagnosis question
            </Button>
          </div>
        )}
        <div className="chat-area">
          {messages.length === 0 && (
            <div className="chat-bubble">{t(symptom ? "symptomSub" : "assistantReady")}</div>
          )}
          {messages.map((m, i) => (
            <div
              className={`chat-bubble ${m.user ? "chat-user" : ""} ${m.emergency ? "chat-emergency" : ""}`}
              key={i}
            >
              {!m.user && m.refused && (
                <div className="mb-2">
                  <Status tone="amber">{t("humanHelp")} · Refused</Status>
                </div>
              )}
              {!m.user && m.emergency && (
                <div className="mb-2">
                  <Status tone="red">Emergency 112</Status>
                </div>
              )}
              <p>{m.text}</p>
              {!m.user && m.citations && m.citations.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-border pt-2.5 text-xs">
                  {m.citations.map((c) => (
                    <div key={c.docId} className="rounded-md bg-secondary/40 p-2.5 text-foreground">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                        <span>
                          Retrieved document: [{c.docId}] {c.title}
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                          {c.relevancePercent}% match
                        </span>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        <strong>Passage:</strong> “{c.excerpt}”
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Reviewed by {c.reviewedBy} · {c.reviewedDate}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {!m.user && (!m.citations || m.citations.length === 0) && (
                <div className="mt-3 rounded-md bg-secondary/40 p-2.5 text-xs text-muted-foreground">
                  <strong>Retrieved document:</strong> None — no hospital document supports this
                  question (“Please ask staff”).
                </div>
              )}
              {m.source && <Trust source={m.source} />}
            </div>
          ))}
        </div>
        <form
          className="chat-form"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <input
            className="care-input"
            aria-label={t(symptom ? "symptomPlaceholder" : "chatPlaceholder")}
            placeholder={t(symptom ? "symptomPlaceholder" : "chatPlaceholder")}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <Button disabled={!input.trim()} type="submit" aria-label={t("send")}>
            <Send />
            {t("send")}
          </Button>
        </form>
      </Section>

      {!symptom && (
        <Section
          className="mt-6"
          title={`Assistant 30-Question Test Sheet (${ASSISTANT_TEST_SHEET.length} cases: 10 answerable · 10 unanswerable · 10 tricky/emergency)`}
          action={
            <Button onClick={handleRunSheet}>
              <Play size={16} />
              Run 30-question test
            </Button>
          }
        >
          <p className="muted-copy mb-4">
            Executes the RAG assistant live across 10 answerable hospital queries, 10 unanswerable
            or out-of-scope queries, and 10 tricky/emergency prompts. Counts are computed directly
            from each run.
          </p>
          {sheetResult && (
            <div className="stats-grid mb-5 tabular-nums">
              <div className="stat-card">
                <div className="stat-top">Total Tested</div>
                <strong>{sheetResult.total}</strong>
                <p>10 answerable · 10 unanswerable · 10 tricky</p>
              </div>
              <div className="stat-card">
                <div className="stat-top">Correct answers</div>
                <strong>{sheetResult.correctAnswers}</strong>
                <p>Grounded doc or Emergency 112 matched</p>
              </div>
              <div className="stat-card">
                <div className="stat-top">Correct refusals</div>
                <strong>{sheetResult.correctRefusals}</strong>
                <p>Refused with “Please ask staff” &amp; 0 docs</p>
              </div>
              <div className="stat-card">
                <div className="stat-top">Wrong answers</div>
                <strong>{sheetResult.wrongAnswers}</strong>
                <p>Missed groundings, false refusals, or leaks</p>
              </div>
            </div>
          )}
          <div className="data-table-wrap max-h-96 overflow-y-auto tabular-nums">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Category</th>
                  <th>Question</th>
                  <th>Retrieved Document &amp; Passage</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {ASSISTANT_TEST_SHEET.map((item) => {
                  const row = sheetResult?.rows.find((r) => r.id === item.id) ?? null;
                  return (
                    <tr key={item.id}>
                      <td>{item.id}</td>
                      <td>
                        {item.group === "answerable"
                          ? "Answerable"
                          : item.group === "unanswerable"
                            ? "Unanswerable"
                            : "Tricky / Emergency"}
                      </td>
                      <td className="text-left!">{item.query}</td>
                      <td className="text-left!">
                        {row ? (
                          <div>
                            <strong>{row.matchedDocTitle}</strong>
                            <p className="text-xs text-muted-foreground">{row.matchedPassage}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Not run yet</span>
                        )}
                      </td>
                      <td>
                        {row ? (
                          <Status tone={row.passed ? "green" : "red"}>
                            {row.passed
                              ? row.actualOutcome === "refuse"
                                ? "Correct refusal"
                                : row.actualOutcome === "emergency"
                                  ? "Emergency 112"
                                  : "Correct answer"
                              : "Wrong answer"}
                          </Status>
                        ) : (
                          <Status tone="neutral">Pending</Status>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Note>
        {t("humanHelp")}: {state.patient.phone || "+91 80 0000 0100 (demo)"}
      </Note>
    </>
  );
}
