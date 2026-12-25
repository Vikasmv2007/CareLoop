import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
  type Dispatch,
} from "react";
import { toast } from "sonner";
import {
  careReducer,
  initialState,
  scoreMissedVisitRisk,
  validateAppointmentBooking,
  type Appointment,
  type CareState,
  type CareAction,
  type ConsentHistoryEntry,
  type ConsentKey,
  type Role,
} from "./data";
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
  }) => void;
  signInWithBackend: (email: string, password: string) => Promise<Role>;
  registerWithBackend: (params: {
    email: string;
    password: string;
    role: Role;
    name: string;
  }) => Promise<Role>;
  signOutSession: () => Promise<void>;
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

const VALID_ROLES = new Set<Role>(["patient", "doctor", "admin", "pharmacist", "walkin"]);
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
      return { name: rec["name"].trim(), role: rec["role"] as Role };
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
      [key]: { name: profile.name.trim(), role: profile.role },
    };
    window.localStorage.setItem(LOCAL_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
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

function readStoredHydrationPatch(): Partial<CareState> | null {
  const storedRole = readStoredDemoRole();
  const storedConsent = readStoredConsent();
  const storedAppointments = readStoredAppointments();

  if (!storedRole && !storedConsent && !storedAppointments) {
    return null;
  }

  const patch: Partial<CareState> = {};
  if (storedRole) {
    patch.role = storedRole;
  }
  if (storedAppointments) {
    patch.appointments = storedAppointments;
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

  useEffect(() => {
    const storedLang = readStoredLanguage();
    if (storedLang !== "en") {
      setLanguageState(storedLang);
    }
    const authMeta = readStoredAuthMeta();
    const patch = readStoredHydrationPatch();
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
      if (resolvedName && patch.role === "patient") {
        const baseAppts = patch.appointments ?? initialState.appointments;
        patch.patient = {
          ...(patch.patient ?? initialState.patient),
          name: resolvedName,
        };
        patch.appointments = baseAppts.map((a) =>
          a.patient === initialState.patient.name ? { ...a, patient: resolvedName } : a,
        );
        patch.refills = initialState.refills.map((r) =>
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
    (params: { role: Role; email: string; mode: "credentials" | "signup"; name?: string }) => {
      const normalizedId = params.email.trim().toLowerCase();
      const savedAccount = readLocalAccountProfile(normalizedId);
      const resolvedName =
        params.name?.trim() || savedAccount?.name || deriveDisplayNameFromIdentifier(normalizedId);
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
      writeLocalAccountProfile(normalizedId, { name: resolvedName, role: params.role });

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
    lockedRoleRef.current = session.role;
    setSessionMode("backend");
    setSessionAuthType("backend");
    setAuthUserEmail(session.email);
    setAuthUserName(null);
    setBackendOnline(true);
    setBackendStatus("UP");
    writeStoredDemoRole(session.role);
    writeStoredAuthMeta({ authType: "backend", email: session.email, name: null });
    rawDispatch({ type: "hydrate", state: { ...patch, role: session.role } });
    return session.role;
  }, []);

  const registerWithBackend = useCallback(
    async (params: { email: string; password: string; role: Role; name: string }) => {
      const session = await registerBackend(params);
      const { patch, maps } = await hydrateCareStateFromBackend(session.role);
      mapsRef.current = maps;
      const trimmedName = params.name.trim() || null;
      lockedRoleRef.current = session.role;
      setSessionMode("backend");
      setSessionAuthType("backend");
      setAuthUserEmail(session.email);
      setAuthUserName(trimmedName);
      setBackendOnline(true);
      setBackendStatus("UP");
      writeStoredDemoRole(session.role);
      writeStoredAuthMeta({ authType: "backend", email: session.email, name: trimmedName });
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
