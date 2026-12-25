import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
  type Dispatch,
} from "react";
import { toast } from "sonner";
import {
  careReducer,
  doctors as seedDoctors,
  demoDate,
  initialState,
  scoreMissedVisitRisk,
  validateAppointmentBooking,
  type Appointment,
  type CareState,
  type CareAction,
  type ConsentHistoryEntry,
  type ConsentKey,
  type Notice,
  type Role,
} from "./data";
import {
  computePrescriptionSignature,
  createDoctorProfileFromAuth,
  createInitialPatientRecords,
  createInitialPrescriptions,
  createTicketId,
  readPersistedWorkspaceData,
  slugifyId,
  validateSupportTicket,
  writePersistedWorkspaceData,
  type AyurvedaConsultation,
  type AyurvedaReferral,
  type DigitalPrescription,
  type DoctorProfile,
  type PatientClinicalRecord,
  type SupportCategory,
  type SupportTicket,
  type SupportTicketStatus,
  type TreatmentPreferenceRequest,
  type TreatmentRequestStatus,
} from "./clinical-records";
import type { AiDoctorBrief } from "./clinical-brief";
import { translations, en, type Language, type TextKey } from "./translations";
import {
  checkBackendHealth,
  hasConfiguredBackendBase,
  hydrateCareStateFromBackend,
  loginBackend,
  logoutBackend,
  registerBackend,
  syncBackendBookAppointment,
  syncBackendBreachRecord,
  syncBackendBreachReport,
  syncBackendCancelAppointment,
  syncBackendConsent,
  syncBackendLogDose,
  syncBackendMissedReason,
  syncBackendProfile,
  syncBackendRequestRefill,
  syncBackendRescheduleAppointment,
  syncBackendSubmitIntake,
  syncBackendTaskComplete,
  syncBackendWeekCheckin,
  type BackendContextMaps,
} from "./api";

export type SessionMode = "demo" | "backend";
export type SessionAuthType = "demo" | "credentials" | "signup" | "backend";

export interface ConsentSaveResult {
  ok: boolean;
  unchanged?: boolean;
  error?: string;
  pendingSync?: Promise<void>;
}

export interface BookingSaveResult {
  ok: boolean;
  code?: "pastDate" | "slotUnavailable" | "unauthorized" | "storageError";
  error?: string;
  pendingSync?: Promise<void>;
}

export interface ActiveUserIdentity {
  id: string;
  name: string;
  email: string | null;
  role: Role | null;
  initials: string;
  department?: string;
  system?: "Allopathy" | "Ayurveda";
  qualifications?: string;
  registrationNumber?: string;
}

export interface SaveDigitalRxResult {
  ok: boolean;
  prescription?: DigitalPrescription;
  error?: string;
  duplicate?: boolean;
}

export interface SaveSupportTicketResult {
  ok: boolean;
  ticket?: SupportTicket;
  errors?: string[];
}

interface Context {
  state: CareState;
  dispatch: Dispatch<CareAction>;
  saveConsent: (key: ConsentKey, value: boolean) => ConsentSaveResult;
  saveAppointment: (appointment: Appointment) => BookingSaveResult;
  saveReschedule: (id: string, date: string, slot: string) => BookingSaveResult;
  language: Language;
  setLanguage: (l: Language) => void;
  t: (key: TextKey) => string;
  sessionMode: SessionMode;
  sessionAuthType: SessionAuthType;
  isRoleLocked: boolean;
  authUserEmail: string | null;
  authUserName: string | null;
  backendOnline: boolean | null;
  backendStatus: string;
  checkBackend: () => Promise<boolean>;
  signInLocalAccount: (params: {
    role: Role;
    email: string;
    mode: "credentials" | "signup";
    name?: string;
    qualifications?: string;
    registrationNumber?: string;
    department?: string;
  }) => void;
  signInWithBackend: (email: string, password: string) => Promise<Role>;
  registerWithBackend: (params: {
    email: string;
    password: string;
    role: Role;
    name: string;
  }) => Promise<Role>;
  signOutSession: () => Promise<void>;
  // Dynamic identity & clinical records
  allDoctors: DoctorProfile[];
  activeDoctorProfile: DoctorProfile | null;
  activeUser: ActiveUserIdentity;
  updateActiveDoctorProfile: (patch: {
    name?: string;
    department?: string;
    qualifications?: string;
    registrationNumber?: string;
  }) => void;
  patientRecords: PatientClinicalRecord[];
  aiBriefs: Record<string, AiDoctorBrief>;
  setAiBrief: (brief: AiDoctorBrief) => void;
  digitalPrescriptions: DigitalPrescription[];
  saveDigitalPrescription: (rx: DigitalPrescription) => SaveDigitalRxResult;
  treatmentRequests: TreatmentPreferenceRequest[];
  submitTreatmentRequest: (input: {
    currentPrescriptionId?: string;
    currentPrescriptionSummary: string;
    preferredSystem: "Ayurvedic Medicine" | "Allopathic / Modern Medicine";
    reason: string;
    comments: string;
    assignedDoctorId?: string;
    assignedDoctorName?: string;
  }) => TreatmentPreferenceRequest;
  decideTreatmentRequest: (input: {
    requestId: string;
    status: TreatmentRequestStatus;
    clinicalNotes: string;
    practitionerId?: string;
  }) => { ok: boolean; referral?: AyurvedaReferral };
  ayurvedaReferrals: AyurvedaReferral[];
  updateAyurvedaReferral: (input: {
    referralId: string;
    status: AyurvedaReferral["status"];
    outcomeSummary: string;
  }) => void;
  ayurvedaConsultations: AyurvedaConsultation[];
  addAyurvedaConsultation: (consult: AyurvedaConsultation) => void;
  supportTickets: SupportTicket[];
  createSupportTicket: (input: {
    userName: string;
    contactEmail: string;
    category: SupportCategory;
    subject: string;
    description: string;
  }) => SaveSupportTicketResult;
  updateSupportTicketStatus: (input: {
    ticketId: string;
    status: SupportTicketStatus;
    staffResponse?: string;
  }) => void;
  visibleNotices: Notice[];
  addTargetedNotice: (notice: Omit<Notice, "id" | "read" | "createdAt">) => void;
  markNoticeRead: (id: string) => void;
  markAllNoticesRead: () => void;
}

const CareContext = createContext<Context | null>(null);

const LANG_STORAGE_KEY = "careloop_lang";
export const ROLE_STORAGE_KEY = "careloop_demo_role";
export const AUTH_TYPE_STORAGE_KEY = "careloop_auth_type";
export const AUTH_EMAIL_STORAGE_KEY = "careloop_auth_email";
export const AUTH_NAME_STORAGE_KEY = "careloop_auth_name";
export const LOCAL_ACCOUNTS_STORAGE_KEY = "careloop_local_accounts";
export const CONSENT_STORAGE_KEY = "careloop_demo_consent";
export const APPOINTMENTS_STORAGE_KEY = "careloop_demo_appointments";
export const REFILLS_STORAGE_KEY = "careloop_demo_refills";

export const NOTICES_STORAGE_KEY = "careloop_notices_v1";
export const BRIEFS_STORAGE_KEY = "careloop_briefs_v1";

const VALID_ROLES = new Set<Role>([
  "patient",
  "doctor",
  "admin",
  "pharmacist",
  "walkin",
  "ayurveda",
]);
const VALID_AUTH_TYPES = new Set<SessionAuthType>(["demo", "credentials", "signup", "backend"]);
const VALID_APPT_STATUSES = new Set<Appointment["status"]>([
  "confirmed",
  "cancelled",
  "completed",
  "missed",
]);
const CONSENT_KEYS: ConsentKey[] = [
  "reminders",
  "recording",
  "careTeam",
  "pharmacy",
  "family",
  "marketing",
];

function readStoredLanguage(): Language {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "en" || saved === "kn" || saved === "hi") return saved;
  } catch {
    // ignore storage errors in restricted contexts
  }
  return "en";
}

function readStoredDemoRole(): Role | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(ROLE_STORAGE_KEY);
    if (saved && VALID_ROLES.has(saved as Role)) {
      return saved as Role;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeStoredDemoRole(role: Role | null) {
  if (typeof window === "undefined") return;
  try {
    if (role) {
      window.localStorage.setItem(ROLE_STORAGE_KEY, role);
    } else {
      window.localStorage.removeItem(ROLE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function readStoredAuthMeta(): {
  authType: SessionAuthType;
  email: string | null;
  name: string | null;
} {
  if (typeof window === "undefined") return { authType: "demo", email: null, name: null };
  try {
    const rawType = window.localStorage.getItem(AUTH_TYPE_STORAGE_KEY) as SessionAuthType | null;
    const authType: SessionAuthType = rawType && VALID_AUTH_TYPES.has(rawType) ? rawType : "demo";
    const email = window.localStorage.getItem(AUTH_EMAIL_STORAGE_KEY);
    const name = window.localStorage.getItem(AUTH_NAME_STORAGE_KEY);
    return {
      authType,
      email: email && email.trim() ? email.trim() : null,
      name: name && name.trim() ? name.trim() : null,
    };
  } catch {
    return { authType: "demo", email: null, name: null };
  }
}

function writeStoredAuthMeta(meta: {
  authType: SessionAuthType | null;
  email?: string | null;
  name?: string | null;
}) {
  if (typeof window === "undefined") return;
  try {
    if (!meta.authType || meta.authType === "demo") {
      window.localStorage.removeItem(AUTH_TYPE_STORAGE_KEY);
      window.localStorage.removeItem(AUTH_EMAIL_STORAGE_KEY);
      window.localStorage.removeItem(AUTH_NAME_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(AUTH_TYPE_STORAGE_KEY, meta.authType);
    if (meta.email) {
      window.localStorage.setItem(AUTH_EMAIL_STORAGE_KEY, meta.email);
    } else {
      window.localStorage.removeItem(AUTH_EMAIL_STORAGE_KEY);
    }
    if (meta.name) {
      window.localStorage.setItem(AUTH_NAME_STORAGE_KEY, meta.name);
    } else {
      window.localStorage.removeItem(AUTH_NAME_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export interface LocalAccountProfile {
  name: string;
  role: Role;
  qualifications?: string;
  registrationNumber?: string;
  department?: string;
}

export function deriveDisplayNameFromIdentifier(identifier: string): string {
  const clean = identifier.trim();
  if (!clean) return "CareLoop User";
  const localPart = (clean.includes("@") ? clean.split("@")[0] : clean) ?? clean;
  const parts = localPart
    .split(/[._-]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 1) {
    return parts
      .map((part) => (/^\d+$/.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1)))
      .join(" ");
  }
  return localPart;
}

export function readLocalAccountProfile(identifier: string): LocalAccountProfile | null {
  if (typeof window === "undefined") return null;
  const key = identifier.trim().toLowerCase();
  if (!key) return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const entry = parsed?.[key];
    if (!entry || typeof entry !== "object") return null;
    const rec = entry as Record<string, unknown>;
    if (
      typeof rec["name"] === "string" &&
      rec["name"].trim() &&
      VALID_ROLES.has(rec["role"] as Role)
    ) {
      return {
        name: rec["name"].trim(),
        role: rec["role"] as Role,
        ...(typeof rec["qualifications"] === "string" && rec["qualifications"].trim()
          ? { qualifications: rec["qualifications"].trim() }
          : {}),
        ...(typeof rec["registrationNumber"] === "string" && rec["registrationNumber"].trim()
          ? { registrationNumber: rec["registrationNumber"].trim() }
          : {}),
        ...(typeof rec["department"] === "string" && rec["department"].trim()
          ? { department: rec["department"].trim() }
          : {}),
      };
    }
  } catch {
    // ignore malformed storage
  }
  return null;
}

function writeLocalAccountProfile(identifier: string, profile: LocalAccountProfile): void {
  if (typeof window === "undefined") return;
  const key = identifier.trim().toLowerCase();
  if (!key || !profile.name.trim()) return;
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_STORAGE_KEY);
    const existing = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const next = {
      ...(existing && typeof existing === "object" ? existing : {}),
      [key]: {
        name: profile.name.trim(),
        role: profile.role,
        ...(profile.qualifications ? { qualifications: profile.qualifications } : {}),
        ...(profile.registrationNumber ? { registrationNumber: profile.registrationNumber } : {}),
        ...(profile.department ? { department: profile.department } : {}),
      },
    };
    window.localStorage.setItem(LOCAL_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

const DEFAULT_DOCTOR_CREDENTIALS: Record<
  string,
  { qualifications: string; registrationNumber: string }
> = {
  meera: { qualifications: "MBBS, MD (General Medicine)", registrationNumber: "KMC-48219" },
  arjun: { qualifications: "MBBS, DM (Cardiology)", registrationNumber: "KMC-51042" },
  kavya: { qualifications: "BAMS, MD (Ayurveda)", registrationNumber: "KAUPB-19344" },
};

const SEED_DOCTOR_PROFILES: DoctorProfile[] = seedDoctors.map((d) => ({
  ...d,
  qualifications: DEFAULT_DOCTOR_CREDENTIALS[d.id]?.qualifications,
  registrationNumber: DEFAULT_DOCTOR_CREDENTIALS[d.id]?.registrationNumber,
  isCustom: false,
}));

function readStoredNotices(): Notice[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(NOTICES_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (n): n is Notice =>
        Boolean(n) &&
        typeof n === "object" &&
        typeof (n as Notice).id === "string" &&
        typeof (n as Notice).title === "string" &&
        typeof (n as Notice).body === "string" &&
        typeof (n as Notice).read === "boolean",
    );
  } catch {
    return null;
  }
}

function writeStoredNotices(notices: Notice[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NOTICES_STORAGE_KEY, JSON.stringify(notices.slice(0, 80)));
  } catch {
    // ignore
  }
}

function readStoredBriefs(): Record<string, AiDoctorBrief> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(BRIEFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, AiDoctorBrief>) : {};
  } catch {
    return {};
  }
}

function writeStoredBriefs(briefs: Record<string, AiDoctorBrief>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BRIEFS_STORAGE_KEY, JSON.stringify(briefs));
  } catch {
    // ignore
  }
}

function remapPatientRecordOwner(
  stateSlice: {
    appointments?: Appointment[];
    refills?: CareState["refills"];
    tasks?: CareState["tasks"];
  },
  fromName: string,
  toName: string,
) {
  if (!toName || fromName === toName) return {};
  return {
    ...(stateSlice.appointments
      ? {
          appointments: stateSlice.appointments.map((a) =>
            a.patient === fromName ? { ...a, patient: toName } : a,
          ),
        }
      : {}),
    ...(stateSlice.refills
      ? {
          refills: stateSlice.refills.map((r) =>
            r.patient === fromName ? { ...r, patient: toName } : r,
          ),
        }
      : {}),
    ...(stateSlice.tasks
      ? {
          tasks: stateSlice.tasks.map((tItem) =>
            tItem.patient === fromName ? { ...tItem, patient: toName } : tItem,
          ),
        }
      : {}),
  };
}

interface StoredConsentPayload {
  consent: Record<ConsentKey, boolean>;
  history: ConsentHistoryEntry[];
}

function readStoredConsent(): StoredConsentPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as { consent?: Record<string, unknown>; history?: unknown };
    if (!obj.consent || typeof obj.consent !== "object") return null;

    const consent = { ...initialState.consent };
    for (const key of CONSENT_KEYS) {
      if (typeof obj.consent[key] === "boolean") {
        consent[key] = obj.consent[key];
      }
    }

    const history: ConsentHistoryEntry[] = Array.isArray(obj.history)
      ? obj.history
          .filter((item): item is ConsentHistoryEntry => {
            if (!item || typeof item !== "object") return false;
            const entry = item as Record<string, unknown>;
            return (
              typeof entry["id"] === "string" &&
              CONSENT_KEYS.includes(entry["key"] as ConsentKey) &&
              typeof entry["value"] === "boolean" &&
              typeof entry["timestamp"] === "string" &&
              VALID_ROLES.has(entry["role"] as Role)
            );
          })
          .slice(0, 50)
      : [];

    return { consent, history };
  } catch {
    return null;
  }
}

function writeStoredConsent(payload: StoredConsentPayload): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(payload));
}

function readStoredAppointments(): Appointment[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(APPOINTMENTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    const valid = parsed.filter((item): item is Appointment => {
      if (!item || typeof item !== "object") return false;
      const a = item as Record<string, unknown>;
      return (
        typeof a["id"] === "string" &&
        typeof a["patient"] === "string" &&
        typeof a["doctorId"] === "string" &&
        typeof a["date"] === "string" &&
        typeof a["slot"] === "string" &&
        VALID_APPT_STATUSES.has(a["status"] as Appointment["status"]) &&
        typeof a["mode"] === "string" &&
        typeof a["risk"] === "number" &&
        Array.isArray(a["reasons"])
      );
    });
    return valid;
  } catch {
    return null;
  }
}

function writeStoredAppointments(appointments: Appointment[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(APPOINTMENTS_STORAGE_KEY, JSON.stringify(appointments));
}

function readStoredRefills(): CareState["refills"] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(REFILLS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    const valid = parsed.filter((item): item is CareState["refills"][number] => {
      if (!item || typeof item !== "object") return false;
      const r = item as Record<string, unknown>;
      return (
        typeof r["id"] === "string" &&
        typeof r["medicineId"] === "string" &&
        typeof r["patient"] === "string" &&
        typeof r["status"] === "string" &&
        typeof r["stock"] === "boolean"
      );
    });
    return valid;
  } catch {
    return null;
  }
}

function writeStoredRefills(refills: CareState["refills"]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REFILLS_STORAGE_KEY, JSON.stringify(refills));
  } catch {
    // ignore storage errors
  }
}

function readStoredHydrationPatch(): Partial<CareState> | null {
  const storedRole = readStoredDemoRole();
  const storedConsent = readStoredConsent();
  const storedAppointments = readStoredAppointments();
  const storedRefills = readStoredRefills();

  if (!storedRole && !storedConsent && !storedAppointments && !storedRefills) {
    return null;
  }

  const patch: Partial<CareState> = {};
  if (storedRole) {
    patch.role = storedRole;
  }
  if (storedAppointments) {
    patch.appointments = storedAppointments;
  }
  if (storedRefills) {
    patch.refills = storedRefills;
  }
  if (storedConsent) {
    patch.consent = storedConsent.consent;
    patch.consentHistory = storedConsent.history;
    if (!storedConsent.consent.reminders) {
      const baseAppointments = patch.appointments ?? initialState.appointments;
      patch.appointments = baseAppointments.map((a) => {
        if (a.patient !== initialState.patient.name || a.status !== "confirmed") return a;
        const assessed = scoreMissedVisitRisk({
          priorMissedVisits: 0,
          remindersEnabled: false,
          mode: a.mode,
          distanceKm: 3,
          leadDays: 2,
        });
        return { ...a, risk: assessed.score, reasons: assessed.topReasons };
      });
    }
  }
  return patch;
}

export function CareProvider({ children }: { children: ReactNode }) {
  const [state, rawDispatch] = useReducer(careReducer, undefined, () =>
    structuredClone(initialState),
  );
  const [language, setLanguageState] = useState<Language>("en");
  const [sessionMode, setSessionMode] = useState<SessionMode>("demo");
  const [sessionAuthType, setSessionAuthType] = useState<SessionAuthType>("demo");
  const [authUserEmail, setAuthUserEmail] = useState<string | null>(null);
  const [authUserName, setAuthUserName] = useState<string | null>(null);
  const lockedRoleRef = useRef<Role | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(
    hasConfiguredBackendBase ? null : false,
  );
  const [backendStatus, setBackendStatus] = useState<string>(
    hasConfiguredBackendBase ? "Checking..." : "OFFLINE",
  );
  const mapsRef = useRef<BackendContextMaps>({
    doctorBackendByFrontendId: {},
    doctorFrontendByBackendId: {},
    primaryFollowupId: null,
    doseIdsByMedId: {},
  });

  const [customDoctors, setCustomDoctors] = useState<DoctorProfile[]>([]);
  const [patientRecords, setPatientRecords] = useState<PatientClinicalRecord[]>(() =>
    createInitialPatientRecords(demoDate),
  );
  const [aiBriefs, setAiBriefs] = useState<Record<string, AiDoctorBrief>>({});
  const [digitalPrescriptions, setDigitalPrescriptions] = useState<DigitalPrescription[]>(() =>
    createInitialPrescriptions(demoDate),
  );
  const [treatmentRequests, setTreatmentRequests] = useState<TreatmentPreferenceRequest[]>([]);
  const [ayurvedaReferrals, setAyurvedaReferrals] = useState<AyurvedaReferral[]>([]);
  const [ayurvedaConsultations, setAyurvedaConsultations] = useState<AyurvedaConsultation[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [workspaceHydrated, setWorkspaceHydrated] = useState(false);

  useEffect(() => {
    const storedLang = readStoredLanguage();
    if (storedLang !== "en") {
      setLanguageState(storedLang);
    }
    const storedWs = readPersistedWorkspaceData();
    const initialCustomDocs = storedWs?.customDoctors ?? [];
    if (storedWs?.customDoctors) setCustomDoctors(storedWs.customDoctors);
    if (storedWs?.patientRecords && storedWs.patientRecords.length > 0) {
      setPatientRecords(storedWs.patientRecords);
    }
    if (storedWs?.digitalPrescriptions) {
      setDigitalPrescriptions(storedWs.digitalPrescriptions);
    }
    if (storedWs?.treatmentRequests) setTreatmentRequests(storedWs.treatmentRequests);
    if (storedWs?.ayurvedaReferrals) setAyurvedaReferrals(storedWs.ayurvedaReferrals);
    if (storedWs?.ayurvedaConsultations) setAyurvedaConsultations(storedWs.ayurvedaConsultations);
    if (storedWs?.supportTickets) setSupportTickets(storedWs.supportTickets);
    setAiBriefs(readStoredBriefs());
    setWorkspaceHydrated(true);

    const authMeta = readStoredAuthMeta();
    const patch = readStoredHydrationPatch();
    const storedNotices = readStoredNotices();
    if (storedNotices && storedNotices.length > 0) {
      if (patch) {
        patch.notices = storedNotices;
      } else {
        rawDispatch({ type: "hydrate", state: { notices: storedNotices } });
      }
    }
    if (authMeta.authType !== "demo" && patch?.role) {
      const savedAccount = authMeta.email ? readLocalAccountProfile(authMeta.email) : null;
      const resolvedName =
        authMeta.name ??
        savedAccount?.name ??
        (authMeta.email ? deriveDisplayNameFromIdentifier(authMeta.email) : null);
      lockedRoleRef.current = patch.role;
      setSessionAuthType(authMeta.authType);
      setAuthUserEmail(authMeta.email);
      setAuthUserName(resolvedName);
      if (authMeta.authType === "backend") {
        setSessionMode("backend");
      }
      if ((patch.role === "doctor" || patch.role === "ayurveda") && resolvedName) {
        const docProfile = createDoctorProfileFromAuth({
          name: resolvedName,
          email: authMeta.email ?? undefined,
          role: patch.role,
          department: savedAccount?.department,
          qualifications: savedAccount?.qualifications,
          registrationNumber: savedAccount?.registrationNumber,
        });
        if (!initialCustomDocs.some((d) => d.id === docProfile.id)) {
          setCustomDoctors((prev) =>
            prev.some((d) => d.id === docProfile.id) ? prev : [...prev, docProfile],
          );
        }
      }
      if (resolvedName && patch.role === "patient") {
        const baseAppts = patch.appointments ?? initialState.appointments;
        patch.patient = {
          ...(patch.patient ?? initialState.patient),
          name: resolvedName,
        };
        patch.appointments = baseAppts.map((a) =>
          a.patient === initialState.patient.name ? { ...a, patient: resolvedName } : a,
        );
        const baseRefills = patch.refills ?? initialState.refills;
        patch.refills = baseRefills.map((r) =>
          r.patient === initialState.patient.name ? { ...r, patient: resolvedName } : r,
        );
        patch.tasks = initialState.tasks.map((tItem) =>
          tItem.patient === initialState.patient.name ? { ...tItem, patient: resolvedName } : tItem,
        );
      }
    }
    if (patch) {
      rawDispatch({ type: "hydrate", state: patch });
    }
  }, []);

  useEffect(() => {
    if (!workspaceHydrated) return;
    writePersistedWorkspaceData({
      version: 1,
      customDoctors,
      patientRecords,
      digitalPrescriptions,
      treatmentRequests,
      ayurvedaReferrals,
      ayurvedaConsultations,
      supportTickets,
    });
  }, [
    workspaceHydrated,
    customDoctors,
    patientRecords,
    digitalPrescriptions,
    treatmentRequests,
    ayurvedaReferrals,
    ayurvedaConsultations,
    supportTickets,
  ]);

  useEffect(() => {
    if (!workspaceHydrated) return;
    writeStoredNotices(state.notices);
  }, [workspaceHydrated, state.notices]);

  useEffect(() => {
    if (!workspaceHydrated) return;
    writeStoredRefills(state.refills);
  }, [workspaceHydrated, state.refills]);

  useEffect(() => {
    if (!workspaceHydrated) return;
    writeStoredBriefs(aiBriefs);
  }, [workspaceHydrated, aiBriefs]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onStorage = (event: StorageEvent) => {
      const lockedRole = lockedRoleRef.current;
      if (!lockedRole) return;
      if (event.key === ROLE_STORAGE_KEY && event.newValue !== lockedRole) {
        writeStoredDemoRole(lockedRole);
        rawDispatch({ type: "role", role: lockedRole });
        toast.error(
          "Role switching is disabled for signed-in accounts. Sign out to use a different account.",
        );
      } else if (
        event.key === AUTH_TYPE_STORAGE_KEY &&
        (!event.newValue || event.newValue === "demo")
      ) {
        writeStoredAuthMeta({
          authType: sessionAuthType,
          email: authUserEmail,
          name: authUserName,
        });
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [sessionAuthType, authUserEmail, authUserName]);

  const setLanguage = useCallback((nextLang: Language) => {
    setLanguageState(nextLang);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
      } catch {
        // ignore storage errors
      }
      document.documentElement.lang = nextLang;
    }
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = language;
    }
  }, [language]);

  const t = useCallback((key: TextKey) => translations[language][key] ?? en[key], [language]);

  const checkBackend = useCallback(async () => {
    const res = await checkBackendHealth();
    setBackendOnline(res.reachable);
    setBackendStatus(res.status);
    return res.reachable;
  }, []);

  useEffect(() => {
    if (hasConfiguredBackendBase) {
      void checkBackend();
    }
  }, [checkBackend]);

  const signInLocalAccount = useCallback(
    (params: {
      role: Role;
      email: string;
      mode: "credentials" | "signup";
      name?: string;
      qualifications?: string;
      registrationNumber?: string;
      department?: string;
    }) => {
      const normalizedId = params.email.trim().toLowerCase();
      const savedAccount = readLocalAccountProfile(normalizedId);
      const resolvedName =
        params.name?.trim() || savedAccount?.name || deriveDisplayNameFromIdentifier(normalizedId);
      const qualifications = params.qualifications?.trim() || savedAccount?.qualifications;
      const registrationNumber =
        params.registrationNumber?.trim() || savedAccount?.registrationNumber;
      const department = params.department?.trim() || savedAccount?.department;

      lockedRoleRef.current = params.role;
      setSessionMode("demo");
      setSessionAuthType(params.mode);
      setAuthUserEmail(normalizedId);
      setAuthUserName(resolvedName);
      writeStoredDemoRole(params.role);
      writeStoredAuthMeta({
        authType: params.mode,
        email: normalizedId,
        name: resolvedName,
      });
      writeLocalAccountProfile(normalizedId, {
        name: resolvedName,
        role: params.role,
        ...(qualifications ? { qualifications } : {}),
        ...(registrationNumber ? { registrationNumber } : {}),
        ...(department ? { department } : {}),
      });

      if (params.role === "doctor" || params.role === "ayurveda") {
        const docProfile = createDoctorProfileFromAuth({
          name: resolvedName,
          email: normalizedId,
          role: params.role,
          department,
          qualifications,
          registrationNumber,
        });
        setCustomDoctors((prev) => {
          const existingIdx = prev.findIndex((d) => d.id === docProfile.id);
          if (existingIdx >= 0) {
            const updated = [...prev];
            updated[existingIdx] = { ...prev[existingIdx]!, ...docProfile };
            return updated;
          }
          return [...prev, docProfile];
        });
      }

      const patch: Partial<CareState> = { role: params.role };
      if (params.role === "patient") {
        const currentPatientName = state.patient.name;
        patch.patient = { ...state.patient, name: resolvedName };
        Object.assign(
          patch,
          remapPatientRecordOwner(
            {
              appointments: state.appointments,
              refills: state.refills,
              tasks: state.tasks,
            },
            currentPatientName,
            resolvedName,
          ),
        );
      } else if (params.role === "walkin") {
        patch.walkinRegistered = true;
        patch.walkinGuestName = resolvedName;
      }
      rawDispatch({ type: "hydrate", state: patch });
    },
    [state.appointments, state.patient, state.refills, state.tasks],
  );

  const signInWithBackend = useCallback(async (email: string, password: string) => {
    const session = await loginBackend(email, password);
    const { patch, maps } = await hydrateCareStateFromBackend(session.role);
    mapsRef.current = maps;
    const resolvedName = session.name?.trim() || deriveDisplayNameFromIdentifier(session.email);
    lockedRoleRef.current = session.role;
    setSessionMode("backend");
    setSessionAuthType("backend");
    setAuthUserEmail(session.email);
    setAuthUserName(resolvedName);
    setBackendOnline(true);
    setBackendStatus("UP");
    writeStoredDemoRole(session.role);
    writeStoredAuthMeta({ authType: "backend", email: session.email, name: resolvedName });
    if (session.role === "doctor" || session.role === "ayurveda") {
      const docProfile = createDoctorProfileFromAuth({
        name: resolvedName,
        email: session.email,
        role: session.role,
      });
      setCustomDoctors((prev) =>
        prev.some((d) => d.id === docProfile.id) ? prev : [...prev, docProfile],
      );
    }
    rawDispatch({ type: "hydrate", state: { ...patch, role: session.role } });
    return session.role;
  }, []);

  const registerWithBackend = useCallback(
    async (params: { email: string; password: string; role: Role; name: string }) => {
      const session = await registerBackend(params);
      const { patch, maps } = await hydrateCareStateFromBackend(session.role);
      mapsRef.current = maps;
      const trimmedName = params.name.trim() || session.name?.trim() || null;
      lockedRoleRef.current = session.role;
      setSessionMode("backend");
      setSessionAuthType("backend");
      setAuthUserEmail(session.email);
      setAuthUserName(trimmedName);
      setBackendOnline(true);
      setBackendStatus("UP");
      writeStoredDemoRole(session.role);
      writeStoredAuthMeta({ authType: "backend", email: session.email, name: trimmedName });
      if ((session.role === "doctor" || session.role === "ayurveda") && trimmedName) {
        const docProfile = createDoctorProfileFromAuth({
          name: trimmedName,
          email: session.email,
          role: session.role,
        });
        setCustomDoctors((prev) =>
          prev.some((d) => d.id === docProfile.id) ? prev : [...prev, docProfile],
        );
      }
      rawDispatch({
        type: "hydrate",
        state: {
          ...patch,
          role: session.role,
          walkinRegistered: session.role === "walkin" ? true : state.walkinRegistered,
          walkinGuestName: session.role === "walkin" ? params.name : state.walkinGuestName,
        },
      });
      return session.role;
    },
    [state.walkinGuestName, state.walkinRegistered],
  );

  const signOutSession = useCallback(async () => {
    if (sessionMode === "backend") {
      await logoutBackend();
    }
    lockedRoleRef.current = null;
    setSessionMode("demo");
    setSessionAuthType("demo");
    setAuthUserEmail(null);
    setAuthUserName(null);
    writeStoredDemoRole(null);
    writeStoredAuthMeta({ authType: null });
    rawDispatch({ type: "role", role: null });
    rawDispatch({
      type: "hydrate",
      state: {
        role: null,
        patient: structuredClone(initialState.patient),
      },
    });
  }, [sessionMode]);

  const saveConsent = useCallback(
    (key: ConsentKey, value: boolean): ConsentSaveResult => {
      if (state.consent[key] === value) {
        return { ok: true, unchanged: true };
      }

      const nextConsent = { ...state.consent, [key]: value };
      const entry: ConsentHistoryEntry = {
        id: crypto.randomUUID(),
        key,
        value,
        timestamp: new Date().toISOString(),
        role: state.role ?? "patient",
      };
      const nextHistory = [entry, ...state.consentHistory].slice(0, 50);

      try {
        writeStoredConsent({ consent: nextConsent, history: nextHistory });
      } catch {
        return { ok: false, error: t("saveFailedToast") };
      }

      rawDispatch({ type: "consent", key, value });

      if (sessionMode === "backend") {
        const pendingSync = syncBackendConsent(nextConsent).catch((err) => {
          // Revert optimistic state if backend persistence rejects
          rawDispatch({ type: "consent", key, value: !value });
          try {
            writeStoredConsent({ consent: state.consent, history: state.consentHistory });
          } catch {
            // ignore storage rollback error
          }
          throw err;
        });
        return { ok: true, pendingSync };
      }

      return { ok: true };
    },
    [sessionMode, state.consent, state.consentHistory, state.role, t],
  );

  const saveAppointment = useCallback(
    (appointment: Appointment): BookingSaveResult => {
      const check = validateAppointmentBooking({
        role: state.role,
        date: appointment.date,
        slot: appointment.slot,
        doctorId: appointment.doctorId,
        appointments: state.appointments,
      });
      if (!check.valid) {
        return {
          ok: false,
          code: check.code,
          error:
            check.code === "pastDate"
              ? t("pastDateBlocked")
              : check.code === "slotUnavailable"
                ? t("slotUnavailable")
                : t("accessDenied"),
        };
      }

      const nextAppointments = [...state.appointments, appointment];
      if (sessionMode === "demo") {
        try {
          writeStoredAppointments(nextAppointments);
        } catch {
          return { ok: false, code: "storageError", error: t("bookingSaveFailed") };
        }
      }

      rawDispatch({ type: "appointment", appointment });

      if (sessionMode === "backend") {
        const maps = mapsRef.current;
        const docId =
          maps.doctorBackendByFrontendId[appointment.doctorId] ??
          Object.values(maps.doctorBackendByFrontendId)[0];
        if (docId) {
          const pendingSync = syncBackendBookAppointment({
            doctorBackendId: docId,
            date: appointment.date,
            slot: appointment.slot,
            mode: appointment.mode,
          });
          return { ok: true, pendingSync };
        }
      }

      return { ok: true };
    },
    [sessionMode, state.appointments, state.role, t],
  );

  const saveReschedule = useCallback(
    (id: string, date: string, slot: string): BookingSaveResult => {
      const target = state.appointments.find((a) => a.id === id);
      if (!target) {
        return { ok: false, code: "unauthorized", error: t("bookingSaveFailed") };
      }
      const check = validateAppointmentBooking({
        role: state.role,
        date,
        slot,
        doctorId: target.doctorId,
        appointments: state.appointments,
        excludeId: id,
      });
      if (!check.valid) {
        return {
          ok: false,
          code: check.code,
          error:
            check.code === "pastDate"
              ? t("pastDateBlocked")
              : check.code === "slotUnavailable"
                ? t("slotUnavailable")
                : t("accessDenied"),
        };
      }

      const nextAppointments = state.appointments.map((a) =>
        a.id === id ? { ...a, date, slot, status: "confirmed" as const } : a,
      );
      if (sessionMode === "demo") {
        try {
          writeStoredAppointments(nextAppointments);
        } catch {
          return { ok: false, code: "storageError", error: t("bookingSaveFailed") };
        }
      }

      rawDispatch({ type: "reschedule", id, date, slot });

      if (sessionMode === "backend") {
        const pendingSync = syncBackendRescheduleAppointment(id, date, slot);
        return { ok: true, pendingSync };
      }

      return { ok: true };
    },
    [sessionMode, state.appointments, state.role, t],
  );

  const dispatch: Dispatch<CareAction> = useCallback(
    (action: CareAction) => {
      const lockedRole = lockedRoleRef.current;
      if (action.type === "role") {
        if (lockedRole && action.role !== null && action.role !== lockedRole) {
          rawDispatch({
            type: "log",
            message: `Blocked role switch attempt to ${action.role} while signed in as ${lockedRole}`,
          });
          toast.error(
            "Role switching is disabled for signed-in accounts. Sign out to use a different account.",
          );
          return;
        }
        if (action.role === null && lockedRole) {
          lockedRoleRef.current = null;
          setSessionAuthType("demo");
          setAuthUserEmail(null);
          setAuthUserName(null);
          writeStoredAuthMeta({ authType: null });
        }
        writeStoredDemoRole(action.role);
      } else if (action.type === "hydrate") {
        if (
          lockedRole &&
          action.state.role !== undefined &&
          action.state.role !== null &&
          action.state.role !== lockedRole
        ) {
          const safeState = { ...action.state, role: lockedRole };
          rawDispatch({ type: "hydrate", state: safeState });
          toast.error(
            "Role switching is disabled for signed-in accounts. Sign out to use a different account.",
          );
          return;
        }
      } else if (action.type === "resetDemo") {
        if (lockedRole) {
          return;
        }
        try {
          if (typeof window !== "undefined") {
            window.localStorage.removeItem(CONSENT_STORAGE_KEY);
            window.localStorage.removeItem(APPOINTMENTS_STORAGE_KEY);
            window.localStorage.removeItem(REFILLS_STORAGE_KEY);
          }
        } catch {
          // ignore
        }
      } else if (action.type === "delete") {
        try {
          writeStoredConsent({
            consent: {
              reminders: false,
              recording: false,
              careTeam: false,
              pharmacy: false,
              family: false,
              marketing: false,
            },
            history: [],
          });
          writeStoredAppointments(
            state.appointments.filter((a) => a.patient !== state.patient.name),
          );
        } catch {
          // ignore
        }
      } else if (action.type === "consent") {
        if (state.consent[action.key] === action.value) return;
        const nextConsent = { ...state.consent, [action.key]: action.value };
        const entry: ConsentHistoryEntry = {
          id: crypto.randomUUID(),
          key: action.key,
          value: action.value,
          timestamp: new Date().toISOString(),
          role: state.role ?? "patient",
        };
        try {
          writeStoredConsent({
            consent: nextConsent,
            history: [entry, ...state.consentHistory].slice(0, 50),
          });
        } catch {
          // ignore if dispatched programmatically outside ConsentView
        }
      } else if (
        sessionMode === "demo" &&
        (action.type === "appointment" ||
          action.type === "reschedule" ||
          action.type === "cancel" ||
          action.type === "missAppointment")
      ) {
        const projected = careReducer(state, action);
        if (projected !== state) {
          try {
            writeStoredAppointments(projected.appointments);
          } catch {
            // ignore storage errors on direct dispatch
          }
        }
      } else if (
        sessionMode === "demo" &&
        (action.type === "refill" ||
          action.type === "refillStatus" ||
          action.type === "refillEdit" ||
          action.type === "stockToggle" ||
          action.type === "dispense")
      ) {
        const projected = careReducer(state, action);
        if (projected !== state) {
          writeStoredRefills(projected.refills);
          writeStoredNotices(projected.notices);
        }
      } else if (action.type === "profile") {
        const updatedName = action.profile.name.trim();
        if (lockedRole && updatedName) {
          setAuthUserName(updatedName);
          writeStoredAuthMeta({
            authType: sessionAuthType,
            email: authUserEmail,
            name: updatedName,
          });
          if (authUserEmail) {
            writeLocalAccountProfile(authUserEmail, {
              name: updatedName,
              role: state.role ?? "patient",
            });
          }
        }
      }

      rawDispatch(action);
      if (sessionMode !== "backend") return;

      const maps = mapsRef.current;
      const syncAsync = async () => {
        try {
          switch (action.type) {
            case "consent": {
              const nextConsent = { ...state.consent, [action.key]: action.value };
              await syncBackendConsent(nextConsent);
              break;
            }
            case "profile":
              await syncBackendProfile(action.profile);
              break;
            case "appointment": {
              const docId =
                maps.doctorBackendByFrontendId[action.appointment.doctorId] ??
                Object.values(maps.doctorBackendByFrontendId)[0];
              if (docId) {
                await syncBackendBookAppointment({
                  doctorBackendId: docId,
                  date: action.appointment.date,
                  slot: action.appointment.slot,
                  mode: action.appointment.mode,
                });
              }
              break;
            }
            case "cancel":
              await syncBackendCancelAppointment(action.id);
              break;
            case "reschedule":
              await syncBackendRescheduleAppointment(action.id, action.date, action.slot);
              break;
            case "intake":
              await syncBackendSubmitIntake(action.answers);
              break;
            case "dose": {
              const doseId = maps.doseIdsByMedId[action.id];
              if (doseId && action.status !== "pending") {
                await syncBackendLogDose(doseId, action.status);
              }
              break;
            }
            case "refill":
              await syncBackendRequestRefill(action.medicineId, action.pharmacy);
              break;
            case "followup":
              if (
                maps.primaryFollowupId &&
                ["feeling fine", "too far", "cost", "forgot", "unwell"].includes(action.status)
              ) {
                await syncBackendMissedReason(maps.primaryFollowupId, action.status);
              }
              break;
            case "checkin":
              if (maps.primaryFollowupId && ["fine", "unwell"].includes(action.status)) {
                await syncBackendWeekCheckin(maps.primaryFollowupId, action.status);
              }
              break;
            case "taskDone":
              await syncBackendTaskComplete(action.id);
              break;
            case "breach":
              await syncBackendBreachRecord(action.title);
              break;
            case "breachReport":
              await syncBackendBreachReport(action.id);
              break;
            default:
              break;
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Backend sync failed";
          toast.error(`Spring Boot sync: ${msg}`);
        }
      };

      void syncAsync();
    },
    [authUserEmail, sessionAuthType, sessionMode, state],
  );

  const allDoctors = useMemo<DoctorProfile[]>(() => {
    const merged = new Map<string, DoctorProfile>();
    for (const d of SEED_DOCTOR_PROFILES) merged.set(d.id, d);
    for (const d of customDoctors) merged.set(d.id, d);
    return Array.from(merged.values());
  }, [customDoctors]);

  const activeDoctorProfile = useMemo<DoctorProfile | null>(() => {
    if (state.role !== "doctor" && state.role !== "ayurveda") return null;
    if (sessionAuthType !== "demo" && (authUserName || authUserEmail)) {
      const id = authUserEmail
        ? `${state.role}-${slugifyId(authUserEmail)}`
        : `${state.role}-${slugifyId(authUserName ?? "clinician")}`;
      const existing = allDoctors.find((d) => d.id === id);
      if (existing) return existing;
      return createDoctorProfileFromAuth({
        id,
        name: authUserName ?? deriveDisplayNameFromIdentifier(authUserEmail ?? "Clinician"),
        email: authUserEmail ?? undefined,
        role: state.role,
      });
    }
    if (state.role === "ayurveda") {
      return (
        allDoctors.find((d) => d.id === "kavya") ??
        allDoctors.find((d) => d.system === "Ayurveda") ??
        null
      );
    }
    return (
      allDoctors.find((d) => d.id === "meera") ??
      allDoctors.find((d) => d.system === "Allopathy") ??
      null
    );
  }, [allDoctors, authUserEmail, authUserName, sessionAuthType, state.role]);

  const activeUser = useMemo<ActiveUserIdentity>(() => {
    const role = state.role;
    if (role === "doctor" || role === "ayurveda") {
      const doc = activeDoctorProfile;
      return {
        id: doc?.id ?? role,
        name: doc?.name ?? (role === "ayurveda" ? "Ayurvedic Practitioner" : "Doctor"),
        email: authUserEmail ?? doc?.email ?? null,
        role,
        initials: doc?.initials ?? (role === "ayurveda" ? "AY" : "DR"),
        department: doc?.department,
        system: doc?.system,
        qualifications: doc?.qualifications,
        registrationNumber: doc?.registrationNumber,
      };
    }
    if (role === "patient") {
      const name = (sessionAuthType !== "demo" && authUserName) || state.patient.name;
      return {
        id: authUserEmail ? `pat-${slugifyId(authUserEmail)}` : "pat-ananya",
        name,
        email: authUserEmail,
        role,
        initials:
          name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() ?? "")
            .join("") || "PT",
      };
    }
    if (role === "walkin") {
      const name =
        (sessionAuthType !== "demo" && authUserName) || state.walkinGuestName || "Walk-in Guest";
      return {
        id: authUserEmail ? `walkin-${slugifyId(authUserEmail)}` : "walkin-guest",
        name,
        email: authUserEmail,
        role,
        initials: name.slice(0, 2).toUpperCase(),
      };
    }
    if (role === "admin") {
      const name = (sessionAuthType !== "demo" && authUserName) || "Reception Desk";
      return {
        id: authUserEmail ? `admin-${slugifyId(authUserEmail)}` : "admin-desk",
        name,
        email: authUserEmail,
        role,
        initials: name.slice(0, 2).toUpperCase(),
      };
    }
    if (role === "pharmacist") {
      const name = (sessionAuthType !== "demo" && authUserName) || "Pharmacist";
      return {
        id: authUserEmail ? `pharm-${slugifyId(authUserEmail)}` : "pharm-desk",
        name,
        email: authUserEmail,
        role,
        initials: name.slice(0, 2).toUpperCase(),
      };
    }
    return {
      id: "signed-out",
      name: "CareLoop User",
      email: null,
      role: null,
      initials: "CL",
    };
  }, [
    activeDoctorProfile,
    authUserEmail,
    authUserName,
    sessionAuthType,
    state.patient.name,
    state.role,
    state.walkinGuestName,
  ]);

  const addTargetedNotice = useCallback(
    (noticeInput: Omit<Notice, "id" | "read" | "createdAt">) => {
      const entry: Notice = {
        ...noticeInput,
        id: `nt-${crypto.randomUUID()}`,
        read: false,
        createdAt: new Date().toISOString(),
      };
      rawDispatch({
        type: "hydrate",
        state: {
          notices: [entry, ...state.notices].slice(0, 80),
        },
      });
    },
    [state.notices],
  );

  const markNoticeRead = useCallback(
    (id: string) => {
      rawDispatch({
        type: "hydrate",
        state: {
          notices: state.notices.map((n) => (n.id === id ? { ...n, read: true } : n)),
        },
      });
    },
    [state.notices],
  );

  const markAllNoticesRead = useCallback(() => {
    rawDispatch({ type: "readNotices" });
  }, []);

  const visibleNotices = useMemo(() => {
    if (!state.role) return [];
    return state.notices.filter((n) => {
      if (n.recipientRole === "all") return true;
      if (n.recipientId && n.recipientId === activeUser.id) return true;
      if (n.recipientRole === state.role) {
        if (!n.recipientId) return true;
        return n.recipientId === activeUser.id;
      }
      if (!n.recipientRole && state.role === "patient") return true;
      return false;
    });
  }, [activeUser.id, state.notices, state.role]);

  const updateActiveDoctorProfile = useCallback(
    (patch: {
      name?: string;
      department?: string;
      qualifications?: string;
      registrationNumber?: string;
    }) => {
      if (!activeDoctorProfile || (state.role !== "doctor" && state.role !== "ayurveda")) return;
      const updated = createDoctorProfileFromAuth({
        id: activeDoctorProfile.id,
        name: patch.name?.trim() || activeDoctorProfile.name,
        email: activeDoctorProfile.email ?? authUserEmail ?? undefined,
        role: state.role,
        department: patch.department?.trim() || activeDoctorProfile.department,
        qualifications: patch.qualifications ?? activeDoctorProfile.qualifications,
        registrationNumber: patch.registrationNumber ?? activeDoctorProfile.registrationNumber,
      });
      setCustomDoctors((prev) => {
        const idx = prev.findIndex((d) => d.id === updated.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = updated;
          return copy;
        }
        return [...prev, updated];
      });
      setAuthUserName(updated.name);
      if (sessionAuthType !== "demo") {
        writeStoredAuthMeta({
          authType: sessionAuthType,
          email: authUserEmail,
          name: updated.name,
        });
      }
      if (authUserEmail) {
        writeLocalAccountProfile(authUserEmail, {
          name: updated.name,
          role: state.role,
          ...(updated.qualifications ? { qualifications: updated.qualifications } : {}),
          ...(updated.registrationNumber ? { registrationNumber: updated.registrationNumber } : {}),
          ...(updated.department ? { department: updated.department } : {}),
        });
      }
    },
    [activeDoctorProfile, authUserEmail, sessionAuthType, state.role],
  );

  const setAiBrief = useCallback((brief: AiDoctorBrief) => {
    setAiBriefs((prev) => ({ ...prev, [brief.patientId]: brief }));
    if (brief.patientId === "pat-ananya") {
      const decisionStatus: CareState["brief"] =
        brief.doctorDecision === "accepted"
          ? "accepted"
          : brief.doctorDecision === "edited"
            ? "edited"
            : brief.doctorDecision === "rejected"
              ? "rejected"
              : "pending";
      rawDispatch({
        type: "hydrate",
        state: {
          brief: decisionStatus,
          briefText: brief.editableSummary,
        },
      });
    }
  }, []);

  const saveDigitalPrescription = useCallback(
    (rx: DigitalPrescription): SaveDigitalRxResult => {
      const sig = computePrescriptionSignature({
        patientId: rx.patientId,
        doctorId: rx.doctorId,
        diagnosis: rx.diagnosis,
        items: rx.items,
        followUpDate: rx.followUpDate,
      });
      const existingIdx = digitalPrescriptions.findIndex((p) => p.id === rx.id);
      if (rx.status === "finalized" && existingIdx < 0) {
        const dup = digitalPrescriptions.find(
          (p) =>
            p.status === "finalized" &&
            computePrescriptionSignature({
              patientId: p.patientId,
              doctorId: p.doctorId,
              diagnosis: p.diagnosis,
              items: p.items,
              followUpDate: p.followUpDate,
            }) === sig,
        );
        if (dup) {
          return {
            ok: false,
            duplicate: true,
            error: `An identical finalized prescription (${dup.prescriptionNumber}) already exists.`,
          };
        }
      }
      setDigitalPrescriptions((prev) => {
        const idx = prev.findIndex((p) => p.id === rx.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = rx;
          return copy;
        }
        return [rx, ...prev];
      });
      if (rx.status === "finalized") {
        addTargetedNotice({
          title:
            rx.system === "Ayurveda"
              ? "New Ayurvedic prescription issued"
              : "New digital prescription issued",
          body: `${rx.prescriptionNumber} by ${rx.doctorName} for ${rx.patientName} (${rx.items.length} item${rx.items.length === 1 ? "" : "s"}).`,
          recipientRole: "patient",
          type: "prescription",
          targetView: "prescriptions",
        });
        // Add primary finalized medicine into patient active list if not already present by same name/dose
        const newMeds = rx.items
          .filter(
            (item) =>
              !state.medicines.some(
                (m) =>
                  m.active &&
                  m.name.toLowerCase() === item.medicineName.trim().toLowerCase() &&
                  m.system === rx.system,
              ),
          )
          .map((item) => ({
            id: `${rx.id}-${item.id}`,
            name: item.medicineName.trim(),
            dose: item.strength.trim() || item.dosage.trim(),
            frequency: item.frequency.trim(),
            timing:
              [item.foodTiming.trim(), item.instructions.trim()].filter(Boolean).join(" — ") ||
              "As directed",
            duration: item.duration.trim(),
            system: rx.system,
            active: true,
            refill: Boolean(item.refillAllowed && rx.system === "Allopathy"),
            status: "pending" as const,
            misses: 0,
          }));
        if (
          newMeds.length > 0 &&
          rx.patientName.toLowerCase() === state.patient.name.toLowerCase()
        ) {
          rawDispatch({
            type: "hydrate",
            state: {
              medicines: [...state.medicines, ...newMeds],
              followup: rx.followUpDate || state.followup,
            },
          });
        }
      }
      return { ok: true, prescription: rx };
    },
    [addTargetedNotice, digitalPrescriptions, state.followup, state.medicines, state.patient.name],
  );

  const submitTreatmentRequest = useCallback(
    (input: {
      currentPrescriptionId?: string;
      currentPrescriptionSummary: string;
      preferredSystem: "Ayurvedic Medicine" | "Allopathic / Modern Medicine";
      reason: string;
      comments: string;
      assignedDoctorId?: string;
      assignedDoctorName?: string;
    }) => {
      const nowIso = new Date().toISOString();
      const targetDoctor =
        allDoctors.find((d) => d.id === input.assignedDoctorId) ??
        allDoctors.find((d) => d.system === "Allopathy") ??
        allDoctors[0];
      const req: TreatmentPreferenceRequest = {
        id: `tr-${crypto.randomUUID().slice(0, 8)}`,
        patientId: activeUser.id || "pat-ananya",
        patientName: state.patient.name,
        assignedDoctorId: input.assignedDoctorId || targetDoctor?.id || "meera",
        assignedDoctorName: input.assignedDoctorName || targetDoctor?.name || "Assigned doctor",
        ...(input.currentPrescriptionId
          ? { currentPrescriptionId: input.currentPrescriptionId }
          : {}),
        currentPrescriptionSummary: input.currentPrescriptionSummary,
        preferredSystem: input.preferredSystem,
        reason: input.reason.trim(),
        comments: input.comments.trim(),
        status: "pending",
        doctorClinicalNotes: "",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setTreatmentRequests((prev) => [req, ...prev]);
      addTargetedNotice({
        title: `Treatment preference request: ${req.preferredSystem}`,
        body: `${req.patientName} requested review of ${req.currentPrescriptionSummary}. Original prescription stays unchanged.`,
        recipientRole: "doctor",
        type: "treatment_request",
        targetView: "treatment-requests",
      });
      rawDispatch({
        type: "log",
        message: `${req.patientName} submitted ${req.preferredSystem} preference request (${req.id})`,
      });
      return req;
    },
    [activeUser.id, addTargetedNotice, allDoctors, state.patient.name],
  );

  const decideTreatmentRequest = useCallback(
    (input: {
      requestId: string;
      status: TreatmentRequestStatus;
      clinicalNotes: string;
      practitionerId?: string;
    }) => {
      const target = treatmentRequests.find((r) => r.id === input.requestId);
      if (!target) return { ok: false };
      const nowIso = new Date().toISOString();
      const reviewerName = activeDoctorProfile?.name ?? activeUser.name;
      const reviewerId = activeDoctorProfile?.id ?? activeUser.id;
      let createdReferral: AyurvedaReferral | undefined;

      if (input.status === "approved" && target.preferredSystem === "Ayurvedic Medicine") {
        const practitioner =
          allDoctors.find((d) => d.id === input.practitionerId) ??
          allDoctors.find((d) => d.system === "Ayurveda");
        const patRec = patientRecords.find(
          (p) => p.name.toLowerCase() === target.patientName.toLowerCase(),
        );
        createdReferral = {
          id: `ref-${crypto.randomUUID().slice(0, 8)}`,
          requestId: target.id,
          patientId: patRec?.id ?? target.patientId,
          patientName: target.patientName,
          referringDoctorId: reviewerId,
          referringDoctorName: reviewerName,
          practitionerId: practitioner?.id ?? "kavya",
          practitionerName: practitioner?.name ?? "Ayurvedic Practitioner",
          currentModernPrescriptionSummary: target.currentPrescriptionSummary,
          allergies: patRec?.allergies || state.patient.allergies || "Not recorded",
          conditions: patRec?.conditions || state.patient.conditions || "Not recorded",
          reason: target.reason,
          referringDoctorNotes: input.clinicalNotes.trim(),
          status: "pending",
          outcomeSummary: "",
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setAyurvedaReferrals((prev) => [createdReferral!, ...prev]);
        addTargetedNotice({
          title: "New patient referral from doctor",
          body: `${reviewerName} approved an Ayurvedic evaluation referral for ${target.patientName}. Modern Rx remains unchanged.`,
          recipientRole: "ayurveda",
          type: "referral",
          targetView: "requests",
        });
      }

      setTreatmentRequests((prev) =>
        prev.map((r) =>
          r.id === input.requestId
            ? {
                ...r,
                status: input.status,
                doctorClinicalNotes: input.clinicalNotes.trim() || r.doctorClinicalNotes,
                reviewedByDoctorId: reviewerId,
                reviewedByDoctorName: reviewerName,
                ...(createdReferral ? { referralId: createdReferral.id } : {}),
                updatedAt: nowIso,
              }
            : r,
        ),
      );

      const statusLabel =
        input.status === "approved"
          ? "approved and referred to Ayurvedic care"
          : input.status === "rejected"
            ? "declined after clinician review"
            : input.status === "consultation_requested"
              ? "marked for further consultation"
              : "under review";

      addTargetedNotice({
        title: `Treatment request ${input.status.replace("_", " ")}`,
        body: `${reviewerName} updated your ${target.preferredSystem} request: ${statusLabel}. Original prescription remains unchanged.`,
        recipientRole: "patient",
        type: "treatment_request",
        targetView: "prescriptions",
      });
      rawDispatch({
        type: "log",
        message: `${reviewerName} set treatment request ${target.id} to ${input.status}`,
      });
      return { ok: true, referral: createdReferral };
    },
    [
      activeDoctorProfile,
      activeUser.id,
      activeUser.name,
      addTargetedNotice,
      allDoctors,
      patientRecords,
      state.patient.allergies,
      state.patient.conditions,
      treatmentRequests,
    ],
  );

  const updateAyurvedaReferral = useCallback(
    (input: { referralId: string; status: AyurvedaReferral["status"]; outcomeSummary: string }) => {
      const target = ayurvedaReferrals.find((r) => r.id === input.referralId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const practitionerName = activeDoctorProfile?.name ?? activeUser.name;
      setAyurvedaReferrals((prev) =>
        prev.map((r) =>
          r.id === input.referralId
            ? {
                ...r,
                status: input.status,
                outcomeSummary: input.outcomeSummary.trim(),
                updatedAt: nowIso,
                ...(input.status === "completed" ? { completedAt: nowIso } : {}),
              }
            : r,
        ),
      );
      if (input.status === "completed") {
        addTargetedNotice({
          title: "Ayurvedic referral outcome recorded",
          body: `${practitionerName} completed evaluation for ${target.patientName}: ${input.outcomeSummary.trim() || "Outcome saved."}`,
          recipientRole: "doctor",
          type: "referral",
          targetView: "treatment-requests",
        });
        addTargetedNotice({
          title: "Ayurvedic consultation update",
          body: `${practitionerName} shared an update on your referral. Existing modern medicines remain active unless reviewed with your doctor.`,
          recipientRole: "patient",
          type: "referral",
          targetView: "prescriptions",
        });
      }
    },
    [activeDoctorProfile, activeUser.name, addTargetedNotice, ayurvedaReferrals],
  );

  const addAyurvedaConsultation = useCallback(
    (consult: AyurvedaConsultation) => {
      setAyurvedaConsultations((prev) => [consult, ...prev]);
      setPatientRecords((prev) =>
        prev.map((p) =>
          p.id === consult.patientId
            ? {
                ...p,
                previousConsultations: [
                  {
                    id: consult.id,
                    date: consult.date,
                    doctorId: consult.practitionerId,
                    doctorName: consult.practitionerName,
                    system: "Ayurveda",
                    summary: consult.ayurvedicAssessment || consult.complaints,
                    notes: consult.recommendations,
                  },
                  ...p.previousConsultations,
                ],
              }
            : p,
        ),
      );
      if (consult.linkedReferralId) {
        updateAyurvedaReferral({
          referralId: consult.linkedReferralId,
          status: "completed",
          outcomeSummary:
            consult.ayurvedicAssessment || consult.recommendations || "Consultation completed.",
        });
      }
    },
    [updateAyurvedaReferral],
  );

  const createSupportTicket = useCallback(
    (input: {
      userName: string;
      contactEmail: string;
      category: SupportCategory;
      subject: string;
      description: string;
    }): SaveSupportTicketResult => {
      const check = validateSupportTicket(input);
      if (!check.valid) return { ok: false, errors: check.errors };
      const nowIso = new Date().toISOString();
      const ticket: SupportTicket = {
        id: createTicketId(),
        userId: activeUser.id,
        userName: input.userName.trim(),
        userRole: state.role ?? "patient",
        contactEmail: input.contactEmail.trim(),
        category: input.category,
        subject: input.subject.trim(),
        description: input.description.trim(),
        status: "open",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const nextTickets = [ticket, ...supportTickets];
      const ok = writePersistedWorkspaceData({
        version: 1,
        customDoctors,
        patientRecords,
        digitalPrescriptions,
        treatmentRequests,
        ayurvedaReferrals,
        ayurvedaConsultations,
        supportTickets: nextTickets,
      });
      if (!ok) {
        return {
          ok: false,
          errors: [
            "Unable to save support ticket to local storage. Check browser storage settings.",
          ],
        };
      }
      setSupportTickets(nextTickets);
      addTargetedNotice({
        title: `New support ticket ${ticket.id}`,
        body: `${ticket.userName} (${ticket.userRole}): ${ticket.subject}`,
        recipientRole: "admin",
        type: "support",
        targetView: "support",
      });
      rawDispatch({
        type: "log",
        message: `Support ticket ${ticket.id} created by ${ticket.userName} (${ticket.userRole})`,
      });
      return { ok: true, ticket };
    },
    [
      activeUser.id,
      addTargetedNotice,
      ayurvedaConsultations,
      ayurvedaReferrals,
      customDoctors,
      digitalPrescriptions,
      patientRecords,
      state.role,
      supportTickets,
      treatmentRequests,
    ],
  );

  const updateSupportTicketStatus = useCallback(
    (input: { ticketId: string; status: SupportTicketStatus; staffResponse?: string }) => {
      const target = supportTickets.find((tItem) => tItem.id === input.ticketId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      setSupportTickets((prev) =>
        prev.map((tItem) =>
          tItem.id === input.ticketId
            ? {
                ...tItem,
                status: input.status,
                ...(input.staffResponse !== undefined
                  ? { staffResponse: input.staffResponse.trim() }
                  : {}),
                updatedAt: nowIso,
              }
            : tItem,
        ),
      );
      addTargetedNotice({
        title: `Support ticket ${target.id} updated`,
        body: `Status changed to ${input.status.replace("_", " ")}${input.staffResponse?.trim() ? `: ${input.staffResponse.trim()}` : "."}`,
        recipientRole: target.userRole,
        recipientId: target.userId,
        type: "support",
        targetView: "support",
      });
    },
    [addTargetedNotice, supportTickets],
  );

  return (
    <CareContext.Provider
      value={{
        state,
        dispatch,
        saveConsent,
        saveAppointment,
        saveReschedule,
        language,
        setLanguage,
        t,
        sessionMode,
        sessionAuthType,
        isRoleLocked: sessionAuthType !== "demo",
        authUserEmail,
        authUserName,
        backendOnline,
        backendStatus,
        checkBackend,
        signInLocalAccount,
        signInWithBackend,
        registerWithBackend,
        signOutSession,
        allDoctors,
        activeDoctorProfile,
        activeUser,
        updateActiveDoctorProfile,
        patientRecords,
        aiBriefs,
        setAiBrief,
        digitalPrescriptions,
        saveDigitalPrescription,
        treatmentRequests,
        submitTreatmentRequest,
        decideTreatmentRequest,
        ayurvedaReferrals,
        updateAyurvedaReferral,
        ayurvedaConsultations,
        addAyurvedaConsultation,
        supportTickets,
        createSupportTicket,
        updateSupportTicketStatus,
        visibleNotices,
        addTargetedNotice,
        markNoticeRead,
        markAllNoticesRead,
      }}
    >
      {children}
    </CareContext.Provider>
  );
}

export function useCare() {
  const context = useContext(CareContext);
  if (!context) throw new Error("CareProvider is required");
  return context;
}
