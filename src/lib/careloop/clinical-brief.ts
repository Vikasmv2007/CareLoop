import type { Medicine } from "./data";
import type { DigitalPrescription, PatientClinicalRecord } from "./clinical-records";

export type BriefGenerationStatus = "pending" | "generating" | "completed" | "failed";

export interface BriefRiskFlag {
  severity: "high" | "moderate" | "info";
  title: string;
  detail: string;
}

export interface AiDoctorBrief {
  patientId: string;
  patientName: string;
  generatedForDoctorId: string;
  generatedForDoctorName: string;
  status: BriefGenerationStatus;
  doctorDecision?: "pending_review" | "accepted" | "edited" | "rejected";
  generatedAt?: string;
  errorMessage?: string;
  sourceMode: "deterministic-records" | "gemini-assisted";
  patientDemographics: {
    name: string;
    age: number | null;
    gender: string | null;
  };
  chiefComplaints: string[];
  symptoms: string[];
  medicalHistory: string[];
  allergies: string;
  existingMedications: string[];
  previousConsultations: string[];
  relevantReports: string[];
  vitalSigns: { label: string; value: string; recordedAt: string }[];
  previousPrescriptions: string[];
  clinicalObservations: string[];
  potentialRisks: BriefRiskFlag[];
  suggestedQuestions: string[];
  editableSummary: string;
  missingDataNotes: string[];
  disclaimer: string;
}

const EMERGENCY_PATTERN =
  /chest pain|can't breathe|cannot breathe|breathless|shortness of breath|unconscious|fainted|severe bleeding|stroke|heart attack|suicid/i;

export function generateStructuredDoctorBrief(params: {
  patient: PatientClinicalRecord;
  doctorId: string;
  doctorName: string;
  intake?: Record<string, string>;
  medicines?: Medicine[];
  prescriptions?: DigitalPrescription[];
  now?: Date;
}): AiDoctorBrief {
  const { patient, doctorId, doctorName, intake = {}, medicines = [], prescriptions = [] } = params;
  const nowIso = (params.now ?? new Date()).toISOString();
  const missingDataNotes: string[] = [];

  const chiefComplaints: string[] = [];
  if (intake["complaint"]?.trim()) {
    chiefComplaints.push(intake["complaint"].trim());
  }
  if (chiefComplaints.length === 0) {
    missingDataNotes.push("No pre-visit intake chief complaint submitted yet.");
  }

  const symptoms: string[] = [];
  if (intake["symptomSeverity"]?.trim()) {
    symptoms.push(`Severity/impact: ${intake["symptomSeverity"].trim()}`);
  }
  if (intake["duration"]?.trim()) {
    symptoms.push(`Duration: ${intake["duration"].trim()}`);
  }
  if (intake["recentChanges"]?.trim()) {
    symptoms.push(`Recent changes: ${intake["recentChanges"].trim()}`);
  }
  if (intake["sleep"]?.trim()) {
    symptoms.push(`Sleep: ${intake["sleep"].trim()}`);
  }
  if (intake["appetite"]?.trim()) {
    symptoms.push(`Appetite: ${intake["appetite"].trim()}`);
  }
  for (const s of patient.currentSymptoms) {
    if (s.trim() && !symptoms.includes(s.trim())) symptoms.push(s.trim());
  }
  if (symptoms.length === 0) {
    missingDataNotes.push("No current symptom details recorded.");
  }

  const medicalHistory: string[] = [...patient.medicalHistory];
  if (
    patient.conditions.trim() &&
    !medicalHistory.some((h) => h.toLowerCase().includes(patient.conditions.toLowerCase()))
  ) {
    medicalHistory.unshift(patient.conditions.trim());
  }
  if (intake["history"]?.trim()) {
    medicalHistory.push(`Patient intake note: ${intake["history"].trim()}`);
  }
  if (medicalHistory.length === 0) {
    missingDataNotes.push("No prior medical history recorded.");
  }

  const allergies =
    intake["allergies"]?.trim() ||
    patient.allergies.trim() ||
    "Not documented — verify before prescribing";
  if (!patient.allergies.trim() && !intake["allergies"]?.trim()) {
    missingDataNotes.push("Allergy history is missing and must be verified verbally.");
  }

  const patientMeds = medicines
    .filter((m) => m.active)
    .map((m) => `${m.name} ${m.dose} (${m.frequency}, ${m.system})`);
  const intakeMeds = intake["currentMedicines"]?.trim();
  const existingMedications = [...patientMeds];
  if (intakeMeds) {
    existingMedications.push(`Patient-reported: ${intakeMeds}`);
  }
  if (existingMedications.length === 0) {
    missingDataNotes.push("No active medication list on file.");
  }

  const previousConsultations = patient.previousConsultations.map(
    (c) => `${c.date} · ${c.doctorName} (${c.system}): ${c.summary}`,
  );
  if (previousConsultations.length === 0) {
    missingDataNotes.push("No previous consultation notes available.");
  }

  const relevantReports = [...patient.reports];
  if (relevantReports.length === 0) {
    missingDataNotes.push("No uploaded medical reports attached.");
  }

  const vitalSigns = [...patient.vitals];
  if (vitalSigns.length === 0) {
    missingDataNotes.push("No vital signs recorded in the chart.");
  }

  const patientRx = prescriptions.filter(
    (rx) =>
      rx.patientId === patient.id || rx.patientName.toLowerCase() === patient.name.toLowerCase(),
  );
  const previousPrescriptions = patientRx.map(
    (rx) =>
      `${rx.consultationDate} · ${rx.prescriptionNumber} (${rx.system}, ${rx.status}) by ${rx.doctorName}: ${rx.items
        .map((i) => `${i.medicineName} ${i.strength || i.dosage}`)
        .join(", ")}`,
  );
  if (previousPrescriptions.length === 0) {
    missingDataNotes.push("No digital prescription history recorded yet.");
  }

  const potentialRisks: BriefRiskFlag[] = [];
  const combinedText = `${chiefComplaints.join(" ")} ${symptoms.join(" ")}`;
  if (EMERGENCY_PATTERN.test(combinedText)) {
    potentialRisks.push({
      severity: "high",
      title: "Potential red-flag symptom detected in patient text",
      detail:
        "Reported symptoms include emergency keywords. Clinician should evaluate immediately and consider urgent triage.",
    });
  }
  if (/penicillin|sulfa|allergy/i.test(allergies) && !/none|not documented/i.test(allergies)) {
    potentialRisks.push({
      severity: "high",
      title: `Recorded allergy: ${allergies}`,
      detail: "Verify cross-reactivity before prescribing any new medication.",
    });
  } else if (/not documented|not reported/i.test(allergies)) {
    potentialRisks.push({
      severity: "moderate",
      title: "Allergy status unverified",
      detail: "Confirm drug and herbal allergies directly with the patient before prescribing.",
    });
  }
  const hasAllopathy = existingMedications.some((m) => m.includes("Allopathy"));
  const hasAyurveda = existingMedications.some((m) => m.includes("Ayurveda"));
  if (hasAllopathy && hasAyurveda) {
    potentialRisks.push({
      severity: "moderate",
      title: "Concurrent modern & Ayurvedic products documented",
      detail:
        "Review potential herb-drug interactions (for example, glucose or blood-pressure effects) with the patient.",
    });
  }
  const missedMeds = medicines.filter((m) => m.active && m.misses >= 1);
  if (missedMeds.length > 0) {
    potentialRisks.push({
      severity: "info",
      title: "Missed doses noted",
      detail: `Missed doses recorded for: ${missedMeds.map((m) => `${m.name} (${m.misses})`).join(", ")}. Explore barriers gently.`,
    });
  }

  const clinicalObservations: string[] = [];
  if (chiefComplaints.length > 0) {
    clinicalObservations.push(`Primary concern from intake: "${chiefComplaints[0]}".`);
  } else if (symptoms.length > 0) {
    clinicalObservations.push(`Last recorded symptom note: ${symptoms[0]}.`);
  }
  if (vitalSigns.length > 0) {
    clinicalObservations.push(
      `Latest recorded vitals (${vitalSigns[0]!.recordedAt}): ${vitalSigns
        .slice(0, 3)
        .map((v) => `${v.label} ${v.value}`)
        .join(", ")}.`,
    );
  }
  if (existingMedications.length > 0) {
    clinicalObservations.push(
      `${existingMedications.length} active medication entry/entries available for reconciliation.`,
    );
  }
  if (patient.routine.trim()) {
    clinicalObservations.push(`Documented daily routine: ${patient.routine.trim()}.`);
  }
  if (clinicalObservations.length === 0) {
    clinicalObservations.push(
      "Insufficient clinical records on file. Collect history directly during consultation.",
    );
  }

  const suggestedQuestions: string[] = [];
  if (chiefComplaints.length > 0) {
    suggestedQuestions.push(
      "When did the current complaint start, and has it improved or worsened?",
    );
  } else {
    suggestedQuestions.push("What is the main health concern bringing you in today?");
  }
  if (existingMedications.length > 0) {
    suggestedQuestions.push(
      "Are you taking all listed medicines on schedule, or noticing any side effects?",
    );
  }
  if (/not documented|not reported/i.test(allergies)) {
    suggestedQuestions.push(
      "Have you ever had an allergic reaction to any medicine, supplement, or herbal product?",
    );
  }
  if (hasAllopathy && hasAyurveda) {
    suggestedQuestions.push(
      "Please confirm the exact timing and brands of all Ayurvedic or herbal supplements you use.",
    );
  }
  if (intake["concerns"]?.trim()) {
    suggestedQuestions.push(`Patient asked to discuss: "${intake["concerns"].trim()}".`);
  } else {
    suggestedQuestions.push(
      "Are there any new tests, lifestyle changes, or treatment preferences you want to review?",
    );
  }

  const summaryParts = [
    `Structured brief prepared for ${doctorName} regarding ${patient.name} (${patient.age} yrs${patient.gender ? `, ${patient.gender}` : ""}).`,
    chiefComplaints.length > 0
      ? `Chief complaint: ${chiefComplaints.join("; ")}.`
      : "Chief complaint: Not yet submitted in intake.",
    `Allergies: ${allergies}.`,
    existingMedications.length > 0
      ? `Active medications (${existingMedications.length}): ${existingMedications.slice(0, 4).join("; ")}.`
      : "Active medications: None documented.",
    potentialRisks.length > 0
      ? `Attention flags: ${potentialRisks.map((r) => r.title).join("; ")}.`
      : "Attention flags: No automated flags triggered; standard clinical assessment required.",
  ];

  return {
    patientId: patient.id,
    patientName: patient.name,
    generatedForDoctorId: doctorId,
    generatedForDoctorName: doctorName,
    status: "completed",
    doctorDecision: "pending_review",
    generatedAt: nowIso,
    sourceMode: "deterministic-records",
    patientDemographics: {
      name: patient.name,
      age: Number.isFinite(patient.age) && patient.age > 0 ? patient.age : null,
      gender: patient.gender?.trim() || null,
    },
    chiefComplaints,
    symptoms,
    medicalHistory,
    allergies,
    existingMedications,
    previousConsultations,
    relevantReports,
    vitalSigns,
    previousPrescriptions,
    clinicalObservations,
    potentialRisks,
    suggestedQuestions,
    editableSummary: summaryParts.join(" "),
    missingDataNotes,
    disclaimer:
      "AI-assisted record summary prepared to support clinician review only. Does not diagnose, prescribe, or replace clinical examination. Verify all facts directly with the patient.",
  };
}

export function isRecordEmpty(
  patient: PatientClinicalRecord,
  intake?: Record<string, string>,
): boolean {
  const hasIntake = Boolean(intake && Object.values(intake).some((v) => v.trim().length > 0));
  return (
    !hasIntake &&
    patient.medicalHistory.length === 0 &&
    patient.currentSymptoms.length === 0 &&
    patient.vitals.length === 0 &&
    patient.reports.length === 0 &&
    patient.previousConsultations.length === 0
  );
}
