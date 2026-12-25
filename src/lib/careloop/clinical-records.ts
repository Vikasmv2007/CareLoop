import type { Role, System } from "./data";

export interface DoctorProfile {
  id: string;
  name: string;
  email?: string;
  department: string;
  system: System;
  initials: string;
  qualifications?: string;
  registrationNumber?: string;
  isCustom?: boolean;
}

export interface PatientVital {
  label: string;
  value: string;
  recordedAt: string;
}

export interface PatientConsultationRecord {
  id: string;
  date: string;
  doctorId: string;
  doctorName: string;
  system: System;
  summary: string;
  notes?: string;
}

export interface PatientClinicalRecord {
  id: string;
  name: string;
  age: number;
  gender?: string;
  phone: string;
  allergies: string;
  conditions: string;
  medicalHistory: string[];
  currentSymptoms: string[];
  routine: string;
  assignedDoctorIds: string[];
  abha?: string;
  helper?: string;
  vitals: PatientVital[];
  reports: string[];
  previousConsultations: PatientConsultationRecord[];
}

export type MedicineRoute =
  "Oral" | "Sublingual" | "Topical" | "Inhalation" | "Injection" | "Nasal" | "Ophthalmic" | "Other";

export type FoodTiming = "Before food" | "After food" | "With food" | "Empty stomach" | "Any time";

export interface PrescriptionMedicineItem {
  id: string;
  medicineName: string;
  medicineType: string;
  strength: string;
  dosage: string;
  frequency: string;
  route: string;
  duration: string;
  quantity: string;
  foodTiming: string;
  instructions: string;
  precautions?: string;
  dietaryInstructions?: string;
  refillAllowed?: boolean;
}

export type PrescriptionStatus = "draft" | "finalized";

export interface DigitalPrescription {
  id: string;
  prescriptionNumber: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender?: string;
  doctorId: string;
  doctorName: string;
  doctorQualifications?: string;
  doctorRegistrationNumber?: string;
  system: System;
  consultationDate: string;
  diagnosis: string;
  items: PrescriptionMedicineItem[];
  clinicalNotes: string;
  dietaryInstructions?: string;
  precautions?: string;
  followUpInstructions: string;
  followUpDate: string;
  status: PrescriptionStatus;
  approvalStatus: "Draft — Not Issued" | "Approved & Issued by Clinician";
  replacesRequestId?: string;
  createdAt: string;
  updatedAt: string;
  finalizedAt?: string;
}

export type TreatmentRequestStatus =
  "pending" | "under_review" | "approved" | "rejected" | "consultation_requested";

export interface TreatmentPreferenceRequest {
  id: string;
  patientId: string;
  patientName: string;
  assignedDoctorId: string;
  assignedDoctorName: string;
  currentPrescriptionId?: string;
  currentPrescriptionSummary: string;
  preferredSystem: "Ayurvedic Medicine" | "Allopathic / Modern Medicine";
  reason: string;
  comments: string;
  status: TreatmentRequestStatus;
  doctorClinicalNotes: string;
  reviewedByDoctorId?: string;
  reviewedByDoctorName?: string;
  referralId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AyurvedaReferral {
  id: string;
  requestId: string;
  patientId: string;
  patientName: string;
  referringDoctorId: string;
  referringDoctorName: string;
  practitionerId: string;
  practitionerName: string;
  currentModernPrescriptionSummary: string;
  allergies: string;
  conditions: string;
  reason: string;
  referringDoctorNotes: string;
  status: "pending" | "in_progress" | "completed";
  outcomeSummary: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface AyurvedaConsultation {
  id: string;
  patientId: string;
  patientName: string;
  practitionerId: string;
  practitionerName: string;
  date: string;
  complaints: string;
  findings: string;
  ayurvedicAssessment: string;
  prakriti: string;
  doshaImbalance: string;
  agniStatus: string;
  recommendations: string;
  notes: string;
  followUpDate: string;
  linkedReferralId?: string;
  createdAt: string;
}

export type SupportCategory = "technical" | "account" | "appointment" | "prescription" | "general";

export type SupportTicketStatus = "open" | "in_progress" | "resolved" | "closed";

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  userRole: Role;
  contactEmail: string;
  category: SupportCategory;
  subject: string;
  description: string;
  status: SupportTicketStatus;
  staffResponse?: string;
  createdAt: string;
  updatedAt: string;
}

export function getInitials(name: string, fallback = "CL"): string {
  const cleaned = name.replace(/^(Dr\.?|Vaidya|Mr\.?|Ms\.?|Mrs\.?)\s+/i, "").trim();
  if (!cleaned) return fallback;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function formatDoctorDisplayName(rawName: string, role: Role, isCustom = false): string {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return role === "ayurveda" ? "Ayurvedic Practitioner" : "Doctor";
  }
  if ((role === "doctor" || role === "ayurveda") && isCustom) {
    if (/^(Dr\.?|Vaidya)\s+/i.test(trimmed)) return trimmed;
    return `Dr. ${trimmed}`;
  }
  return trimmed;
}

export function slugifyId(input: string): string {
  return (
    input
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "user"
  );
}

export function createDoctorProfileFromAuth(params: {
  id?: string;
  name: string;
  email?: string;
  role: "doctor" | "ayurveda";
  department?: string;
  qualifications?: string;
  registrationNumber?: string;
}): DoctorProfile {
  const displayName = formatDoctorDisplayName(params.name, params.role, true);
  const stableId =
    params.id?.trim() ||
    (params.email?.trim()
      ? `${params.role}-${slugifyId(params.email)}`
      : `${params.role}-${slugifyId(displayName)}`);
  const system: System = params.role === "ayurveda" ? "Ayurveda" : "Allopathy";
  return {
    id: stableId,
    name: displayName,
    ...(params.email ? { email: params.email } : {}),
    department:
      params.department?.trim() ||
      (params.role === "ayurveda" ? "Ayurveda OPD" : "General Medicine"),
    system,
    initials: getInitials(displayName, params.role === "ayurveda" ? "AY" : "DR"),
    ...(params.qualifications?.trim() ? { qualifications: params.qualifications.trim() } : {}),
    ...(params.registrationNumber?.trim()
      ? { registrationNumber: params.registrationNumber.trim() }
      : {}),
    isCustom: true,
  };
}

export function createTicketId(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `CL-TKT-${y}${m}${d}-${rand}`;
}

export function createPrescriptionNumber(system: System, now: Date = new Date()): string {
  const prefix = system === "Ayurveda" ? "AYU" : "RX";
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `CL-${prefix}-${y}${m}${d}-${rand}`;
}

export function computePrescriptionSignature(input: {
  patientId: string;
  doctorId: string;
  diagnosis: string;
  items: PrescriptionMedicineItem[];
  followUpDate: string;
}): string {
  return JSON.stringify({
    patientId: input.patientId.trim(),
    doctorId: input.doctorId.trim(),
    diagnosis: input.diagnosis.trim().toLowerCase(),
    followUpDate: input.followUpDate.trim(),
    items: input.items.map((i) => ({
      name: i.medicineName.trim().toLowerCase(),
      strength: i.strength.trim().toLowerCase(),
      dosage: i.dosage.trim().toLowerCase(),
      frequency: i.frequency.trim().toLowerCase(),
      duration: i.duration.trim().toLowerCase(),
    })),
  });
}

export function validatePrescriptionDraft(input: {
  patientName: string;
  doctorName: string;
  diagnosis: string;
  items: PrescriptionMedicineItem[];
  allergies?: string;
  followUpDate?: string;
  requireFollowUpDate?: boolean;
  todayIso: string;
}): { valid: true } | { valid: false; errors: string[] } {
  const errors: string[] = [];
  if (!input.patientName.trim()) errors.push("Select a patient.");
  if (!input.doctorName.trim()) errors.push("Authenticated doctor identity is required.");
  if (!input.diagnosis.trim()) errors.push("Enter a diagnosis or clinical assessment.");
  if (input.items.length === 0) {
    errors.push("Add at least one medicine to the prescription.");
  }
  const allergyText = (input.allergies ?? "").toLowerCase();
  input.items.forEach((item, idx) => {
    const row = idx + 1;
    if (!item.medicineName.trim()) errors.push(`Medicine #${row}: enter medicine name.`);
    if (!item.dosage.trim()) errors.push(`Medicine #${row}: enter dosage.`);
    if (!item.frequency.trim()) errors.push(`Medicine #${row}: enter frequency.`);
    if (!item.duration.trim()) errors.push(`Medicine #${row}: enter duration.`);
    if (
      /amoxi|ampicillin|penicillin/i.test(item.medicineName) &&
      /penicillin|amoxi/i.test(allergyText)
    ) {
      errors.push(
        `Safety block on Medicine #${row} (${item.medicineName}): patient has a recorded Penicillin allergy.`,
      );
    }
  });
  if (input.requireFollowUpDate && !input.followUpDate?.trim()) {
    errors.push("Select a follow-up date.");
  } else if (
    input.followUpDate?.trim() &&
    /^\d{4}-\d{2}-\d{2}$/.test(input.followUpDate.trim()) &&
    input.followUpDate.trim() < input.todayIso
  ) {
    errors.push("Follow-up date cannot be in the past.");
  }
  if (errors.length > 0) return { valid: false, errors };
  return { valid: true };
}

export function validateSupportTicket(input: {
  userName: string;
  contactEmail: string;
  subject: string;
  description: string;
}): { valid: true } | { valid: false; errors: string[] } {
  const errors: string[] = [];
  if (!input.userName.trim()) errors.push("User name is required.");
  const email = input.contactEmail.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    errors.push("Enter a valid contact email address.");
  }
  if (input.subject.trim().length < 4) {
    errors.push("Subject must be at least 4 characters.");
  }
  if (input.description.trim().length < 10) {
    errors.push("Please provide a description of at least 10 characters.");
  }
  if (errors.length > 0) return { valid: false, errors };
  return { valid: true };
}

export function createInitialPatientRecords(todayIso: string): PatientClinicalRecord[] {
  const offsetIso = (days: number) => {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
      ? new Date(`${todayIso}T12:00:00Z`)
      : new Date();
    base.setUTCDate(base.getUTCDate() + days);
    return base.toISOString().slice(0, 10);
  };
  return [
    {
      id: "pat-ananya",
      name: "Ananya Sharma",
      age: 34,
      gender: "Female",
      phone: "+91 98765 43210",
      allergies: "Penicillin",
      conditions: "Type 2 diabetes",
      medicalHistory: [
        "Type 2 diabetes mellitus (diagnosed 2022)",
        "Mild essential hypertension under monitoring",
      ],
      currentSymptoms: ["Fatigue over the last week", "Mildly disrupted sleep"],
      routine: "Breakfast at 8 AM · Lunch at 1 PM · Dinner at 8 PM",
      assignedDoctorIds: ["meera", "arjun", "kavya"],
      abha: "",
      helper: "Rohit Sharma",
      vitals: [
        { label: "Blood Pressure", value: "128/82 mmHg", recordedAt: offsetIso(-7) },
        { label: "Fasting Glucose", value: "138 mg/dL", recordedAt: offsetIso(-7) },
        { label: "Heart Rate", value: "76 bpm", recordedAt: offsetIso(-7) },
        { label: "SpO2", value: "98%", recordedAt: offsetIso(-7) },
      ],
      reports: ["HbA1c_panel_recent.pdf"],
      previousConsultations: [
        {
          id: "con-ananya-1",
          date: offsetIso(-7),
          doctorId: "meera",
          doctorName: "Dr. Meera Krishnan",
          system: "Allopathy",
          summary: "Glucose diary reviewed. Continued Metformin 500 mg twice daily and Vitamin D3.",
          notes: "Encouraged post-meal walking and hydration.",
        },
      ],
    },
    {
      id: "pat-ramesh",
      name: "Ramesh Gowda",
      age: 58,
      gender: "Male",
      phone: "+91 98450 22114",
      allergies: "Sulfa drugs",
      conditions: "Hypertension, Dyslipidemia",
      medicalHistory: [
        "Hypertension (2018)",
        "Elevated LDL cholesterol managed with lifestyle and statin",
      ],
      currentSymptoms: ["Occasional mild headache in evenings"],
      routine: "Morning walk 6:30 AM · Meals 8:30 AM / 1:30 PM / 8 PM",
      assignedDoctorIds: ["arjun", "meera"],
      vitals: [
        { label: "Blood Pressure", value: "142/88 mmHg", recordedAt: offsetIso(-14) },
        { label: "Heart Rate", value: "72 bpm", recordedAt: offsetIso(-14) },
      ],
      reports: ["ECG_12lead.pdf", "Lipid_profile.pdf"],
      previousConsultations: [
        {
          id: "con-ramesh-1",
          date: offsetIso(-14),
          doctorId: "arjun",
          doctorName: "Dr. Arjun Rao",
          system: "Allopathy",
          summary: "Cardiology follow-up. Reviewed home blood pressure log and ECG.",
        },
      ],
    },
    {
      id: "pat-lakshmi",
      name: "Lakshmi Nair",
      age: 46,
      gender: "Female",
      phone: "+91 97401 33490",
      allergies: "None reported",
      conditions: "Hypothyroidism, Osteoarthritis (knee)",
      medicalHistory: ["Hypothyroidism (2020)", "Mild right knee osteoarthritis"],
      currentSymptoms: ["Morning stiffness in right knee"],
      routine: "Thyroid tablet before breakfast · Vegetarian diet",
      assignedDoctorIds: ["meera", "kavya"],
      vitals: [
        { label: "Blood Pressure", value: "122/78 mmHg", recordedAt: offsetIso(-21) },
        { label: "TSH", value: "3.1 mIU/L", recordedAt: offsetIso(-21) },
      ],
      reports: ["Thyroid_panel.pdf"],
      previousConsultations: [
        {
          id: "con-lakshmi-1",
          date: offsetIso(-21),
          doctorId: "meera",
          doctorName: "Dr. Meera Krishnan",
          system: "Allopathy",
          summary: "Routine thyroid review. Discussed joint-friendly exercises.",
        },
      ],
    },
    {
      id: "pat-suresh",
      name: "Suresh Patil",
      age: 41,
      gender: "Male",
      phone: "+91 96112 77820",
      allergies: "Not reported",
      conditions: "Functional dyspepsia, Stress-related insomnia",
      medicalHistory: ["Intermittent acidity and bloating since 2024"],
      currentSymptoms: ["Post-meal bloating", "Difficulty falling asleep"],
      routine: "Irregular dinner timings · High screen exposure at night",
      assignedDoctorIds: ["kavya"],
      vitals: [
        { label: "Blood Pressure", value: "118/76 mmHg", recordedAt: offsetIso(-10) },
        { label: "Pulse", value: "74 bpm", recordedAt: offsetIso(-10) },
      ],
      reports: [],
      previousConsultations: [
        {
          id: "con-suresh-1",
          date: offsetIso(-10),
          doctorId: "kavya",
          doctorName: "Dr. Kavya Hegde",
          system: "Ayurveda",
          summary:
            "Initial Ayurveda intake. Recommended regular meal timing and evening wind-down.",
        },
      ],
    },
  ];
}

export function createInitialPrescriptions(todayIso: string): DigitalPrescription[] {
  const offsetIso = (days: number) => {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
      ? new Date(`${todayIso}T12:00:00Z`)
      : new Date();
    base.setUTCDate(base.getUTCDate() + days);
    return base.toISOString().slice(0, 10);
  };
  return [
    {
      id: "rx-seed-ananya-1",
      prescriptionNumber: "CL-RX-DEMO-001",
      patientId: "pat-ananya",
      patientName: "Ananya Sharma",
      patientAge: 34,
      patientGender: "Female",
      doctorId: "meera",
      doctorName: "Dr. Meera Krishnan",
      doctorQualifications: "MBBS, MD (General Medicine)",
      doctorRegistrationNumber: "KMC-48219",
      system: "Allopathy",
      consultationDate: offsetIso(-7),
      diagnosis: "Type 2 diabetes mellitus — routine glycaemic maintenance",
      items: [
        {
          id: "seed-item-1",
          medicineName: "Metformin",
          medicineType: "Tablet",
          strength: "500 mg",
          dosage: "1 tablet",
          frequency: "Twice daily",
          route: "Oral",
          duration: "30 days",
          quantity: "60 tablets",
          foodTiming: "After food",
          instructions: "Take after breakfast and dinner with water.",
          refillAllowed: true,
        },
        {
          id: "seed-item-2",
          medicineName: "Vitamin D3",
          medicineType: "Capsule",
          strength: "60,000 IU",
          dosage: "1 capsule",
          frequency: "Once weekly",
          route: "Oral",
          duration: "8 weeks",
          quantity: "8 capsules",
          foodTiming: "After food",
          instructions: "Take after lunch every Monday.",
          refillAllowed: true,
        },
      ],
      clinicalNotes: "Continue glucose diary. Maintain balanced meals and post-meal walking.",
      followUpInstructions: "Bring HbA1c and 2-week glucose log to the next visit.",
      followUpDate: offsetIso(7),
      status: "finalized",
      approvalStatus: "Approved & Issued by Clinician",
      createdAt: `${offsetIso(-7)}T05:30:00.000Z`,
      updatedAt: `${offsetIso(-7)}T05:45:00.000Z`,
      finalizedAt: `${offsetIso(-7)}T05:45:00.000Z`,
    },
  ];
}

export const WORKSPACE_STORAGE_KEY = "careloop_workspace_data_v1";

export interface PersistedWorkspaceData {
  version: 1;
  customDoctors: DoctorProfile[];
  patientRecords: PatientClinicalRecord[];
  digitalPrescriptions: DigitalPrescription[];
  treatmentRequests: TreatmentPreferenceRequest[];
  ayurvedaReferrals: AyurvedaReferral[];
  ayurvedaConsultations: AyurvedaConsultation[];
  supportTickets: SupportTicket[];
}

export function readPersistedWorkspaceData(): Partial<PersistedWorkspaceData> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceData> | null;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      version: 1,
      customDoctors: Array.isArray(parsed.customDoctors) ? parsed.customDoctors : undefined,
      patientRecords: Array.isArray(parsed.patientRecords) ? parsed.patientRecords : undefined,
      digitalPrescriptions: Array.isArray(parsed.digitalPrescriptions)
        ? parsed.digitalPrescriptions
        : undefined,
      treatmentRequests: Array.isArray(parsed.treatmentRequests)
        ? parsed.treatmentRequests
        : undefined,
      ayurvedaReferrals: Array.isArray(parsed.ayurvedaReferrals)
        ? parsed.ayurvedaReferrals
        : undefined,
      ayurvedaConsultations: Array.isArray(parsed.ayurvedaConsultations)
        ? parsed.ayurvedaConsultations
        : undefined,
      supportTickets: Array.isArray(parsed.supportTickets) ? parsed.supportTickets : undefined,
    };
  } catch {
    return null;
  }
}

export function writePersistedWorkspaceData(data: PersistedWorkspaceData): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
