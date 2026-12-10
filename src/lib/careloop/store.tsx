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
import { careReducer, initialState, type CareState, type CareAction, type Role } from "./data";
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

interface Context {
  state: CareState;
  dispatch: Dispatch<CareAction>;
  language: Language;
  setLanguage: (l: Language) => void;
  t: (key: TextKey) => string;
  sessionMode: SessionMode;
  authUserEmail: string | null;
  backendOnline: boolean | null;
  backendStatus: string;
  checkBackend: () => Promise<boolean>;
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

export function CareProvider({ children }: { children: ReactNode }) {
  const [state, rawDispatch] = useReducer(careReducer, initialState);
  const [language, setLanguageState] = useState<Language>(readStoredLanguage);
  const [sessionMode, setSessionMode] = useState<SessionMode>("demo");
  const [authUserEmail, setAuthUserEmail] = useState<string | null>(null);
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

  const t = (key: TextKey) => translations[language][key] ?? en[key];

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

  const signInWithBackend = useCallback(async (email: string, password: string) => {
    const session = await loginBackend(email, password);
    const { patch, maps } = await hydrateCareStateFromBackend(session.role);
    mapsRef.current = maps;
    setSessionMode("backend");
    setAuthUserEmail(session.email);
    setBackendOnline(true);
    setBackendStatus("UP");
    rawDispatch({ type: "hydrate", state: { ...patch, role: session.role } });
    return session.role;
  }, []);

  const registerWithBackend = useCallback(
    async (params: { email: string; password: string; role: Role; name: string }) => {
      const session = await registerBackend(params);
      const { patch, maps } = await hydrateCareStateFromBackend(session.role);
      mapsRef.current = maps;
      setSessionMode("backend");
      setAuthUserEmail(session.email);
      setBackendOnline(true);
      setBackendStatus("UP");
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
    setSessionMode("demo");
    setAuthUserEmail(null);
    rawDispatch({ type: "role", role: null });
  }, [sessionMode]);

  const dispatch: Dispatch<CareAction> = useCallback(
    (action: CareAction) => {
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
    [sessionMode, state.consent],
  );

  return (
    <CareContext.Provider
      value={{
        state,
        dispatch,
        language,
        setLanguage,
        t,
        sessionMode,
        authUserEmail,
        backendOnline,
        backendStatus,
        checkBackend,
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
