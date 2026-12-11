import { useState, type FormEvent } from "react";
import {
  Search,
  FileText,
  ShieldAlert,
  Check,
  Pencil,
  X,
  Pill,
  MapPin,
  Package,
  Stethoscope,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
  formatLocalIsoDate,
  formatRelativeDisplayDate,
  isPastIsoDate,
  emergencyWords,
  checkBriefFaithfulness,
  type Medicine,
  type Refill,
} from "@/lib/careloop/data";
import type { TextKey } from "@/lib/careloop/translations";
import { PageHeading, Section, Status, Empty, Field, Note, Trust, Go, Avatar } from "./shared";
export function PatientsView() {
  const { state, t, language } = useCare();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");
  const appts = state.appointments.filter(
    (a) => a.status === "confirmed" && a.patient.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeading title={t("patients")} subtitle={t("patientListSub")} />
      <div className="two-columns">
        <Section title={t("todayPatients")}>
          <div className="filter-row">
            <Search size={16} />
            <input
              className="care-input"
              placeholder={t("search")}
              aria-label={t("search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {appts.length === 0 ? (
            <Empty text={t("noResults")} />
          ) : (
            appts.map((a) => (
              <div className="list-row" key={a.id}>
                <Avatar
                  initials={a.patient
                    .split(" ")
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)}
                />
                <div>
                  <h3>{a.patient}</h3>
                  <p>
                    {a.slot} · {doctors.find((d) => d.id === a.doctorId)?.department}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setSelected(a.patient)}>
                  {t("viewTimeline")}
                </Button>
              </div>
            ))
          )}
        </Section>
        <Section title={t("timeline")}>
          {selected ? (
            <>
              <h3 className="mb-5">{selected}</h3>
              <div className="timeline-item">
                <h3>
                  {formatRelativeDisplayDate(-7, "medium", language)} · {t("doctorName")}
                </h3>
                <p>{t("note")}</p>
              </div>
              <div className="timeline-item">
                <h3>{t("prescription")}</h3>
                <p>
                  {selected === state.patient.name
                    ? state.medicines
                        .filter((m) => m.active)
                        .map((m) => `${m.name} ${m.dose}`)
                        .join(", ")
                    : t("mockRecord")}
                </p>
              </div>
              <div className="timeline-item">
                <h3>{t("intake")}</h3>
                <p>
                  {selected === state.patient.name && state.consent.careTeam
                    ? state.intake["complaint"] || t("draftEmpty")
                    : t("noConsent")}
                </p>
              </div>
              {selected === state.patient.name && (
                <>
                  <div className="timeline-item">
                    <h3>
                      {t("allergies")} · {t("conditions")}
                    </h3>
                    <p>
                      {state.patient.allergies || t("notReported")} ·{" "}
                      {state.patient.conditions || t("notReported")}
                    </p>
                  </div>
                  <div className="timeline-item">
                    <h3>{t("followupVisit")}</h3>
                    <p>{state.followup}</p>
                  </div>
                  <Go view="brief">{t("brief")}</Go>
                </>
              )}
            </>
          ) : (
            <Empty text={t("selectPatient")} />
          )}
        </Section>
      </div>
    </>
  );
}
export function BriefView() {
  const { state, dispatch, t } = useCare();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(state.briefText);
  const [briefError, setBriefError] = useState("");
  const [raw, setRaw] = useState(false);
  const complaint = state.intake["complaint"];
  const faithfulness = checkBriefFaithfulness(state);
  const lines = [
    { text: `${t("complaint")}: ${complaint || t("draftEmpty")}`, source: t("rawIntake") },
    {
      text: `${t("currentMedicines")}: ${state.medicines
        .filter((m) => m.active && m.system === "Allopathy")
        .map((m) => `${m.name} ${m.dose}`)
        .join(", ")}`,
      source: t("medicineRecord"),
    },
    {
      text: `${t("allergies")}: ${state.patient.allergies || t("notReported")}`,
      source: t("patientProfile"),
    },
    {
      text: `${t("redFlags")}: ${complaint && emergencyWords.test(complaint) ? t("emergency") : t("noRedFlagAssessment")}`,
      source: t("rawIntake"),
    },
    {
      text: `${t("recentChanges")}: ${state.intake["recentChanges"] || t("notReported")}`,
      source: t("rawIntake"),
    },
  ];
  const rawLabelMap: Record<string, TextKey> = {
    callbackPhone: "intakePhoneLabel",
    notificationEmail: "intakeEmailLabel",
    preferredVisitDate: "intakeDateLabel",
  };
  const statusTone =
    state.brief === "pending" ? "amber" : state.brief === "rejected" ? "red" : "green";

  function handleAcceptBrief() {
    const nextText = editing ? text.trim() : state.briefText.trim();
    if (!nextText) {
      setBriefError(t("briefEmptyError"));
      toast.error(t("briefEmptyError"));
      document.getElementById("brief-edit-textarea")?.focus();
      return;
    }
    setBriefError("");
    dispatch({ type: "brief", status: "accepted", text: nextText });
    setText(nextText);
    setEditing(false);
    toast.success(t("briefAcceptedToast"));
  }

  function handleEditOrSave() {
    if (!editing) {
      setText(state.briefText);
      setBriefError("");
      setEditing(true);
      return;
    }
    const nextText = text.trim();
    if (!nextText) {
      setBriefError(t("briefEmptyError"));
      toast.error(t("briefEmptyError"));
      document.getElementById("brief-edit-textarea")?.focus();
      return;
    }
    setBriefError("");
    dispatch({ type: "brief", status: "edited", text: nextText });
    setText(nextText);
    setEditing(false);
    toast.success(t("briefEditedToast"));
  }

  function handleRejectBrief() {
    setBriefError("");
    dispatch({ type: "brief", status: "rejected", text: state.briefText });
    setText(state.briefText);
    setEditing(false);
    toast.info(t("briefRejectedToast"));
  }

  return (
    <>
      <PageHeading
        title={t("brief")}
        subtitle={t("briefSub")}
        action={<Status tone={statusTone}>{state.brief}</Status>}
      />
      <Section
        title={state.patient.name}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Status tone={faithfulness.intakeSubmitted ? "green" : "amber"}>
              Faithfulness: {faithfulness.linkedCount}/{faithfulness.totalLines} source-linked ·{" "}
              {faithfulness.inventedFacts} invented facts
            </Status>
            <Status>{t("allopathyProfile")}</Status>
          </div>
        }
      >
        {!state.consent.careTeam ? (
          <Note warning>{t("noConsent")}</Note>
        ) : (
          <>
            {lines.map((line, i) => (
              <div className="brief-line" key={i}>
                {line.text}
                <Trust
                  source={line.source}
                  reviewed={state.brief === "accepted" || state.brief === "edited"}
                />
              </div>
            ))}
            <Button variant="link" onClick={() => setRaw(!raw)}>
              <FileText />
              {t("rawAnswers")}
            </Button>
            {raw && (
              <div className="mt-4">
                {Object.keys(state.intake).length === 0 ? (
                  <Note>{t("draftEmpty")}</Note>
                ) : (
                  Object.entries(state.intake).map(([key, value]) => {
                    const mappedKey = rawLabelMap[key] ?? (key as TextKey);
                    return (
                      <div className="list-row" key={key}>
                        <div>
                          <strong>{t(mappedKey)}</strong>
                          <p>{value}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
            <div className="mt-5">
              {editing ? (
                <Field label={t("editDraft")}>
                  <textarea
                    id="brief-edit-textarea"
                    aria-invalid={Boolean(briefError)}
                    aria-describedby={briefError ? "brief-edit-error" : undefined}
                    value={text}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setText(nextVal);
                      if (briefError && nextVal.trim().length > 0) {
                        setBriefError("");
                      }
                    }}
                  />
                  {briefError && (
                    <p
                      id="brief-edit-error"
                      role="alert"
                      aria-live="assertive"
                      className="field-error mt-2"
                    >
                      {briefError}
                    </p>
                  )}
                </Field>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="muted-copy">{state.briefText}</p>
                  {state.brief !== "pending" && <Status tone={statusTone}>{state.brief}</Status>}
                </div>
              )}
              {briefError && !editing && (
                <p
                  id="brief-edit-error"
                  role="alert"
                  aria-live="assertive"
                  className="field-error mt-2"
                >
                  {briefError}
                </p>
              )}
            </div>
            {state.brief !== "pending" && !editing && (
              <div role="status" aria-live="polite" className="care-note mt-4 mb-0">
                <Check size={16} aria-hidden="true" />
                <span>
                  {state.brief === "accepted"
                    ? t("briefAcceptedToast")
                    : state.brief === "edited"
                      ? t("briefEditedToast")
                      : t("briefRejectedToast")}
                </span>
              </div>
            )}
            <div className="form-actions">
              <Button type="button" onClick={handleAcceptBrief}>
                <Check />
                {t("acceptDraft")}
              </Button>
              <Button type="button" variant="outline" onClick={handleEditOrSave}>
                <Pencil />
                {t(editing ? "save" : "editDraft")}
              </Button>
              <Button type="button" variant="ghost" onClick={handleRejectBrief}>
                <X />
                {t("rejectDraft")}
              </Button>
              <Go view="prescribe">{t("prescribe")}</Go>
            </div>
          </>
        )}
      </Section>
      <Note>{t("safety")}</Note>
    </>
  );
}
export function InteractionAlerts() {
  const { t } = useCare();
  return (
    <>
      {(["severe", "moderate", "minor", "unknown"] as const).map((tier) => (
        <div className={`alert-tier ${tier}`} key={tier}>
          <Status
            tone={
              tier === "severe"
                ? "red"
                : tier === "moderate"
                  ? "amber"
                  : tier === "minor"
                    ? "blue"
                    : "neutral"
            }
          >
            {t(tier)}
          </Status>
          <p>{t(`${tier}Alert` as TextKey)}</p>
        </div>
      ))}
    </>
  );
}
export function PrescribeView() {
  const { state, dispatch, t } = useCare();
  const todayIso = formatLocalIsoDate(0);
  const [rxSystem, setRxSystem] = useState<"Allopathy" | "Ayurveda">("Allopathy");
  const [drug, setDrug] = useState("Metformin");
  const [dose, setDose] = useState("");
  const [frequency, setFrequency] = useState("Twice daily");
  const [duration, setDuration] = useState("");
  const [instructions, setInstructions] = useState("");
  const [refill, setRefill] = useState(false);
  const [date, setDate] = useState(() => formatLocalIsoDate(7));
  const [dateError, setDateError] = useState("");
  const [type, setType] = useState("In person");
  const systemBlocked = rxSystem !== "Allopathy";
  const allergyText = (state.patient.allergies || "").trim();
  const isDrugEmpty = !drug.trim();
  const severe = drug === "Amoxicillin" && /penicillin|amoxi/i.test(allergyText);
  const isAllergyUnknown =
    !allergyText ||
    allergyText.toLowerCase().includes("not reported") ||
    allergyText.toLowerCase() === "unknown";

  function submit(e: FormEvent) {
    e.preventDefault();
    if (severe || systemBlocked || isDrugEmpty) {
      if (severe) {
        toast.error(t("severeAlert"));
      }
      return;
    }
    if (!date || isPastIsoDate(date)) {
      setDateError(t("pastDateBlocked"));
      toast.error(t("pastDateBlocked"));
      document.getElementById("rx-followup-date")?.focus();
      return;
    }
    setDateError("");
    const medicine: Medicine = {
      id: crypto.randomUUID(),
      name: drug,
      dose,
      frequency,
      timing: instructions,
      duration,
      system: "Allopathy",
      active: true,
      refill,
      status: "pending",
      misses: 0,
    };
    dispatch({ type: "prescribe", medicine, followup: `${date} · ${type}` });
    toast.success(t("prescriptionIssued"));
  }
  return (
    <>
      <PageHeading
        title={t("prescribe")}
        subtitle={t("prescribeSub")}
        action={<Status>{t("allopathyProfile")}</Status>}
      />
      <div className="two-columns">
        <Section title={state.patient.name}>
          <form onSubmit={submit}>
            <div className="form-grid">
              <Field label={t("system")}>
                <select
                  value={rxSystem}
                  onChange={(e) => setRxSystem(e.target.value as "Allopathy" | "Ayurveda")}
                >
                  <option value="Allopathy">Allopathy (Dr. Meera allowed)</option>
                  <option value="Ayurveda">Ayurveda (Blocked for Allopathy profile)</option>
                </select>
              </Field>
              <Field label={t("drug")}>
                <select value={drug} onChange={(e) => setDrug(e.target.value)}>
                  {["Metformin", "Vitamin D3", "Amlodipine", "Amoxicillin"].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </Field>
              <Field label={t("dose")}>
                <input
                  value={dose}
                  required
                  placeholder={t("dosePlaceholder")}
                  onChange={(e) => setDose(e.target.value)}
                />
              </Field>
              <Field label={t("frequency")}>
                <select value={frequency} onChange={(e) => setFrequency(e.target.value)}>
                  <option value="Once daily">{t("onceDaily")}</option>
                  <option value="Twice daily">{t("twiceDaily")}</option>
                  <option value="Once a week">{t("onceWeekly")}</option>
                </select>
              </Field>
              <Field label={t("durationLabel")}>
                <input
                  required
                  value={duration}
                  placeholder={t("durationPlaceholder")}
                  onChange={(e) => setDuration(e.target.value)}
                />
              </Field>
              <Field label={t("date")}>
                <input
                  id="rx-followup-date"
                  required
                  aria-required="true"
                  type="date"
                  min={todayIso}
                  aria-invalid={Boolean(dateError)}
                  aria-describedby={dateError ? "rx-date-error" : undefined}
                  value={date}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setDate(nextDate);
                    if (dateError && nextDate && !isPastIsoDate(nextDate)) {
                      setDateError("");
                    }
                  }}
                />
                {dateError && (
                  <span id="rx-date-error" role="alert" className="field-error">
                    {dateError}
                  </span>
                )}
              </Field>
              <Field label={t("followupType")}>
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="In person">{t("inPerson")}</option>
                  <option value="Teleconsult">{t("tele")}</option>
                </select>
              </Field>
            </div>
            <div className="mt-5">
              <Field label={t("instructions")}>
                <textarea
                  required
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                />
              </Field>
            </div>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={refill}
                onChange={(e) => setRefill(e.target.checked)}
              />
              {t("refillAllowed")}
            </label>
            {severe && (
              <div
                role="alert"
                className="alert-tier severe p-3 rounded-md my-3 bg-destructive/10 text-destructive border border-destructive/20 text-sm"
              >
                <strong>CRITICAL SAFETY BLOCK:</strong> Patient has recorded Penicillin allergy (
                {state.patient.allergies}). Prescribing Amoxicillin is blocked for patient safety.
              </div>
            )}
            {isAllergyUnknown && (
              <div
                role="status"
                className="care-note my-3 text-amber-700 bg-amber-50 border border-amber-200 dark:text-amber-200 dark:bg-amber-950/55 dark:border-amber-700/50 p-2.5 rounded text-xs"
              >
                <strong>Allergy information unverified:</strong> Patient allergy history is not
                documented. Clinician must verify allergy status before prescribing.
              </div>
            )}
            <Note warning={severe || systemBlocked}>
              {systemBlocked ? t("systemBlockedNote") : severe ? t("severeAlert") : t("ownSystem")}
            </Note>
            <Button type="submit" disabled={severe || systemBlocked || isDrugEmpty}>
              <Stethoscope />
              {t("issuePrescription")}
            </Button>
          </form>
        </Section>
        <Section title={t("interactionAlerts")}>
          <InteractionAlerts />
          <Trust source={t("mockInteractionSource")} />
        </Section>
      </div>
    </>
  );
}
export function RefillsView() {
  const { state, dispatch, t } = useCare();
  const [dialog, setDialog] = useState<{ refill: Refill; mode: "reject" | "edit" } | null>(null);
  const [reason, setReason] = useState("");
  const [editDose, setEditDose] = useState("");
  const pharmacist = state.role === "pharmacist";
  const refills = state.refills.filter((r) =>
    pharmacist
      ? ["pharmacy review", "ask doctor", "approved", "rejected"].includes(r.status)
      : true,
  );
  return (
    <>
      <PageHeading title={t("refills")} subtitle={t("refillQueueSub")} />
      {pharmacist && !state.consent.pharmacy ? (
        <Note warning>{t("noConsent")}</Note>
      ) : (
        <div className="view-stack">
          <Section title={t("refills")}>
            {refills.length === 0 ? (
              <Empty />
            ) : (
              refills.map((r) => {
                const m = state.medicines.find((m) => m.id === r.medicineId);
                const actionable = pharmacist
                  ? r.status === "pharmacy review"
                  : r.status === "doctor review" || r.status === "ask doctor";
                return (
                  <div className="list-row" key={r.id}>
                    <span className="medicine-icon">
                      <Pill size={20} />
                    </span>
                    <div>
                      <h3>
                        {r.patient} · {m?.name}
                      </h3>
                      <p>
                        {m?.dose} · {m?.frequency} · {t("validity")}
                      </p>
                      <p>
                        {t("remaining")}: {r.quantity} · {t(r.stock ? "stock" : "noStock")}
                        {r.preferredPharmacy ? ` · ${r.preferredPharmacy}` : ""}
                      </p>
                      {r.reason && <p>{r.reason}</p>}
                    </div>
                    <Status
                      tone={
                        r.status === "approved"
                          ? "green"
                          : r.status === "rejected"
                            ? "red"
                            : "amber"
                      }
                    >
                      {r.status}
                    </Status>
                    {pharmacist && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => dispatch({ type: "stockToggle", id: r.id })}
                      >
                        {t("toggleStock")}
                      </Button>
                    )}
                    {actionable && (
                      <div className="row-actions">
                        <Button
                          disabled={!m?.active || !m.refill || (pharmacist && !r.stock)}
                          onClick={() => {
                            dispatch({
                              type: "refillStatus",
                              id: r.id,
                              status: pharmacist ? "approved" : "pharmacy review",
                              reason: "Reviewed by human demo clinician",
                            });
                            toast.success(t("savedToast"));
                          }}
                        >
                          {t("approve")}
                        </Button>
                        {pharmacist ? (
                          <Button
                            variant="outline"
                            onClick={() =>
                              dispatch({
                                type: "refillStatus",
                                id: r.id,
                                status: "ask doctor",
                                reason: "Please review the mock interaction alert",
                              })
                            }
                          >
                            {t("askDoctor")}
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            onClick={() => {
                              setDialog({ refill: r, mode: "edit" });
                              setReason("");
                              setEditDose(m?.dose ?? "");
                            }}
                          >
                            {t("edit")}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setDialog({ refill: r, mode: "reject" });
                            setReason("");
                          }}
                        >
                          {t("reject")}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <Note>{t("humanReview")}</Note>
          </Section>
          <Section title={t("interactionAlerts")}>
            <InteractionAlerts />
            <Trust source={t("mockInteractionSource")} />
          </Section>
        </div>
      )}
      <Dialog open={dialog !== null} onOpenChange={() => setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t(dialog?.mode === "edit" ? "edit" : "reject")} {t("refillRequest")}
            </DialogTitle>
            <DialogDescription>{t("humanReview")}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!dialog) return;
              if (dialog.mode === "edit")
                dispatch({ type: "refillEdit", id: dialog.refill.id, dose: editDose, reason });
              else
                dispatch({
                  type: "refillStatus",
                  id: dialog.refill.id,
                  status: "rejected",
                  reason,
                });
              setDialog(null);
              toast.success(t("savedToast"));
            }}
            className="view-stack"
          >
            {dialog?.mode === "edit" && (
              <Field label={t("dose")}>
                <input required value={editDose} onChange={(e) => setEditDose(e.target.value)} />
              </Field>
            )}
            <Field label={t("reason")}>
              <textarea required value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <Button type="submit">{t("submit")}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
export function CrossSystemView() {
  const { state, t } = useCare();
  const otherMeds = state.medicines.filter((m) => m.active && m.system === "Ayurveda");
  return (
    <>
      <PageHeading title={t("cross-system")} subtitle={t("crossSub")} />
      <Section title={t("otherSystem")}>
        {!state.consent.careTeam ? (
          <Note warning>{t("noConsent")}</Note>
        ) : otherMeds.length === 0 ? (
          <Empty text={t("noCrossSystemMeds")} />
        ) : (
          <>
            {otherMeds.map((m) => (
              <div className="list-row" key={m.id}>
                <div>
                  <h3>
                    {m.name} · {m.dose}
                  </h3>
                  <p>
                    {m.timing} · {m.duration}
                  </p>
                  <p>
                    {doctors[2]?.name} · {m.system}
                  </p>
                </div>
                <Status tone="amber">{t("unknown")}</Status>
              </div>
            ))}
            <Note warning>{t("unknownAlert")}</Note>
            <Trust source={t("medicineRecord")} />
          </>
        )}
      </Section>
    </>
  );
}
export function DispensingView() {
  const { state, dispatch, t } = useCare();
  const approved = state.refills.filter((r) => r.status === "approved");
  return (
    <>
      <PageHeading title={t("dispensing")} subtitle={t("dispensingSub")} />
      <Section title={t("dispensing")}>
        {!state.consent.pharmacy ? (
          <Note warning>{t("noConsent")}</Note>
        ) : approved.length === 0 ? (
          <Empty text={t("noApprovedRefills")} />
        ) : (
          approved.map((r) => (
            <div className="list-row" key={r.id}>
              <span className="icon-tile">
                <Package />
              </span>
              <div>
                <h3>
                  {r.patient} · {state.medicines.find((m) => m.id === r.medicineId)?.name}
                </h3>
                <p>{r.dispensing}</p>
                <p>{t(r.stock ? "stock" : "noStock")}</p>
              </div>
              <div className="row-actions">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => dispatch({ type: "stockToggle", id: r.id })}
                >
                  {t("toggleStock")}
                </Button>
                {(
                  [
                    { label: "ready", value: "Ready" },
                    { label: "picked", value: "Picked up" },
                    { label: "delivery", value: "Out for delivery" },
                  ] as const
                ).map((s) => (
                  <Button
                    key={s.value}
                    variant={r.dispensing === s.value ? "default" : "outline"}
                    disabled={!r.stock}
                    onClick={() => dispatch({ type: "dispense", id: r.id, status: s.value })}
                  >
                    {t(s.label)}
                  </Button>
                ))}
              </div>
            </div>
          ))
        )}
      </Section>
    </>
  );
}
export function PartnersView() {
  const { t } = useCare();
  return (
    <>
      <PageHeading title={t("partners")} subtitle={t("partnerSub")} />
      <Section title={t("partners")}>
        {(
          [
            ["pharmacy1", "pharmacyAddress1"],
            ["pharmacy2", "pharmacyAddress2"],
            ["pharmacy3", "pharmacyAddress3"],
          ] as const
        ).map(([name, address]) => (
          <div className="list-row" key={name}>
            <span className="icon-tile">
              <MapPin />
            </span>
            <div>
              <h3>{t(name)}</h3>
              <p>{t(address)}</p>
            </div>
            <Status>{t("stock")}</Status>
          </div>
        ))}
        <Note>{t("partnerSub")}</Note>
      </Section>
    </>
  );
}
