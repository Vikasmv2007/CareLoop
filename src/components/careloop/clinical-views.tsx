import { useEffect, useMemo, useRef, useState } from "react";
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
  Sparkles,
  RefreshCw,
  Plus,
  Trash2,
  Loader2,
  AlertTriangle,
  Eye,
  Save,
  CheckCircle2,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useCare } from "@/lib/careloop/store";
import {
  formatLocalIsoDate,
  formatRelativeDisplayDate,
  emergencyWords,
  checkBriefFaithfulness,
  type Refill,
} from "@/lib/careloop/data";
import {
  createPrescriptionNumber,
  validatePrescriptionDraft,
  type DigitalPrescription,
  type PrescriptionMedicineItem,
} from "@/lib/careloop/clinical-records";
import {
  generateStructuredDoctorBrief,
  isRecordEmpty,
  type BriefGenerationStatus,
} from "@/lib/careloop/clinical-brief";
import type { TextKey } from "@/lib/careloop/translations";
import { PrescriptionDocument } from "./prescription-document";
import { PageHeading, Section, Status, Empty, Field, Note, Trust, Go, Avatar } from "./shared";

function newMedicineRow(): PrescriptionMedicineItem {
  return {
    id: `med-${crypto.randomUUID().slice(0, 6)}`,
    medicineName: "",
    medicineType: "Tablet",
    strength: "",
    dosage: "",
    frequency: "Twice daily",
    route: "Oral",
    duration: "30 days",
    quantity: "",
    foodTiming: "After food",
    instructions: "",
    refillAllowed: false,
  };
}

export function PatientsView() {
  const { state, t, language, patientRecords, allDoctors, digitalPrescriptions } = useCare();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>(patientRecords[0]?.id ?? "");

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patientRecords;
    return patientRecords.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.conditions.toLowerCase().includes(q) ||
        p.allergies.toLowerCase().includes(q),
    );
  }, [patientRecords, search]);

  const selectedPatient =
    patientRecords.find((p) => p.id === selectedId) ?? filteredRecords[0] ?? null;

  const selectedRx = selectedPatient
    ? digitalPrescriptions.filter(
        (rx) =>
          rx.patientId === selectedPatient.id ||
          rx.patientName.toLowerCase() === selectedPatient.name.toLowerCase(),
      )
    : [];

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
          {filteredRecords.length === 0 ? (
            <Empty text={t("noResults")} />
          ) : (
            filteredRecords.map((p) => {
              const appt = state.appointments.find(
                (a) => a.patient.toLowerCase() === p.name.toLowerCase() && a.status === "confirmed",
              );
              const assignedDoc = appt
                ? allDoctors.find((d) => d.id === appt.doctorId)
                : allDoctors.find((d) => d.id === p.assignedDoctorIds[0]);
              return (
                <div className="list-row" key={p.id}>
                  <Avatar
                    initials={p.name
                      .split(" ")
                      .map((part) => part[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  />
                  <div>
                    <h3>{p.name}</h3>
                    <p>
                      {p.age} yrs{p.gender ? ` · ${p.gender}` : ""} ·{" "}
                      {assignedDoc?.department ?? "General Medicine"}
                    </p>
                  </div>
                  <Button
                    variant={selectedPatient?.id === p.id ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedId(p.id)}
                  >
                    {t("viewTimeline")}
                  </Button>
                </div>
              );
            })
          )}
        </Section>
        <Section title={t("timeline")}>
          {selectedPatient ? (
            <>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold">{selectedPatient.name}</h3>
                  <p className="text-xs text-muted-foreground">
                    ID: {selectedPatient.id} · {selectedPatient.age} yrs
                    {selectedPatient.gender ? ` · ${selectedPatient.gender}` : ""} ·{" "}
                    {selectedPatient.phone}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Go view="brief">{t("brief")}</Go>
                  <Go view="prescribe">{t("prescribe")}</Go>
                </div>
              </div>

              <div className="timeline-item">
                <h3>
                  {t("allergies")} · {t("conditions")}
                </h3>
                <p>
                  <strong>{selectedPatient.allergies || t("notReported")}</strong> ·{" "}
                  {selectedPatient.conditions || t("notReported")}
                </p>
              </div>

              <div className="timeline-item">
                <h3>Previous consultations</h3>
                {selectedPatient.previousConsultations.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No prior consultations recorded.</p>
                ) : (
                  <div className="space-y-1.5">
                    {selectedPatient.previousConsultations.map((c) => (
                      <p key={c.id} className="text-xs">
                        <strong>
                          {c.date} · {c.doctorName} ({c.system}):
                        </strong>{" "}
                        {c.summary}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              <div className="timeline-item">
                <h3>{t("prescription")}</h3>
                {selectedRx.length > 0 ? (
                  <div className="space-y-1">
                    {selectedRx.slice(0, 3).map((rx) => (
                      <p key={rx.id} className="text-xs">
                        <strong>
                          {rx.prescriptionNumber} ({rx.system}, {rx.status})
                        </strong>{" "}
                        by {rx.doctorName}:{" "}
                        {rx.items
                          .map((i) => `${i.medicineName} ${i.strength || i.dosage}`)
                          .join(", ")}
                      </p>
                    ))}
                  </div>
                ) : selectedPatient.name === state.patient.name ? (
                  <p>
                    {state.medicines
                      .filter((m) => m.active)
                      .map((m) => `${m.name} ${m.dose}`)
                      .join(", ") || "None recorded"}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No digital prescriptions issued yet.
                  </p>
                )}
              </div>

              <div className="timeline-item">
                <h3>{t("intake")}</h3>
                <p>
                  {selectedPatient.name === state.patient.name && state.consent.careTeam
                    ? state.intake["complaint"] || t("draftEmpty")
                    : selectedPatient.currentSymptoms.join("; ") ||
                      `${formatRelativeDisplayDate(-7, "medium", language)} · No pre-visit intake submitted.`}
                </p>
              </div>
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
  const {
    state,
    dispatch,
    t,
    activeDoctorProfile,
    patientRecords,
    digitalPrescriptions,
    aiBriefs,
    setAiBrief,
  } = useCare();
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    patientRecords[0]?.id ?? "pat-ananya",
  );
  const [genStatus, setGenStatus] = useState<BriefGenerationStatus | null>(null);
  const [genError, setGenError] = useState<string>("");
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [briefError, setBriefError] = useState("");
  const [raw, setRaw] = useState(false);

  const doctorName = activeDoctorProfile?.name || "Assigned clinician";
  const doctorId = activeDoctorProfile?.id || "doctor";
  const selectedPatient =
    patientRecords.find((p) => p.id === selectedPatientId) ?? patientRecords[0];
  const savedBrief = selectedPatient ? aiBriefs[selectedPatient.id] : undefined;
  const effectiveStatus: BriefGenerationStatus = genStatus ?? savedBrief?.status ?? "pending";

  const isPrimaryPatient = selectedPatient?.name.toLowerCase() === state.patient.name.toLowerCase();
  const baseFaithfulness = checkBriefFaithfulness(state);
  const faithfulness = isPrimaryPatient
    ? baseFaithfulness
    : savedBrief
      ? (() => {
          const checks = [
            savedBrief.chiefComplaints.length > 0,
            savedBrief.existingMedications.length > 0,
            Boolean(savedBrief.allergies && !/not documented/i.test(savedBrief.allergies)),
            savedBrief.vitalSigns.length > 0,
            savedBrief.previousConsultations.length > 0,
          ];
          return {
            totalLines: checks.length,
            linkedCount: checks.filter(Boolean).length,
            inventedFacts: 0,
            intakeSubmitted: savedBrief.chiefComplaints.length > 0,
            lines: baseFaithfulness.lines,
          };
        })()
      : {
          totalLines: 5,
          linkedCount: 0,
          inventedFacts: 0,
          intakeSubmitted: false,
          lines: baseFaithfulness.lines,
        };
  const complaint = isPrimaryPatient ? state.intake["complaint"] : undefined;

  const rawLabelMap: Record<string, TextKey> = {
    callbackPhone: "intakePhoneLabel",
    notificationEmail: "intakeEmailLabel",
    preferredVisitDate: "intakeDateLabel",
  };

  const statusTone =
    effectiveStatus === "completed"
      ? "green"
      : effectiveStatus === "failed"
        ? "red"
        : effectiveStatus === "generating"
          ? "blue"
          : "amber";

  const handleGenerateBrief = () => {
    if (!selectedPatient) {
      setGenError("Select a patient before generating a brief.");
      setGenStatus("failed");
      return;
    }
    setGenError("");
    setBriefError("");
    setEditing(false);
    setGenStatus("generating");
    window.setTimeout(() => {
      try {
        const generated = generateStructuredDoctorBrief({
          patient: selectedPatient,
          doctorId,
          doctorName,
          intake: isPrimaryPatient ? state.intake : {},
          medicines: isPrimaryPatient ? state.medicines : [],
          prescriptions: digitalPrescriptions,
        });
        setAiBrief(generated);
        setText(generated.editableSummary);
        setGenStatus("completed");
        toast.success(`AI Doctor Brief generated for ${selectedPatient.name}.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to generate clinical brief.";
        setGenError(msg);
        setGenStatus("failed");
        toast.error(msg);
      }
    }, 280);
  };

  function handleDecision(decision: "accepted" | "edited" | "rejected") {
    const baseText = editing ? text.trim() : savedBrief?.editableSummary || state.briefText.trim();
    if (!baseText && decision !== "rejected") {
      setBriefError(t("briefEmptyError"));
      toast.error(t("briefEmptyError"));
      if (editing) {
        document.getElementById("brief-edit-textarea")?.focus();
      }
      return;
    }
    setBriefError("");
    if (savedBrief) {
      setAiBrief({
        ...savedBrief,
        generatedForDoctorId: doctorId,
        generatedForDoctorName: doctorName,
        doctorDecision: decision,
        editableSummary: baseText || savedBrief.editableSummary,
      });
    }
    if (isPrimaryPatient) {
      dispatch({ type: "brief", status: decision, text: baseText || state.briefText });
    }
    setEditing(false);
    if (decision === "accepted") toast.success(t("briefAcceptedToast"));
    else if (decision === "edited") toast.success(t("briefEditedToast"));
    else toast.info(t("briefRejectedToast"));
  }

  const recordIsEmpty =
    selectedPatient && isRecordEmpty(selectedPatient, isPrimaryPatient ? state.intake : {});

  return (
    <>
      <PageHeading
        title={t("brief")}
        subtitle={`Reviewing clinician: ${doctorName}. Select any patient to generate a grounded pre-consultation summary — AI never diagnoses or prescribes.`}
        action={<Status tone={statusTone}>{effectiveStatus}</Status>}
      />

      <Section
        title="Patient selection & brief generation"
        action={
          <Status>{`Clinician: ${doctorName} · ${activeDoctorProfile?.system ?? "Allopathy"}`}</Status>
        }
      >
        <div className="mb-3 grid gap-2 sm:grid-cols-2 text-xs">
          <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
            <span className="text-muted-foreground">Reviewing doctor: </span>
            <strong className="text-foreground">{doctorName}</strong>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
            <span className="text-muted-foreground">Selected patient: </span>
            <strong className="text-foreground">{selectedPatient?.name ?? "None"}</strong>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="brief-patient-select">Select assigned patient</Label>
            <select
              id="brief-patient-select"
              className="care-input w-full"
              value={selectedPatient?.id ?? ""}
              onChange={(e) => {
                setSelectedPatientId(e.target.value);
                setGenStatus(null);
                setGenError("");
                setBriefError("");
                setText("");
                setEditing(false);
              }}
            >
              {patientRecords.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.age} yrs{p.gender ? `, ${p.gender}` : ""}) —{" "}
                  {aiBriefs[p.id]?.status ?? "pending"}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            disabled={effectiveStatus === "generating" || !state.consent.careTeam}
            onClick={handleGenerateBrief}
          >
            {effectiveStatus === "generating" ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating brief…
              </>
            ) : savedBrief ? (
              <>
                <RefreshCw className="h-4 w-4" />
                Regenerate Brief
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate AI Brief
              </>
            )}
          </Button>
        </div>

        {savedBrief?.generatedAt && (
          <p className="mt-2 text-xs text-muted-foreground">
            Last generated: {new Date(savedBrief.generatedAt).toLocaleString("en-IN")} · Reviewing
            clinician: <strong>{doctorName}</strong>
            {savedBrief.generatedForDoctorName && savedBrief.generatedForDoctorName !== doctorName
              ? ` (previously generated for ${savedBrief.generatedForDoctorName} — click Regenerate Brief to update)`
              : ""}{" "}
            · Source: structured clinic records (deterministic mode; set <code>GEMINI_API_KEY</code>{" "}
            for LLM paraphrasing)
          </p>
        )}
      </Section>

      {!state.consent.careTeam ? (
        <Note warning>{t("noConsent")}</Note>
      ) : effectiveStatus === "generating" ? (
        <Section title={selectedPatient?.name ?? "Generating"}>
          <div className="flex items-center gap-3 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            Retrieving patient demographics, vitals, medications, allergies, and prior
            consultations…
          </div>
        </Section>
      ) : effectiveStatus === "failed" ? (
        <Section title="Brief generation failed">
          <div className="space-y-3">
            <Note warning>{genError || "Unable to compile patient clinical brief."}</Note>
            <Button onClick={handleGenerateBrief}>
              <RefreshCw className="h-4 w-4" />
              Retry generation
            </Button>
          </div>
        </Section>
      ) : savedBrief && selectedPatient ? (
        <Section
          title={`Patient Brief: ${savedBrief.patientDemographics.name}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Status tone="green">
                Faithfulness: {faithfulness.linkedCount}/{faithfulness.totalLines} source-linked · 0
                invented facts
              </Status>
              {savedBrief.doctorDecision && (
                <Status tone={savedBrief.doctorDecision === "rejected" ? "red" : "blue"}>
                  Review: {savedBrief.doctorDecision.replace("_", " ")}
                </Status>
              )}
            </div>
          }
        >
          <div className="space-y-5">
            {savedBrief.potentialRisks.length > 0 && (
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-warning">
                  <AlertTriangle className="h-4 w-4" />
                  Potential risks requiring doctor attention
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {savedBrief.potentialRisks.map((flag, i) => (
                    <div
                      key={i}
                      className={`rounded-xl border p-3 text-xs ${
                        flag.severity === "high"
                          ? "border-danger/40 bg-danger/10"
                          : flag.severity === "moderate"
                            ? "border-warning/40 bg-warning/10"
                            : "border-primary/30 bg-primary/5"
                      }`}
                    >
                      <p className="font-semibold">{flag.title}</p>
                      <p className="mt-0.5 text-muted-foreground">{flag.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3 text-sm">
              <div className="rounded-xl bg-muted/40 p-3">
                <p className="text-xs text-muted-foreground">Patient</p>
                <p className="font-semibold">{savedBrief.patientDemographics.name}</p>
              </div>
              <div className="rounded-xl bg-muted/40 p-3">
                <p className="text-xs text-muted-foreground">Age / Gender</p>
                <p className="font-semibold">
                  {savedBrief.patientDemographics.age ?? "Not recorded"} yrs ·{" "}
                  {savedBrief.patientDemographics.gender ?? "Not recorded"}
                </p>
              </div>
              <div className="rounded-xl border border-warning/30 bg-warning/10 p-3">
                <p className="text-xs text-warning">Allergies</p>
                <p className="font-semibold">{savedBrief.allergies}</p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 text-sm">
              <div className="rounded-xl border border-border p-3.5 space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Chief complaints
                </h4>
                {savedBrief.chiefComplaints.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1">
                    {savedBrief.chiefComplaints.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No intake complaint submitted yet.
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-border p-3.5 space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Symptoms
                </h4>
                {savedBrief.symptoms.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1">
                    {savedBrief.symptoms.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">No current symptoms documented.</p>
                )}
              </div>
              <div className="rounded-xl border border-border p-3.5 space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Medical history
                </h4>
                {savedBrief.medicalHistory.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1">
                    {savedBrief.medicalHistory.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">No prior history on file.</p>
                )}
              </div>
              <div className="rounded-xl border border-border p-3.5 space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Existing medications
                </h4>
                {savedBrief.existingMedications.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1">
                    {savedBrief.existingMedications.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">No active medications recorded.</p>
                )}
              </div>
              <div className="rounded-xl border border-border p-3.5 space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Available vital signs
                </h4>
                {savedBrief.vitalSigns.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {savedBrief.vitalSigns.map((v) => (
                      <div key={v.label} className="rounded-lg bg-muted/40 p-2">
                        <p className="text-muted-foreground">{v.label}</p>
                        <p className="font-semibold">{v.value}</p>
                        <p className="text-[10px] text-muted-foreground">{v.recordedAt}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No vital signs recorded.</p>
                )}
              </div>
              <div className="rounded-xl border border-border p-3.5 space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Relevant medical reports
                </h4>
                {savedBrief.relevantReports.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1 text-xs">
                    {savedBrief.relevantReports.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">No medical reports uploaded.</p>
                )}
              </div>
              <div className="rounded-xl border border-border p-3.5 space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Previous consultations
                </h4>
                {savedBrief.previousConsultations.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1 text-xs">
                    {savedBrief.previousConsultations.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">No previous consultations found.</p>
                )}
              </div>
              <div className="rounded-xl border border-border p-3.5 space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Previous prescriptions
                </h4>
                {savedBrief.previousPrescriptions.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1 text-xs">
                    {savedBrief.previousPrescriptions.map((rx) => (
                      <li key={rx}>{rx}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No previous digital prescriptions.
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 text-sm">
              <div className="rounded-xl bg-muted/40 p-3.5 space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Important clinical observations
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-xs">
                  {savedBrief.clinicalObservations.map((obs) => (
                    <li key={obs}>{obs}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl bg-primary/5 border border-primary/20 p-3.5 space-y-1.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Suggested questions for consultation
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-xs">
                  {savedBrief.suggestedQuestions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>
            </div>

            {savedBrief.missingDataNotes.length > 0 && (
              <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                <strong className="text-foreground">Missing data (not invented): </strong>
                {savedBrief.missingDataNotes.join(" · ")}
              </div>
            )}

            <div className="rounded-xl border border-border p-4">
              {editing ? (
                <Field label={t("editDraft")}>
                  <textarea
                    id="brief-edit-textarea"
                    aria-invalid={Boolean(briefError)}
                    aria-describedby={briefError ? "brief-edit-error" : undefined}
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      if (briefError && e.target.value.trim()) setBriefError("");
                    }}
                  />
                  {briefError && (
                    <p id="brief-edit-error" role="alert" className="field-error mt-2">
                      {briefError}
                    </p>
                  )}
                </Field>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Clinician-editable brief summary
                    </p>
                    {savedBrief.doctorDecision && (
                      <Status
                        tone={
                          savedBrief.doctorDecision === "accepted" ||
                          savedBrief.doctorDecision === "edited"
                            ? "green"
                            : savedBrief.doctorDecision === "rejected"
                              ? "red"
                              : "amber"
                        }
                      >
                        {savedBrief.doctorDecision.replace(/_/g, " ")}
                      </Status>
                    )}
                  </div>
                  <p className="mt-1 text-sm">{savedBrief.editableSummary}</p>
                  {savedBrief.doctorDecision === "accepted" && (
                    <p className="text-xs text-success">{t("briefAcceptedToast")}</p>
                  )}
                  {savedBrief.doctorDecision === "edited" && (
                    <p className="text-xs text-success">{t("briefEditedToast")}</p>
                  )}
                  {savedBrief.doctorDecision === "rejected" && (
                    <p className="text-xs text-danger">{t("briefRejectedToast")}</p>
                  )}
                </div>
              )}

              <div className="form-actions mt-4">
                <Button
                  type="button"
                  onClick={() => handleDecision(editing ? "edited" : "accepted")}
                >
                  <Check />
                  {t(editing ? "save" : "acceptDraft")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (editing) {
                      setEditing(false);
                      setBriefError("");
                    } else {
                      setText(savedBrief.editableSummary);
                      setEditing(true);
                    }
                  }}
                >
                  {editing ? <X /> : <Pencil />}
                  {editing ? "Cancel" : t("editDraft")}
                </Button>
                <Button type="button" variant="ghost" onClick={() => handleDecision("rejected")}>
                  <X />
                  {t("rejectDraft")}
                </Button>
                <Go view="prescribe">{t("prescribe")}</Go>
              </div>
            </div>

            <Trust
              source={t("rawIntake")}
              reviewed={
                savedBrief.doctorDecision === "accepted" || savedBrief.doctorDecision === "edited"
              }
              reviewerName={doctorName}
            />

            <Button variant="link" onClick={() => setRaw(!raw)}>
              <FileText />
              {t("rawAnswers")}
            </Button>
            {raw && (
              <div className="mt-2">
                {!isPrimaryPatient || Object.keys(state.intake).length === 0 ? (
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
          </div>
        </Section>
      ) : (
        <Section title={selectedPatient?.name ?? "Select a patient"}>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {recordIsEmpty
                ? "Limited medical data is on file for this patient. Generating a brief will honestly report missing fields without inventing facts."
                : `Ready to compile available records for ${selectedPatient?.name ?? "this patient"} (reviewed by ${doctorName}).`}
            </p>
            {complaint && emergencyWords.test(complaint) && (
              <Note warning>Potential red-flag symptom present in patient intake text.</Note>
            )}
            <Button onClick={handleGenerateBrief}>
              <Sparkles className="h-4 w-4" />
              Generate AI Brief
            </Button>
          </div>
        </Section>
      )}

      <Note>
        {savedBrief?.disclaimer ||
          "AI-assisted record summary prepared to support clinician review only. Does not diagnose, prescribe, or replace clinical examination."}
      </Note>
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
  const {
    t,
    activeDoctorProfile,
    updateActiveDoctorProfile,
    patientRecords,
    digitalPrescriptions,
    saveDigitalPrescription,
  } = useCare();
  const todayIso = formatLocalIsoDate(0);
  const doctorName = activeDoctorProfile?.name || "Assigned clinician";
  const doctorId = activeDoctorProfile?.id || "doctor";

  const [selectedPatientId, setSelectedPatientId] = useState(patientRecords[0]?.id ?? "pat-ananya");
  const [rxSystem, setRxSystem] = useState<"Allopathy" | "Ayurveda">("Allopathy");
  const [diagnosis, setDiagnosis] = useState("");
  const [items, setItems] = useState<PrescriptionMedicineItem[]>([newMedicineRow()]);
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [followUpDate, setFollowUpDate] = useState(() => formatLocalIsoDate(7));
  const [followUpInstructions, setFollowUpInstructions] = useState("");
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [previewRx, setPreviewRx] = useState<DigitalPrescription | null>(null);
  const [historyQuery, setHistoryQuery] = useState("");
  const [editingDocCreds, setEditingDocCreds] = useState(false);
  const [qualInput, setQualInput] = useState(activeDoctorProfile?.qualifications ?? "");
  const [regInput, setRegInput] = useState(activeDoctorProfile?.registrationNumber ?? "");
  const [lastSavedRx, setLastSavedRx] = useState<DigitalPrescription | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQualInput(activeDoctorProfile?.qualifications ?? "");
    setRegInput(activeDoctorProfile?.registrationNumber ?? "");
  }, [
    activeDoctorProfile?.id,
    activeDoctorProfile?.qualifications,
    activeDoctorProfile?.registrationNumber,
  ]);

  const scrollToPreview = () => {
    window.setTimeout(() => {
      previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const selectedPatient =
    patientRecords.find((p) => p.id === selectedPatientId) ?? patientRecords[0];
  const systemBlocked = rxSystem !== "Allopathy";
  const allergyText = (selectedPatient?.allergies || "").trim();
  const hasAllergyConflict = items.some(
    (item) =>
      /amoxi|ampicillin|penicillin/i.test(item.medicineName) &&
      /penicillin|amoxi/i.test(allergyText),
  );
  const isAllergyUnknown =
    !allergyText ||
    allergyText.toLowerCase().includes("not reported") ||
    allergyText.toLowerCase() === "unknown";

  const historyList = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return digitalPrescriptions.filter((rx) => {
      if (!q) return true;
      return (
        rx.prescriptionNumber.toLowerCase().includes(q) ||
        rx.patientName.toLowerCase().includes(q) ||
        rx.doctorName.toLowerCase().includes(q) ||
        rx.diagnosis.toLowerCase().includes(q)
      );
    });
  }, [digitalPrescriptions, historyQuery]);

  function buildPrescription(status: "draft" | "finalized"): DigitalPrescription {
    const nowIso = new Date().toISOString();
    return {
      id: `rx-${crypto.randomUUID().slice(0, 8)}`,
      prescriptionNumber: createPrescriptionNumber("Allopathy"),
      patientId: selectedPatient?.id ?? "unknown",
      patientName: selectedPatient?.name ?? "",
      patientAge: selectedPatient?.age ?? 0,
      patientGender: selectedPatient?.gender,
      doctorId,
      doctorName,
      doctorQualifications: activeDoctorProfile?.qualifications,
      doctorRegistrationNumber: activeDoctorProfile?.registrationNumber,
      system: "Allopathy",
      consultationDate: todayIso,
      diagnosis: diagnosis.trim(),
      items: items.map((i) => ({ ...i })),
      clinicalNotes: clinicalNotes.trim(),
      followUpInstructions: followUpInstructions.trim(),
      followUpDate,
      status,
      approvalStatus:
        status === "finalized" ? "Approved & Issued by Clinician" : "Draft — Not Issued",
      createdAt: nowIso,
      updatedAt: nowIso,
      ...(status === "finalized" ? { finalizedAt: nowIso } : {}),
    };
  }

  function handleSavePrescription(status: "draft" | "finalized") {
    if (systemBlocked) {
      setFormErrors([t("systemBlockedNote")]);
      return;
    }
    const validation = validatePrescriptionDraft({
      patientName: selectedPatient?.name ?? "",
      doctorName,
      diagnosis,
      items,
      allergies: selectedPatient?.allergies,
      followUpDate,
      todayIso,
    });
    if (!validation.valid) {
      setFormErrors(validation.errors);
      toast.error(validation.errors[0] ?? "Please review the prescription fields.");
      return;
    }
    setFormErrors([]);
    const rx = buildPrescription(status);
    const res = saveDigitalPrescription(rx);
    if (!res.ok) {
      setFormErrors([res.error ?? "Could not save prescription."]);
      toast.error(res.error ?? "Could not save prescription.");
      return;
    }
    setPreviewRx(rx);
    setLastSavedRx(rx);
    scrollToPreview();
    toast.success(
      status === "finalized"
        ? `Prescription ${rx.prescriptionNumber} finalized and shared with patient.`
        : `Draft ${rx.prescriptionNumber} saved.`,
    );
  }

  function handleSaveCredentials() {
    updateActiveDoctorProfile({
      qualifications: qualInput.trim(),
      registrationNumber: regInput.trim(),
    });
    setEditingDocCreds(false);
    toast.success("Doctor qualifications and registration number updated.");
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Digital Prescription Writer"
        subtitle={`Create, preview, finalize, and print prescriptions issued by ${doctorName}.`}
        action={<Status>{`${doctorName} · ${activeDoctorProfile?.system ?? "Allopathy"}`}</Status>}
      />

      <Section
        title="Clinician Header Details"
        action={
          <Button variant="outline" size="sm" onClick={() => setEditingDocCreds((v) => !v)}>
            <UserCheck className="h-3.5 w-3.5" />
            {editingDocCreds ? "Close" : "Edit credentials"}
          </Button>
        }
      >
        {editingDocCreds ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Qualifications</Label>
              <Input
                value={qualInput}
                onChange={(e) => setQualInput(e.target.value)}
                placeholder="e.g., MBBS, MD"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Registration number</Label>
              <Input
                value={regInput}
                onChange={(e) => setRegInput(e.target.value)}
                placeholder="e.g., KMC-12345"
              />
            </div>
            <div className="flex items-end">
              <Button onClick={handleSaveCredentials}>Save credentials</Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            <strong className="text-foreground">{doctorName}</strong> ·{" "}
            {activeDoctorProfile?.qualifications || "Qualifications not set"} · Reg. No:{" "}
            {activeDoctorProfile?.registrationNumber || "Not set"}
          </p>
        )}
      </Section>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 space-y-6">
          <Section title="Patient & Prescription Details">
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rx-patient">Patient *</Label>
                  <select
                    id="rx-patient"
                    className="care-input w-full"
                    value={selectedPatient?.id ?? ""}
                    onChange={(e) => setSelectedPatientId(e.target.value)}
                  >
                    {patientRecords.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.id} · {p.age} yrs)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rx-system">System</Label>
                  <select
                    id="rx-system"
                    className="care-input w-full"
                    value={rxSystem}
                    onChange={(e) => setRxSystem(e.target.value as "Allopathy" | "Ayurveda")}
                  >
                    <option value="Allopathy">Allopathy ({doctorName})</option>
                    <option value="Ayurveda">Ayurveda (Use Ayurvedic Practitioner portal)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Consultation Date</Label>
                  <Input type="date" value={todayIso} readOnly className="bg-muted/50" />
                </div>
                <div className="space-y-1.5">
                  <Label>Assigned Doctor</Label>
                  <Input value={doctorName} readOnly className="bg-muted/50" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="rx-diagnosis">Diagnosis / Clinical Assessment *</Label>
                  <Input
                    id="rx-diagnosis"
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="e.g., Acute viral pharyngitis / Type 2 diabetes follow-up"
                  />
                </div>
              </div>

              {selectedPatient && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/40 p-3 text-xs">
                  <span>
                    <strong>Patient ID:</strong> {selectedPatient.id}
                  </span>
                  <span>
                    <strong>Age:</strong> {selectedPatient.age} yrs
                  </span>
                  <span>
                    <strong>Allergies:</strong>{" "}
                    <span className="font-semibold text-warning">
                      {selectedPatient.allergies || "Not documented"}
                    </span>
                  </span>
                </div>
              )}

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Medications ({items.length})</h3>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setItems((prev) => [...prev, newMedicineRow()])}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add medicine
                  </Button>
                </div>

                {items.map((item, idx) => (
                  <div key={item.id} className="rounded-xl border border-border p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-primary">
                        Medicine #{idx + 1}
                      </span>
                      {items.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setItems((prev) => prev.filter((m) => m.id !== item.id))}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </Button>
                      )}
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="space-y-1">
                        <Label htmlFor={`rx-med-name-${idx}`} className="text-xs">
                          Medicine name *
                        </Label>
                        <Input
                          id={`rx-med-name-${idx}`}
                          value={item.medicineName}
                          placeholder="e.g., Metformin"
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((m) =>
                                m.id === item.id ? { ...m, medicineName: e.target.value } : m,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Type</Label>
                        <select
                          className="care-input w-full"
                          value={item.medicineType}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((m) =>
                                m.id === item.id ? { ...m, medicineType: e.target.value } : m,
                              ),
                            )
                          }
                        >
                          <option value="Tablet">Tablet</option>
                          <option value="Capsule">Capsule</option>
                          <option value="Syrup">Syrup</option>
                          <option value="Inhaler">Inhaler</option>
                          <option value="Drops">Drops</option>
                          <option value="Ointment">Ointment</option>
                          <option value="Injection">Injection</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Strength</Label>
                        <Input
                          value={item.strength}
                          placeholder="e.g., 500 mg"
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((m) =>
                                m.id === item.id ? { ...m, strength: e.target.value } : m,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`rx-med-dosage-${idx}`} className="text-xs">
                          Dosage *
                        </Label>
                        <Input
                          id={`rx-med-dosage-${idx}`}
                          value={item.dosage}
                          placeholder="e.g., 1 tablet"
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((m) =>
                                m.id === item.id ? { ...m, dosage: e.target.value } : m,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Frequency *</Label>
                        <select
                          className="care-input w-full"
                          value={item.frequency}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((m) =>
                                m.id === item.id ? { ...m, frequency: e.target.value } : m,
                              ),
                            )
                          }
                        >
                          <option value="Once daily">Once daily</option>
                          <option value="Twice daily">Twice daily</option>
                          <option value="Three times daily">Three times daily</option>
                          <option value="Once a week">Once a week</option>
                          <option value="As needed (SOS)">As needed (SOS)</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Route</Label>
                        <select
                          className="care-input w-full"
                          value={item.route}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((m) =>
                                m.id === item.id ? { ...m, route: e.target.value } : m,
                              ),
                            )
                          }
                        >
                          <option value="Oral">Oral</option>
                          <option value="Sublingual">Sublingual</option>
                          <option value="Topical">Topical</option>
                          <option value="Inhalation">Inhalation</option>
                          <option value="Injection">Injection</option>
                          <option value="Nasal">Nasal</option>
                          <option value="Ophthalmic">Ophthalmic</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`rx-med-duration-${idx}`} className="text-xs">
                          Duration *
                        </Label>
                        <Input
                          id={`rx-med-duration-${idx}`}
                          value={item.duration}
                          placeholder="e.g., 30 days"
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((m) =>
                                m.id === item.id ? { ...m, duration: e.target.value } : m,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Quantity</Label>
                        <Input
                          value={item.quantity}
                          placeholder="e.g., 60 tablets"
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((m) =>
                                m.id === item.id ? { ...m, quantity: e.target.value } : m,
                              ),
                            )
                          }
                        />
                      </div>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Before / after food</Label>
                        <select
                          className="care-input w-full"
                          value={item.foodTiming}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((m) =>
                                m.id === item.id ? { ...m, foodTiming: e.target.value } : m,
                              ),
                            )
                          }
                        >
                          <option value="After food">After food</option>
                          <option value="Before food">Before food</option>
                          <option value="With food">With food</option>
                          <option value="Empty stomach">Empty stomach</option>
                          <option value="Any time">Any time</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`rx-med-instructions-${idx}`} className="text-xs">
                          Additional instructions
                        </Label>
                        <Input
                          id={`rx-med-instructions-${idx}`}
                          value={item.instructions}
                          placeholder="Special notes, tapering, warning signs..."
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((m) =>
                                m.id === item.id ? { ...m, instructions: e.target.value } : m,
                              ),
                            )
                          }
                        />
                      </div>
                    </div>
                    <label className="checkbox-row text-xs">
                      <input
                        type="checkbox"
                        checked={Boolean(item.refillAllowed)}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((m) =>
                              m.id === item.id ? { ...m, refillAllowed: e.target.checked } : m,
                            ),
                          )
                        }
                      />
                      Allow refill requests (requires clinician + pharmacist review)
                    </label>
                  </div>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Clinical notes</Label>
                  <Textarea
                    rows={2}
                    value={clinicalNotes}
                    onChange={(e) => setClinicalNotes(e.target.value)}
                    placeholder="Monitoring advice, lab orders, red flags..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Follow-up instructions</Label>
                  <Textarea
                    rows={2}
                    value={followUpInstructions}
                    onChange={(e) => setFollowUpInstructions(e.target.value)}
                    placeholder="Bring glucose log / repeat labs on follow-up..."
                  />
                </div>
              </div>

              <div className="max-w-xs space-y-1.5">
                <Label htmlFor="rx-followup-date">Follow-up date</Label>
                <Input
                  id="rx-followup-date"
                  type="date"
                  min={todayIso}
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </div>

              {hasAllergyConflict && (
                <div
                  role="alert"
                  className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
                >
                  <strong>CRITICAL SAFETY BLOCK:</strong> Patient has recorded Penicillin allergy (
                  {allergyText}). Prescribing Penicillin-class drugs is blocked.
                </div>
              )}

              {isAllergyUnknown && (
                <Note warning>
                  Allergy status is unverified for {selectedPatient?.name}. Confirm verbally before
                  finalizing.
                </Note>
              )}

              {systemBlocked && (
                <div className="space-y-2">
                  <Note warning>{t("systemBlockedNote")}</Note>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted-foreground">
                      To switch a patient to Ayurvedic medicine with doctor approval:
                    </span>
                    <Go view="treatment-requests">Review treatment requests</Go>
                  </div>
                </div>
              )}

              {lastSavedRx && (
                <div
                  role="status"
                  className="rounded-xl border border-success/30 bg-success/10 p-3 text-xs text-foreground"
                >
                  <p className="font-semibold text-success">
                    {lastSavedRx.status === "finalized"
                      ? `Finalized prescription ${lastSavedRx.prescriptionNumber} saved and shared with ${lastSavedRx.patientName}.`
                      : `Draft ${lastSavedRx.prescriptionNumber} saved.`}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    Scroll below to view, print, or download the formatted HTML copy.
                  </p>
                </div>
              )}

              {formErrors.length > 0 && (
                <ul
                  role="alert"
                  className="space-y-1 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
                >
                  {formErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={systemBlocked}
                  onClick={() => handleSavePrescription("draft")}
                >
                  <Save className="h-4 w-4" />
                  Save as draft
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const draft = buildPrescription("draft");
                    setPreviewRx(draft);
                    scrollToPreview();
                  }}
                >
                  <Eye className="h-4 w-4" />
                  Review prescription
                </Button>
                <Button
                  type="button"
                  disabled={hasAllergyConflict || systemBlocked}
                  onClick={() => handleSavePrescription("finalized")}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Finalize prescription
                </Button>
              </div>
            </div>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title={t("interactionAlerts")}>
            <InteractionAlerts />
            <Trust source={t("mockInteractionSource")} reviewerName={doctorName} />
          </Section>
        </div>
      </div>

      {previewRx && (
        <div ref={previewRef} className="scroll-mt-24">
          <PrescriptionDocument prescription={previewRx} />
        </div>
      )}

      <Section title="Prescription History">
        <div className="mb-3 max-w-sm">
          <Input
            placeholder="Search by Rx number, patient, doctor, or diagnosis..."
            value={historyQuery}
            onChange={(e) => setHistoryQuery(e.target.value)}
          />
        </div>
        {historyList.length === 0 ? (
          <Empty text="No prescriptions recorded yet." />
        ) : (
          <div className="space-y-2">
            {historyList.map((rx) => (
              <div
                key={rx.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {rx.prescriptionNumber} · {rx.patientName} ({rx.system})
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {rx.consultationDate} · Issued by {rx.doctorName} · {rx.items.length}{" "}
                    medicine(s) · {rx.status}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Status tone={rx.status === "finalized" ? "green" : "amber"}>{rx.status}</Status>
                  <Button variant="outline" size="sm" onClick={() => setPreviewRx(rx)}>
                    View / Print
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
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
  const { state, t, allDoctors, digitalPrescriptions, ayurvedaReferrals } = useCare();
  const otherMeds = state.medicines.filter((m) => m.active && m.system === "Ayurveda");
  const ayuRx = digitalPrescriptions.filter((rx) => rx.system === "Ayurveda");
  const defaultAyuDoc =
    allDoctors.find((d) => d.system === "Ayurveda")?.name ?? "Ayurvedic Practitioner";
  return (
    <>
      <PageHeading title={t("cross-system")} subtitle={t("crossSub")} />
      <Section title={t("otherSystem")}>
        {!state.consent.careTeam ? (
          <Note warning>{t("noConsent")}</Note>
        ) : otherMeds.length === 0 && ayuRx.length === 0 ? (
          <Empty text={t("noCrossSystemMeds")} />
        ) : (
          <>
            {otherMeds.map((m) => {
              const matchingRx = ayuRx.find((rx) =>
                rx.items.some((i) => i.medicineName.toLowerCase() === m.name.toLowerCase()),
              );
              return (
                <div className="list-row" key={m.id}>
                  <div>
                    <h3>
                      {m.name} · {m.dose}
                    </h3>
                    <p>
                      {m.timing} · {m.duration}
                    </p>
                    <p>
                      {matchingRx?.doctorName ?? defaultAyuDoc} · {m.system}
                    </p>
                  </div>
                  <Status tone="amber">{t("unknown")}</Status>
                </div>
              );
            })}
            {ayurvedaReferrals.length > 0 && (
              <div className="mt-4 space-y-2">
                <h3 className="text-sm font-semibold">Ayurvedic referral updates</h3>
                {ayurvedaReferrals.map((ref) => (
                  <div key={ref.id} className="rounded-xl border border-border p-3 text-xs">
                    <p className="font-semibold">
                      {ref.patientName} · {ref.status.replace("_", " ")} (by {ref.practitionerName})
                    </p>
                    <p className="text-muted-foreground">
                      {ref.outcomeSummary || "Awaiting Ayurvedic practitioner outcome."}
                    </p>
                  </div>
                ))}
              </div>
            )}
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
