import type {
  Appointment,
  Audit,
  Breach,
  CareState,
  ConsentKey,
  Doctor,
  Medicine,
  Notice,
  Patient,
  Refill,
  Role,
  Task,
} from "./data";

const rawBase =
  (import.meta as { env?: Record<string, string | undefined> }).env?.["VITE_API_BASE_URL"] ?? "";
const API_BASE = rawBase.replace(/\/$/, "");
export const hasConfiguredBackendBase = API_BASE.length > 0;

// Access token kept strictly in JS memory (never localStorage or sessionStorage).
let memoryAccessToken: string | null = null;

export interface BackendAuthSession {
  email: string;
  role: Role;
  backendRole: string;
  name?: string;
}

export interface BackendDoctor {
  id: string;
  name: string;
  department: string;
  system: "ALLOPATHY" | "AYURVEDA";
  initials: string;
}

export interface BackendPatientProfile {
  id: string;
  name: string;
  age: number;
  phone: string;
  allergies?: string;
  conditions?: string;
  routine?: string;
  abhaId?: string;
  helperName?: string;
}

export interface BackendAppointment {
  id: string;
  patientId?: string;
  patientName?: string;
  doctorId: string;
  doctorName?: string;
  appointmentDate: string;
  slot: string;
  status: string;
  mode: string;
  risk: number;
  riskReasons?: string[];
  checkedIn?: boolean;
  queueToken?: string;
}

export interface BackendPrescription {
  id: string;
  doctorId: string;
  doctorName: string;
  system: "ALLOPATHY" | "AYURVEDA";
  status: string;
  followupDate?: string;
  followupType?: string;
  items: {
    id: string;
    drugName: string;
    dose: string;
    frequency: string;
    durationDays: number;
    refillAllowed: boolean;
    instructions: string;
  }[];
}

export interface BackendDoseLog {
  id: string;
  prescriptionItemId: string;
  drugName: string;
  dose: string;
  scheduledAt: string;
  status: "PENDING" | "TAKEN" | "MISSED";
}

export interface BackendRefill {
  id: string;
  patientName: string;
  prescriptionItemId: string;
  medicineName: string;
  dose: string;
  remainingQuantity: number;
  status: string;
  reason?: string;
  dispensing: string;
  stock: boolean;
  preferredPharmacy?: string;
}

export interface BackendFollowup {
  id: string;
  patientName: string;
  doctorName?: string;
  dueDate: string;
  followupType?: string;
  status: string;
  missedReason?: string;
  weekAfterCheckinStatus?: string;
}

export interface BackendTask {
  id: string;
  patientName?: string;
  title: string;
  status: "OPEN" | "DONE";
  priority: "ROUTINE" | "HIGH";
}

export interface BackendAuditLog {
  id: string;
  actorEmail: string;
  roleId: string;
  action: string;
  createdAt: string;
}

export interface BackendNotice {
  id: string;
  title: string;
  body: string;
  read: boolean;
}

export interface BackendBreach {
  id: string;
  title: string;
  detectedAt: string;
  status: string;
}

export interface BackendAssistantResponse {
  answer: string;
  source: string | null;
  emergency: boolean;
  refused: boolean;
  blockedAttack: boolean;
  language: string;
  disclaimer: string;
}

export interface BackendContextMaps {
  doctorBackendByFrontendId: Record<string, string>;
  doctorFrontendByBackendId: Record<string, string>;
  primaryFollowupId: string | null;
  doseIdsByMedId: Record<string, string>;
}

export function mapBackendRole(backendRole: string): Role {
  switch (backendRole.toUpperCase()) {
    case "DOCTOR":
      return "doctor";
    case "AYURVEDA":
    case "AYURVEDIC_PRACTITIONER":
      return "ayurveda";
    case "ADMIN":
      return "admin";
    case "PHARMACIST":
      return "pharmacist";
    case "WALK_IN":
      return "walkin";
    default:
      return "patient";
  }
}

export function mapFrontendRole(role: Role): string {
  switch (role) {
    case "doctor":
      return "DOCTOR";
    case "ayurveda":
      return "AYURVEDA";
    case "admin":
      return "ADMIN";
    case "pharmacist":
      return "PHARMACIST";
    case "walkin":
      return "WALK_IN";
    default:
      return "PATIENT";
  }
}

export function getInMemoryToken(): string | null {
  return memoryAccessToken;
}

export function clearInMemoryToken(): void {
  memoryAccessToken = null;
}

async function parseError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as {
      detail?: string;
      message?: string;
      title?: string;
    };
    return body.detail || body.message || body.title || `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status} ${res.statusText}`;
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}, retryOnAuth = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (memoryAccessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${memoryAccessToken}`);
  }
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && retryOnAuth && !path.startsWith("/api/v1/auth/")) {
    const refreshed = await refreshBackendSession();
    if (refreshed) {
      return apiFetch<T>(path, init, false);
    }
  }

  if (!res.ok) {
    throw new Error(await parseError(res));
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function checkBackendHealth(): Promise<{
  reachable: boolean;
  status: string;
}> {
  if (
    !hasConfiguredBackendBase &&
    typeof window !== "undefined" &&
    !["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)
  ) {
    return { reachable: false, status: "NO_SERVER_CONFIGURED" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch(`${API_BASE}/actuator/health`, {
      signal: controller.signal,
      credentials: "include",
    });
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return { reachable: false, status: res.ok ? "NO_BACKEND_JSON" : `HTTP ${res.status}` };
    }
    const data = (await res.json()) as { status?: string };
    if (!res.ok) {
      return { reachable: false, status: data.status ?? `HTTP ${res.status}` };
    }
    const normalized = (data.status ?? "").toUpperCase();
    return {
      reachable: normalized === "UP",
      status: normalized || "OFFLINE",
    };
  } catch {
    return { reachable: false, status: "OFFLINE" };
  } finally {
    clearTimeout(timer);
  }
}

export async function loginBackend(email: string, password: string): Promise<BackendAuthSession> {
  const data = await apiFetch<{
    accessToken: string;
    email: string;
    role: string;
    name?: string;
  }>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: email.trim(), password }),
  });
  memoryAccessToken = data.accessToken;
  return {
    email: data.email,
    role: mapBackendRole(data.role),
    backendRole: data.role,
    ...(data.name ? { name: data.name } : {}),
  };
}

export async function registerBackend(params: {
  email: string;
  password: string;
  role: Role;
  name: string;
}): Promise<BackendAuthSession> {
  const data = await apiFetch<{
    accessToken: string;
    email: string;
    role: string;
    name?: string;
  }>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: params.email.trim(),
      password: params.password,
      role: mapFrontendRole(params.role),
      name: params.name.trim(),
    }),
  });
  memoryAccessToken = data.accessToken;
  return {
    email: data.email,
    role: mapBackendRole(data.role),
    backendRole: data.role,
    ...(data.name ? { name: data.name } : { name: params.name.trim() }),
  };
}

export async function refreshBackendSession(): Promise<BackendAuthSession | null> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) {
      memoryAccessToken = null;
      return null;
    }
    const data = (await res.json()) as {
      accessToken: string;
      email: string;
      role: string;
      name?: string;
    };
    memoryAccessToken = data.accessToken;
    return {
      email: data.email,
      role: mapBackendRole(data.role),
      backendRole: data.role,
      ...(data.name ? { name: data.name } : {}),
    };
  } catch {
    memoryAccessToken = null;
    return null;
  }
}

export async function logoutBackend(): Promise<void> {
  try {
    await apiFetch("/api/v1/auth/logout", { method: "POST" }, false);
  } catch {
    // Always clear local token even if server is already unreachable
  } finally {
    memoryAccessToken = null;
  }
}

function mapApptStatus(status: string): Appointment["status"] {
  const upper = status.toUpperCase();
  if (upper === "CANCELLED") return "cancelled";
  if (upper === "COMPLETED") return "completed";
  if (upper === "MISSED") return "missed";
  return "confirmed";
}

function mapRefillStatus(status: string): Refill["status"] {
  switch (status.toUpperCase()) {
    case "APPROVED":
    case "READY":
    case "PICKED_UP":
    case "DELIVERY":
      return "approved";
    case "REJECTED":
      return "rejected";
    case "ASK_DOCTOR":
      return "ask doctor";
    case "DOCTOR_REAUTH":
    case "REQUESTED":
      return "doctor review";
    default:
      return "pharmacy review";
  }
}

function mapDoctorKey(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("meera")) return "meera";
  if (lower.includes("arjun")) return "arjun";
  if (lower.includes("kavya")) return "kavya";
  return lower.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "assigned";
}

export async function hydrateCareStateFromBackend(
  role: Role,
): Promise<{ patch: Partial<CareState>; maps: BackendContextMaps }> {
  const patch: Partial<CareState> = { role };
  const maps: BackendContextMaps = {
    doctorBackendByFrontendId: {},
    doctorFrontendByBackendId: {},
    primaryFollowupId: null,
    doseIdsByMedId: {},
  };

  try {
    const backendDocs = await apiFetch<BackendDoctor[]>("/api/v1/doctors");
    for (const d of backendDocs) {
      const feId = mapDoctorKey(d.name);
      maps.doctorBackendByFrontendId[feId] = d.id;
      maps.doctorFrontendByBackendId[d.id] = feId;
    }
  } catch {
    // Non-fatal fallback
  }

  try {
    const notices = await apiFetch<BackendNotice[]>("/api/v1/notifications");
    patch.notices = notices.map((n): Notice => ({
      id: n.id,
      title: n.title,
      body: n.body,
      read: n.read,
    }));
  } catch {
    // Keep existing notices if unavailable
  }

  if (role === "patient" || role === "walkin") {
    const [profileRes, consentRes, apptsRes, rxRes, dosesRes, refillsRes, followupsRes] =
      await Promise.allSettled([
        apiFetch<BackendPatientProfile>("/api/v1/patients/me"),
        role === "patient"
          ? apiFetch<Record<ConsentKey, boolean>>("/api/v1/consents")
          : Promise.reject(new Error("skip")),
        apiFetch<BackendAppointment[]>("/api/v1/appointments/my"),
        apiFetch<BackendPrescription[]>("/api/v1/prescriptions/my"),
        apiFetch<BackendDoseLog[]>("/api/v1/doses/my"),
        apiFetch<BackendRefill[]>("/api/v1/refills/my"),
        apiFetch<BackendFollowup[]>("/api/v1/followups/my"),
      ]);

    if (profileRes.status === "fulfilled") {
      const p = profileRes.value;
      const patient: Patient = {
        name: p.name,
        age: p.age,
        phone: p.phone,
        allergies: p.allergies ?? "",
        conditions: p.conditions ?? "",
        routine: p.routine ?? "",
        abha: p.abhaId ?? "",
        helper: p.helperName ?? "",
      };
      patch.patient = patient;
      if (role === "walkin") {
        patch.walkinGuestName = p.name;
      }
    }

    if (consentRes.status === "fulfilled") {
      patch.consent = {
        ...consentRes.value,
        marketing: consentRes.value.marketing ?? false,
      };
    }

    if (apptsRes.status === "fulfilled") {
      patch.appointments = apptsRes.value.map((a): Appointment => ({
        id: a.id,
        patient: a.patientName ?? patch.patient?.name ?? "Patient",
        doctorId:
          maps.doctorFrontendByBackendId[a.doctorId] ?? mapDoctorKey(a.doctorName ?? "Meera"),
        date: a.appointmentDate,
        slot: a.slot,
        status: mapApptStatus(a.status),
        mode: a.mode === "TELECONSULT" ? "Teleconsult" : "In person",
        risk: a.risk,
        reasons: a.riskReasons ?? [],
      }));
    }

    if (rxRes.status === "fulfilled") {
      const doseMap = new Map<string, BackendDoseLog>();
      if (dosesRes.status === "fulfilled") {
        for (const d of dosesRes.value) {
          doseMap.set(d.prescriptionItemId, d);
        }
      }
      const meds: Medicine[] = [];
      for (const rx of rxRes.value) {
        const active = rx.status.toUpperCase() === "ACTIVE";
        for (const item of rx.items) {
          const doseLog = doseMap.get(item.id);
          if (doseLog) {
            maps.doseIdsByMedId[item.id] = doseLog.id;
          }
          meds.push({
            id: item.id,
            name: item.drugName,
            dose: item.dose,
            frequency: item.frequency,
            timing: item.instructions,
            duration: `${item.durationDays} days`,
            system: rx.system === "AYURVEDA" ? "Ayurveda" : "Allopathy",
            active,
            refill: item.refillAllowed,
            status:
              doseLog?.status === "TAKEN"
                ? "taken"
                : doseLog?.status === "MISSED"
                  ? "missed"
                  : "pending",
            misses: doseLog?.status === "MISSED" ? 1 : 0,
          });
        }
      }
      if (meds.length > 0) patch.medicines = meds;
    }

    if (refillsRes.status === "fulfilled") {
      patch.refills = refillsRes.value.map((r): Refill => ({
        id: r.id,
        medicineId: r.prescriptionItemId,
        patient: r.patientName,
        status: mapRefillStatus(r.status),
        reason: r.reason ?? "",
        dispensing: r.dispensing,
        quantity: r.remainingQuantity,
        stock: r.stock,
        ...(r.preferredPharmacy ? { preferredPharmacy: r.preferredPharmacy } : {}),
      }));
    }

    if (followupsRes.status === "fulfilled" && followupsRes.value[0]) {
      const f = followupsRes.value[0];
      maps.primaryFollowupId = f.id;
      if (f.missedReason) {
        patch.followup = f.missedReason.toLowerCase().replace("_", " ");
      } else {
        patch.followup = f.status.toLowerCase();
      }
      if (f.weekAfterCheckinStatus) {
        patch.checkin = f.weekAfterCheckinStatus.toLowerCase();
      }
    }
  }

  if (role === "admin" || role === "doctor" || role === "pharmacist" || role === "ayurveda") {
    const [tasksRes, calendarRes, refillsRes, auditsRes, breachesRes] = await Promise.allSettled([
      apiFetch<BackendTask[]>("/api/v1/tasks"),
      role === "admin"
        ? apiFetch<BackendAppointment[]>("/api/v1/appointments/calendar")
        : role === "doctor"
          ? apiFetch<BackendAppointment[]>("/api/v1/appointments/my")
          : Promise.reject(new Error("skip")),
      role === "pharmacist"
        ? apiFetch<BackendRefill[]>("/api/v1/refills")
        : Promise.reject(new Error("skip")),
      role === "admin"
        ? apiFetch<BackendAuditLog[]>("/api/v1/audits")
        : Promise.reject(new Error("skip")),
      role === "admin"
        ? apiFetch<BackendBreach[]>("/api/v1/breaches")
        : Promise.reject(new Error("skip")),
    ]);

    if (tasksRes.status === "fulfilled") {
      patch.tasks = tasksRes.value.map((t): Task => ({
        id: t.id,
        patient: t.patientName ?? "Outpatient",
        title: t.title,
        status: t.status === "DONE" ? "done" : "open",
        priority: t.priority === "HIGH" ? "high" : "routine",
      }));
    }

    if (calendarRes.status === "fulfilled") {
      patch.appointments = calendarRes.value.map((a): Appointment => ({
        id: a.id,
        patient: a.patientName ?? "Patient",
        doctorId:
          maps.doctorFrontendByBackendId[a.doctorId] ?? mapDoctorKey(a.doctorName ?? "Meera"),
        date: a.appointmentDate,
        slot: a.slot,
        status: mapApptStatus(a.status),
        mode: a.mode === "TELECONSULT" ? "Teleconsult" : "In person",
        risk: a.risk,
        reasons: a.riskReasons ?? [],
      }));
    }

    if (refillsRes.status === "fulfilled") {
      patch.refills = refillsRes.value.map((r): Refill => ({
        id: r.id,
        medicineId: r.prescriptionItemId,
        patient: r.patientName,
        status: mapRefillStatus(r.status),
        reason: r.reason ?? "",
        dispensing: r.dispensing,
        quantity: r.remainingQuantity,
        stock: r.stock,
        ...(r.preferredPharmacy ? { preferredPharmacy: r.preferredPharmacy } : {}),
      }));
    }

    if (auditsRes.status === "fulfilled") {
      patch.audit = auditsRes.value.map((a): Audit => ({
        id: a.id,
        role: mapBackendRole(a.roleId),
        time: a.createdAt,
        action: `${a.action} (${a.actorEmail})`,
      }));
    }

    if (breachesRes.status === "fulfilled") {
      patch.breaches = breachesRes.value.map((b): Breach => ({
        id: b.id,
        title: b.title,
        detected: new Date(b.detectedAt).getTime(),
        status: b.status.toUpperCase() === "REPORTED" ? "reported" : "investigating",
      }));
    }
  }

  return { patch, maps };
}

export async function syncBackendConsent(consent: Record<ConsentKey, boolean>) {
  return apiFetch<Record<ConsentKey, boolean>>("/api/v1/consents", {
    method: "PUT",
    body: JSON.stringify(consent),
  });
}

export async function syncBackendProfile(patient: Patient) {
  return apiFetch<BackendPatientProfile>("/api/v1/patients/me", {
    method: "PUT",
    body: JSON.stringify({
      name: patient.name,
      age: patient.age,
      phone: patient.phone,
      allergies: patient.allergies,
      conditions: patient.conditions,
      routine: patient.routine,
      abhaId: patient.abha,
      helperName: patient.helper,
    }),
  });
}

export async function syncBackendBookAppointment(params: {
  doctorBackendId: string;
  date: string;
  slot: string;
  mode: string;
}) {
  return apiFetch<BackendAppointment>("/api/v1/appointments", {
    method: "POST",
    body: JSON.stringify({
      doctorId: params.doctorBackendId,
      appointmentDate: params.date,
      slot: params.slot,
      mode: params.mode.toUpperCase().includes("TELE") ? "TELECONSULT" : "IN_PERSON",
    }),
  });
}

export async function syncBackendCancelAppointment(id: string, reason?: string) {
  return apiFetch<BackendAppointment>(`/api/v1/appointments/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason: reason ?? "Cancelled by user" }),
  });
}

export async function syncBackendRescheduleAppointment(id: string, date: string, slot: string) {
  return apiFetch<BackendAppointment>(`/api/v1/appointments/${encodeURIComponent(id)}/reschedule`, {
    method: "PUT",
    body: JSON.stringify({ appointmentDate: date, slot }),
  });
}

export async function syncBackendSubmitIntake(
  answers: Record<string, string>,
  appointmentId?: string,
) {
  return apiFetch("/api/v1/intake", {
    method: "POST",
    body: JSON.stringify({
      appointmentId: appointmentId ?? null,
      complaint: answers["complaint"] || "Pre-visit check-in",
      duration: answers["duration"] || "Not specified",
      severity: answers["symptomSeverity"] ?? "",
      allergies: answers["allergies"] ?? "",
      medicines: answers["currentMedicines"] ?? "",
      history: answers["history"] ?? "",
      recentChanges: answers["recentChanges"] ?? "",
      sleepPattern: answers["sleep"] ?? "",
      appetite: answers["appetite"] ?? "",
      concerns: answers["concerns"] ?? "",
    }),
  });
}

export async function syncBackendLogDose(doseId: string, status: "taken" | "missed") {
  return apiFetch(`/api/v1/doses/${encodeURIComponent(doseId)}/log`, {
    method: "POST",
    body: JSON.stringify({ status: status.toUpperCase() }),
  });
}

export async function syncBackendRequestRefill(
  prescriptionItemId: string,
  preferredPharmacy?: string,
) {
  return apiFetch("/api/v1/refills", {
    method: "POST",
    body: JSON.stringify({
      prescriptionItemId,
      preferredPharmacy: preferredPharmacy || "Janatha Pharmacy",
    }),
  });
}

export async function syncBackendMissedReason(followupId: string, reason: string) {
  const mapped = reason.trim().toUpperCase().replace(/\s+/g, "_");
  return apiFetch(`/api/v1/followups/${encodeURIComponent(followupId)}/missed-reason`, {
    method: "POST",
    body: JSON.stringify({ reason: mapped }),
  });
}

export async function syncBackendWeekCheckin(followupId: string, status: string) {
  return apiFetch(`/api/v1/followups/${encodeURIComponent(followupId)}/checkin`, {
    method: "POST",
    body: JSON.stringify({ status: status.trim().toUpperCase() }),
  });
}

export async function syncBackendTaskComplete(taskId: string) {
  return apiFetch(`/api/v1/tasks/${encodeURIComponent(taskId)}/complete`, {
    method: "PATCH",
  });
}

export async function syncBackendBreachRecord(title: string) {
  return apiFetch<BackendBreach>("/api/v1/breaches", {
    method: "POST",
    body: JSON.stringify({ title, severity: "MEDIUM", details: "Recorded via CareLoop console" }),
  });
}

export async function syncBackendBreachReport(id: string) {
  return apiFetch<BackendBreach>(`/api/v1/breaches/${encodeURIComponent(id)}/report`, {
    method: "POST",
  });
}

export async function askBackendAssistant(question: string, language: string) {
  return apiFetch<BackendAssistantResponse>("/api/v1/assistant/ask", {
    method: "POST",
    body: JSON.stringify({ question, language }),
  });
}

export async function triageBackendWalkin(symptomText: string) {
  return apiFetch<{
    emergency: boolean;
    suggestedDepartment: string;
    guidance: string;
    consultScope: string;
    refundPolicy: string;
  }>("/api/v1/walkin/symptom-chat", {
    method: "POST",
    body: JSON.stringify({ symptomText }),
  });
}

export interface BackendPrescriptionDocItem {
  rawLine: string;
  medicineName: string;
  writtenDosage: string | null;
  writtenFrequency: string | null;
  duration: string | null;
  instructions: string | null;
  uncertain: boolean;
  missingFields: string[];
}

export interface BackendPrescriptionDocumentDto {
  id: string;
  documentId: string;
  patientId: string;
  originalFilename: string;
  contentType: string;
  fileSizeBytes: number;
  aiProcessingConsent: boolean;
  processingStatus: "UPLOADED" | "PROCESSED" | "UNREADABLE" | "REJECTED_INJECTION" | "FAILED";
  needsReupload: boolean;
  unreadableReason: string | null;
  extractedRawText: string;
  extractedItems: BackendPrescriptionDocItem[];
  uncertainFields: string[];
  safetyFlags: string[];
  explanationEn: string;
  explanationKn: string;
  explanationHi: string;
  activeLanguage: string;
  activeExplanation: string;
  clinicianVerificationNotice: string;
  createdAt: string;
}

export interface BackendTtsAudioResponse {
  available: boolean;
  provider: string;
  language: string;
  mimeType: string | null;
  audioBase64: string | null;
  fallbackTextOnly: boolean;
  message: string;
}

export async function uploadPrescriptionDocumentBackend(
  file: File,
  aiProcessingConsent: boolean,
  language: string,
) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("aiProcessingConsent", String(aiProcessingConsent));
  formData.append("language", language.toUpperCase());
  return apiFetch<BackendPrescriptionDocumentDto>("/api/v1/prescriptions/documents/upload", {
    method: "POST",
    body: formData,
  });
}

export async function listPrescriptionDocumentsBackend(language: string) {
  return apiFetch<BackendPrescriptionDocumentDto[]>(
    `/api/v1/prescriptions/documents?language=${encodeURIComponent(language.toUpperCase())}`,
  );
}

export async function explainPrescriptionDocumentBackend(
  id: string,
  language: string,
  aiProcessingConsent: boolean,
) {
  return apiFetch<BackendPrescriptionDocumentDto>(
    `/api/v1/prescriptions/documents/${encodeURIComponent(id)}/explain`,
    {
      method: "POST",
      body: JSON.stringify({ language: language.toUpperCase(), aiProcessingConsent }),
    },
  );
}

export async function synthesizePrescriptionTtsBackend(id: string, language: string) {
  return apiFetch<BackendTtsAudioResponse>(
    `/api/v1/prescriptions/documents/${encodeURIComponent(id)}/tts?language=${encodeURIComponent(language.toUpperCase())}`,
    {
      method: "POST",
    },
  );
}

export interface BackendApprovedSource {
  id: string;
  organization: string;
  domain: string;
  seedUrl: string;
  category: string;
  description: string;
}

export interface BackendCrawledCitation {
  url: string;
  domain: string;
  title: string;
  publishedDate: string | null;
  missingPublicationDate: boolean;
  staleSource: boolean;
  retrievedAt: string;
  excerpt: string;
  contentHash: string;
}

export interface BackendTopicFinding {
  topic: string;
  sourceStatements: string[];
  aiSummary: string;
  citationUrls: string[];
}

export interface BackendResearchWarning {
  code: string;
  message: string;
  url: string | null;
}

export interface BackendWebResearchResponse {
  id: string;
  query: string;
  status: "COMPLETED" | "NO_RESULTS" | "REJECTED" | "ERROR";
  topicGroups: BackendTopicFinding[];
  citations: BackendCrawledCitation[];
  warnings: BackendResearchWarning[];
  disclaimer: string;
  retrievedAt: string;
}

export async function listApprovedResearchSourcesBackend() {
  return apiFetch<BackendApprovedSource[]>("/api/v1/research/sources");
}

export async function runWebResearchBackend(query: string, targetUrls?: string[], language = "en") {
  return apiFetch<BackendWebResearchResponse>("/api/v1/research/query", {
    method: "POST",
    body: JSON.stringify({
      query,
      targetUrls: targetUrls && targetUrls.length > 0 ? targetUrls : undefined,
      language: language.toUpperCase(),
    }),
  });
}

export async function getWebResearchHistoryBackend() {
  return apiFetch<BackendWebResearchResponse[]>("/api/v1/research/history");
}

export type { Doctor };
