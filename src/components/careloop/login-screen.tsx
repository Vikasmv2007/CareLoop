import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Database,
  Eye,
  EyeOff,
  FileCheck2,
  HeartHandshake,
  Hospital,
  Lock,
  Moon,
  Pill,
  ShieldCheck,
  Stethoscope,
  Sun,
  UserRoundCheck,
  Leaf,
} from "lucide-react";
import { Link, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { hasConfiguredBackendBase } from "@/lib/careloop/api";
import { useCare, readLocalAccountProfile } from "@/lib/careloop/store";
import { useTheme } from "@/lib/careloop/theme";
import {
  roleViews,
  attackTestVectors,
  unseenAttackVectors,
  harmlessMessages,
  containsUnsafeMarkup,
  type ConsentKey,
  type Role,
} from "@/lib/careloop/data";
import { type Language, type TextKey } from "@/lib/careloop/translations";
import {
  CommandPalette,
  GooeyNav,
  MagicBento,
  MagicBentoCard,
  Magnet,
  MetricCard,
  PillNav,
  ReceiptPrinter,
  ScrollReveal,
  SoftAurora,
  SplitText,
  SpotlightCard,
  SpringCheck,
  SquishSwitch,
  StarBorder,
  Stepper,
  SwipeTabs,
  ThemeToggleButton,
  TiltedCard,
  type CommandActionItem,
} from "./motion-ui";
import loginSanctuary from "@/assets/images/careloop_login_sanctuary_1796053703854.jpg";
import doctorBriefImg from "@/assets/images/careloop_doctor_brief_1796053908866.jpg";
import pharmacyCareImg from "@/assets/images/careloop_pharmacy_care_1796053908897.jpg";

const roles: Role[] = ["patient", "doctor", "ayurveda", "admin", "pharmacist", "walkin"];

const roleDescriptions: Record<Role, TextKey> = {
  patient: "rolePatientDesc",
  doctor: "roleDoctorDesc",
  ayurveda: "roleAyurvedaDesc",
  admin: "roleAdminDesc",
  pharmacist: "rolePharmacistDesc",
  walkin: "roleWalkinDesc",
};

const roleIcons: Record<Role, typeof Activity> = {
  patient: HeartHandshake,
  doctor: Stethoscope,
  ayurveda: Leaf,
  admin: Hospital,
  pharmacist: Pill,
  walkin: UserRoundCheck,
};

const rolePresets: Record<Role, { persona: string }> = {
  patient: { persona: "Ananya Sharma" },
  doctor: { persona: "Clinical Workspace · Allopathy" },
  ayurveda: { persona: "Ayurvedic Practice · Holistics" },
  admin: { persona: "Nisha Rao · Reception & Ops" },
  pharmacist: { persona: "Sanjay Desai · Pharmacy" },
  walkin: { persona: "Guest Check-in" },
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HOSPITAL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{3,31}$/;
function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}
const WEAK_SUBSTRING_PATTERN = /(?:password|careloop|qwerty|welcome|123456|admin123|hospital)/i;
const REPEATED_CHAR_PATTERN = /(.)\1{2,}/;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;

function isEmailLoginRole(role: Role): boolean {
  return role === "patient" || role === "walkin";
}

function getIdentifierMeta(role: Role): { label: string; placeholder: string; isEmail: boolean } {
  if (isEmailLoginRole(role)) {
    return {
      label: "Email ID",
      placeholder: "Enter your email ID",
      isEmail: true,
    };
  }
  return {
    label: "Hospital ID",
    placeholder: "Enter your hospital ID or staff email",
    isEmail: false,
  };
}

function evaluatePasswordPolicy(password: string, identifier: string) {
  const localPart = identifier.trim().toLowerCase().split("@")[0] ?? "";
  const minLength = password.length >= 12 && password.length <= 128;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(password);
  const noSpaces = !/\s/.test(password) && !hasControlChars(password);
  const noRepeats = !REPEATED_CHAR_PATTERN.test(password);
  const notCommon =
    !WEAK_SUBSTRING_PATTERN.test(password) &&
    (localPart.length < 4 || !password.toLowerCase().includes(localPart));
  const metCount = [minLength, hasUpper, hasLower, hasDigit, hasSymbol, noSpaces, noRepeats].filter(
    Boolean,
  ).length;
  const valid =
    minLength &&
    hasUpper &&
    hasLower &&
    hasDigit &&
    hasSymbol &&
    noSpaces &&
    noRepeats &&
    notCommon;
  const strengthLabel = !password
    ? ""
    : valid
      ? "Strong"
      : metCount >= 5
        ? "Fair — keep strengthening"
        : "Weak";
  return {
    valid,
    minLength,
    hasUpper,
    hasLower,
    hasDigit,
    hasSymbol,
    noSpaces,
    noRepeats,
    notCommon,
    strengthLabel,
  };
}

const consentPreviewRows: { key: ConsentKey; labelKey: TextKey }[] = [
  { key: "reminders", labelKey: "remindersConsent" },
  { key: "recording", labelKey: "recordingConsent" },
  { key: "careTeam", labelKey: "careTeamConsent" },
  { key: "pharmacy", labelKey: "pharmacyConsent" },
  { key: "family", labelKey: "familyConsent" },
  { key: "marketing", labelKey: "marketingConsentTitle" },
];

const journeyStages = [
  {
    id: "before",
    label: "01. Before Visit",
    role: "patient" as Role,
    cta: "Try Patient Intake",
    headline: "Arrive prepared without clipboard friction.",
    summary:
      "Patients book verified slots with double-booking prevention, complete a 10-question pre-visit intake, upload PDF or JPG reports safely, and receive an instant queue token.",
    points: [
      "Waitlist patients automatically receive cancelled appointment slots",
      "Editable health profile with allergies, conditions, routine, and optional ABHA ID (demo simulation)",
      "Walk-in guests check symptoms safely with department routing — never diagnosis",
    ],
  },
  {
    id: "consult",
    label: "02. Consultation",
    role: "doctor" as Role,
    cta: "Open Doctor Workspace",
    headline: "Structured briefs anchored to the patient's own words.",
    summary:
      "Doctors inspect pre-visit intake answers, source-linked briefs, and active charts before issuing each Allopathy or Ayurveda prescription.",
    points: [
      "1:1 source verification & faithfulness checks with zero invented clinical facts",
      "Deterministic interaction warnings across 20 seeded drug pairs plus unknown alerts",
      "Cross-system Ayurveda visibility gated strictly by patient care-team consent",
    ],
  },
  {
    id: "after",
    label: "03. Daily Care & Refills",
    role: "pharmacist" as Role,
    cta: "Open Pharmacy Workspace",
    headline: "Continuous support between appointments and pharmacy counters.",
    summary:
      "Daily schedules break prescriptions into clear timings. Two consecutive missed doses trigger a gentle staff check-in, while eligible refills move through human doctor and pharmacist verification.",
    points: [
      "Pharmacist stock toggle prevents approving or dispensing out-of-stock medicines",
      "Doctor dose re-authorization and pharmacist Ask Doctor / Reject workflows",
      "Kannada & Hinglish voice check-ins with explicit AI disclosure and nurse callback",
    ],
  },
  {
    id: "ops",
    label: "04. Reception & Safety",
    role: "admin" as Role,
    cta: "Open Reception & Ops",
    headline: "Keep follow-ups, billing tariffs, and AI guardrails accountable.",
    summary:
      "Coordinators monitor missed-visit risk scores, smart overbooking suggestions, overdue follow-up call scripts, fixed hospital billing checks, and 55 safety checks: 40 attack tests (25 internal + 15 unseen) and 15 harmless controls.",
    points: [
      "Overbooking suggests 1 extra slot per 6 high-risk appointments with staff sign-off",
      "Isolated Care vs. Marketing reminder simulator respecting separate opt-ins",
      "Live 72-hour breach tracking, DPDP JSON export, and ABDM FHIR R4 bundles (demo simulation)",
    ],
  },
];

const langOptions: { code: Language; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "kn", label: "ಕನ್ನಡ" },
  { code: "hi", label: "हिन्दी" },
];

export function LoginScreen({
  onSelectRole,
  pendingView,
}: {
  onSelectRole: (role: Role) => void;
  pendingView?: string | null;
}) {
  const {
    state,
    dispatch,
    saveConsent,
    t,
    language,
    setLanguage,
    backendOnline,
    backendStatus,
    checkBackend,
    signInLocalAccount,
    signInWithBackend,
    registerWithBackend,
  } = useCare();
  const { isDark, toggleTheme } = useTheme();
  const router = useRouter();
  const [authMode, setAuthMode] = useState<"quick" | "credentials" | "signup">("quick");
  const liveBackendAvailable = hasConfiguredBackendBase || backendOnline === true;
  const [useBackendApi, setUseBackendApi] = useState<boolean>(false);
  const [backendAction, setBackendAction] = useState<"login" | "register">("login");
  const [selectedRole, setSelectedRole] = useState<Role>("patient");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [qualifications, setQualifications] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [signUpConsent, setSignUpConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState(0);
  const [activeStage, setActiveStage] = useState(journeyStages[0]!.id);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [docImgFailed, setDocImgFailed] = useState(false);
  const [pharmImgFailed, setPharmImgFailed] = useState(false);
  const [safetyChecksVerified, setSafetyChecksVerified] = useState<Record<string, boolean>>({
    internal: true,
    unseen: true,
    harmless: true,
  });
  const firstRoleRef = useRef<HTMLButtonElement | null>(null);
  const signUpNameRef = useRef<HTMLInputElement | null>(null);
  const lastAutoFilledNameRef = useRef<string>("");

  const currentStage = journeyStages.find((s) => s.id === activeStage) ?? journeyStages[0]!;
  const totalSafetyChecks =
    attackTestVectors.length + unseenAttackVectors.length + harmlessMessages.length;

  const navItems = useMemo(
    () => [
      { href: "#how-it-works", label: t("loginNavCapabilities") },
      { href: "#flow", label: t("loginNavContinuity") },
      { href: "#safety-standards", label: t("loginNavSafety") },
      { href: "#signin", label: t("loginNavWorkspaces") },
    ],
    [t],
  );

  const howItWorksSteps = [
    {
      id: "book",
      icon: <CalendarDays size={17} aria-hidden="true" />,
      title: t("step1Title"),
      desc: t("step1Desc"),
    },
    {
      id: "consult",
      icon: <Stethoscope size={17} aria-hidden="true" />,
      title: t("step2Title"),
      desc: t("step2Desc"),
    },
    {
      id: "refill",
      icon: <Pill size={17} aria-hidden="true" />,
      title: t("step3Title"),
      desc: t("step3Desc"),
    },
  ];

  const commandActions = useMemo<CommandActionItem[]>(() => {
    const roleActions: CommandActionItem[] = roles.map((r) => {
      const Icon = roleIcons[r];
      return {
        id: `role-${r}`,
        label: `${t(r)} · ${rolePresets[r].persona}`,
        description: t(roleDescriptions[r]),
        group: "Workspace",
        keywords: `${r} ${rolePresets[r].persona}`,
        icon: <Icon size={16} aria-hidden="true" />,
        onSelect: () => onSelectRole(r),
      };
    });

    const sectionActions: CommandActionItem[] = [
      {
        id: "sec-how",
        label: t("howItWorksTitle"),
        description: t("howItWorksSub"),
        group: "Section",
        keywords: "capabilities book consult refill",
        icon: <CalendarDays size={16} aria-hidden="true" />,
        onSelect: () => {
          document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" });
        },
      },
      {
        id: "sec-flow",
        label: t("loginFlowHeading"),
        description: t("loginFlowEyebrow"),
        group: "Section",
        keywords: "continuity journey intake",
        icon: <Activity size={16} aria-hidden="true" />,
        onSelect: () => {
          document.getElementById("flow")?.scrollIntoView({ behavior: "smooth" });
        },
      },
      {
        id: "sec-safety",
        label: t("loginSafetyHeading"),
        description: t("loginConsentCardTitle"),
        group: "Section",
        keywords: "consent privacy dpdp safety checks",
        icon: <ShieldCheck size={16} aria-hidden="true" />,
        onSelect: () => {
          document.getElementById("safety-standards")?.scrollIntoView({ behavior: "smooth" });
        },
      },
      {
        id: "page-impl",
        label: t("implementation-status"),
        description: t("viewRealVsSimulated"),
        group: "Page",
        keywords: "real simulated planned status",
        icon: <BarChart3 size={16} aria-hidden="true" />,
        onSelect: () => {
          void router.navigate({ to: "/implementation-status" });
        },
      },
      {
        id: "page-privacy",
        label: t("privacyPolicyLink"),
        description: t("privacyHeroTitle"),
        group: "Page",
        keywords: "dpdp consent policy abha fhir",
        icon: <FileCheck2 size={16} aria-hidden="true" />,
        onSelect: () => {
          void router.navigate({ to: "/privacy" });
        },
      },
    ];

    return [...roleActions, ...sectionActions];
  }, [onSelectRole, router, t]);

  const identifierMeta = getIdentifierMeta(selectedRole);
  const passwordPolicy = evaluatePasswordPolicy(password, email);

  function selectPreset(role: Role) {
    if (isEmailLoginRole(role) !== isEmailLoginRole(selectedRole)) {
      setEmail("");
    }
    setSelectedRole(role);
    setPassword("");
    setShowPassword(false);
    setError("");
  }

  function switchConnectionMode(backend: boolean) {
    setUseBackendApi(backend);
    setError("");
    setPassword("");
    setShowPassword(false);
    if (backend) {
      void checkBackend();
    }
  }

  function recordFailedAttempt(message: string) {
    setFailedAttempts((prev) => {
      const next = prev + 1;
      if (next >= MAX_FAILED_ATTEMPTS) {
        setLockoutUntil(Date.now() + LOCKOUT_DURATION_MS);
        setError("Too many failed sign-in attempts. Please wait 30 seconds before trying again.");
      } else {
        setError(message);
      }
      return next;
    });
  }

  function jumpToDemoSignIn() {
    setAuthMode("quick");
    setError("");
    const el = document.getElementById("signin");
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    firstRoleRef.current?.focus();
  }

  function jumpToSignUp() {
    setAuthMode("signup");
    setBackendAction("register");
    setError("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    const el = document.getElementById("signin");
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    window.setTimeout(() => {
      signUpNameRef.current?.focus();
    }, 50);
  }

  function handleConsentPreviewToggle(key: ConsentKey, nextValue: boolean) {
    const res = saveConsent(key, nextValue);
    if (!res.ok) {
      toast.error(res.error ?? t("saveFailedToast"));
      return;
    }
    if (!res.unchanged) {
      toast.success(t("consentSavedToast"));
    }
  }

  async function handleCredentialSubmit(e: FormEvent) {
    e.preventDefault();
    setShowPassword(false);

    const now = Date.now();
    if (now < lockoutUntil) {
      const secs = Math.max(1, Math.ceil((lockoutUntil - now) / 1000));
      setError(`Sign-in temporarily locked. Please retry in ${secs}s.`);
      return;
    }
    if (lockoutUntil > 0 && now >= lockoutUntil) {
      setLockoutUntil(0);
      setFailedAttempts(0);
    }

    const trimmedIdentifier = email.trim();
    const normalizedIdentifier = trimmedIdentifier.toLowerCase();
    if (
      !trimmedIdentifier ||
      trimmedIdentifier.length > 254 ||
      hasControlChars(trimmedIdentifier) ||
      containsUnsafeMarkup(trimmedIdentifier)
    ) {
      recordFailedAttempt(
        identifierMeta.isEmail
          ? "Enter a valid email ID."
          : "Enter a valid hospital ID (4–32 letters, numbers, or - _ .).",
      );
      return;
    }

    if (identifierMeta.isEmail) {
      if (!EMAIL_PATTERN.test(normalizedIdentifier)) {
        recordFailedAttempt("Enter a valid email ID (e.g. name@example.com).");
        return;
      }
    } else if (
      !HOSPITAL_ID_PATTERN.test(trimmedIdentifier) &&
      !EMAIL_PATTERN.test(normalizedIdentifier)
    ) {
      recordFailedAttempt(
        "Enter a valid hospital ID (4–32 letters, numbers, or - _ .) or hospital email.",
      );
      return;
    }

    const policy = evaluatePasswordPolicy(password, normalizedIdentifier);
    if (!policy.valid) {
      recordFailedAttempt(
        !policy.notCommon
          ? "Choose a unique strong password that avoids common words or your ID."
          : !policy.noRepeats
            ? "Password cannot contain 3 or more repeated characters in a row."
            : t("loginInvalidCreds"),
      );
      return;
    }

    const isRegisterFlow = authMode === "signup" || (useBackendApi && backendAction === "register");
    const trimmedName = fullName.trim();

    if (isRegisterFlow) {
      if (
        !trimmedName ||
        trimmedName.length > 120 ||
        hasControlChars(trimmedName) ||
        containsUnsafeMarkup(trimmedName)
      ) {
        recordFailedAttempt("Enter a valid full name without special markup characters.");
        return;
      }
      if (authMode === "signup" && password !== confirmPassword) {
        recordFailedAttempt(t("loginPasswordsMismatch"));
        return;
      }
      if (authMode === "signup" && !signUpConsent) {
        recordFailedAttempt(t("loginSignUpConsentError"));
        return;
      }
    }

    if (!useBackendApi) {
      if (typeof globalThis.crypto?.subtle?.digest === "function") {
        const bytes = new TextEncoder().encode(`${normalizedIdentifier}:${password}`);
        await globalThis.crypto.subtle.digest("SHA-256", bytes);
      }
      if (authMode === "signup") {
        toast.success(t("loginSignUpSuccess"));
      }
      setFailedAttempts(0);
      setLockoutUntil(0);
      setPassword("");
      setConfirmPassword("");
      setError("");
      signInLocalAccount({
        role: selectedRole,
        email: normalizedIdentifier,
        mode: authMode === "signup" ? "signup" : "credentials",
        name: trimmedName || undefined,
        qualifications: qualifications.trim() || undefined,
        registrationNumber: registrationNumber.trim() || undefined,
      });
      if (typeof window !== "undefined") {
        const currentPath = window.location.pathname;
        if (!currentPath.startsWith("/workspace/")) {
          void router.navigate({ to: "/workspace/$view", params: { view: "overview" } });
        }
      }
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const reachable = await checkBackend();
      if (!reachable) {
        setError(
          "Spring Boot API is unreachable on this host. Switch to Demo Session below to sign in right away, or connect a live backend server.",
        );
        return;
      }
      const authedRole = isRegisterFlow
        ? await registerWithBackend({
            email: normalizedIdentifier,
            password,
            role: selectedRole,
            name: trimmedName || "CareLoop Patient",
          })
        : await signInWithBackend(normalizedIdentifier, password);
      setFailedAttempts(0);
      setLockoutUntil(0);
      toast.success(`Authenticated with Spring Boot (${authedRole})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      recordFailedAttempt(
        backendOnline === false
          ? `Spring Boot backend is unreachable (${backendStatus}). Switch to Demo Session below or verify your backend server connection.`
          : msg,
      );
    } finally {
      setPassword("");
      setConfirmPassword("");
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground transition-colors">
      <a
        href="#top"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        {t("skipToContent")}
      </a>

      <div className="sticky top-0 z-40">
        {/* Slim Emergency Top Bar */}
        <div className="emergency-top-bar" role="region" aria-label="Emergency notice">
          <AlertTriangle size={12} className="shrink-0 opacity-90" aria-hidden="true" />
          <span className="truncate">{t("emergencyTopBar")}</span>
        </div>

        {/* Three-Zone Hairline Header */}
        <header className="w-full border-b border-border bg-background/88 backdrop-blur-md">
          <div className="max-w-[1360px] mx-auto px-3 sm:px-8 h-15 flex items-center justify-between gap-2 sm:gap-6">
            <a
              href="#top"
              className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground whitespace-nowrap shrink-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              <span className="w-7 h-7 rounded-lg bg-primary text-primary-foreground grid place-items-center shrink-0">
                <Activity size={16} strokeWidth={2.4} aria-hidden="true" />
              </span>
              <span>
                Care<span className="text-primary">Loop</span>
              </span>
            </a>

            <PillNav items={navItems} ariaLabel="Primary" />

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <CommandPalette actions={commandActions} />
              <ThemeToggleButton />
              <Magnet>
                <Button
                  onClick={() => onSelectRole("patient")}
                  className="whitespace-nowrap shrink-0 px-2.5 sm:px-4 h-8 text-[11px] sm:text-xs font-medium"
                >
                  <span className="max-w-[7.5rem] sm:max-w-none truncate">
                    {t("loginQuickPatient")}
                  </span>
                  <ArrowUpRight size={14} className="hidden sm:inline" aria-hidden="true" />
                </Button>
              </Magnet>
            </div>
          </div>
        </header>
      </div>

      <main id="top" tabIndex={-1} className="flex-1">
        {/* 1. HERO (SOFT AURORA + SPLIT TEXT + METRIC CARDS) + WORKSPACE SELECTOR + VISUAL & STEPPER */}
        <section className="relative overflow-hidden">
          <SoftAurora />
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 pt-6 pb-12 lg:pt-9 lg:pb-16 space-y-8 lg:space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
              {/* Left Hero Column */}
              <div className="lg:col-span-7 flex flex-col gap-4 min-w-0 lg:pt-2">
                <p className="text-xs font-medium text-primary flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{t("hospital")}</span>
                  <span aria-hidden="true">·</span>
                  <span>Bengaluru</span>
                  <span aria-hidden="true">·</span>
                  <span>Allopathy &amp; Ayurveda</span>
                  <span aria-hidden="true">·</span>
                  <span>{t("demo")}</span>
                </p>

                <SplitText
                  text={t("loginHeadline")}
                  className="text-[clamp(1.9rem,3.6vw,3.4rem)] font-bold leading-[1.08] tracking-[-0.025em] text-foreground max-w-[18ch]"
                />

                <p className="text-sm sm:text-base leading-relaxed text-muted-foreground max-w-[60ch]">
                  {t("loginLead")}
                </p>

                <p className="text-xs font-medium text-foreground">{t("safetyAiRule")}</p>

                {/* Hero Actions: Magnet "Try the Demo" + Sign up + Implementation Status */}
                <div className="pt-1 flex flex-wrap items-center gap-3 sm:gap-4">
                  <Magnet>
                    <Button
                      onClick={jumpToDemoSignIn}
                      size="lg"
                      className="h-10 sm:h-11 px-5 sm:px-6"
                    >
                      {t("tryDemoBtn")}
                      <ArrowRight size={16} aria-hidden="true" />
                    </Button>
                  </Magnet>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={jumpToSignUp}
                    className="h-10 sm:h-11 px-5 bg-card"
                  >
                    {t("loginSignUpTab")}
                  </Button>
                  <Link
                    to="/implementation-status"
                    className="text-xs font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
                  >
                    {t("implementation-status")}
                  </Link>
                </div>

                {/* Streamlined 5-Metric Hairline Strip */}
                <div className="pt-2 grid grid-cols-2 sm:grid-cols-5 gap-2.5 tabular-nums">
                  <MetricCard
                    value={2}
                    prefix="<"
                    suffix=" min"
                    label={t("outcomeBookSpeed")}
                    compact
                  />
                  <MetricCard value={10} label={t("outcomeIntake")} compact />
                  <MetricCard value={3} label={t("outcomeLanguages")} compact />
                  <MetricCard value={totalSafetyChecks} label={t("outcomeSafetyTests")} compact />
                  <MetricCard
                    value={Object.keys(roleViews).length}
                    label="role workspaces"
                    compact
                  />
                </div>
              </div>

              {/* Right / Directly-Under-Hero Role Sign-In Card */}
              <aside
                id="signin"
                aria-label={t("loginTitle")}
                className="lg:col-span-5 flex flex-col justify-between bg-card border border-border rounded-xl p-5 sm:p-6 min-w-0"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
                        {t("loginTitle")}
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">{t("loginSubtitle")}</p>
                      {pendingView && (
                        <p className="text-xs font-medium text-primary mt-1">
                          {t("sessionReloadNotice")} (/workspace/{pendingView})
                        </p>
                      )}
                    </div>

                    {/* Gooey Nav Language Toggle */}
                    <GooeyNav
                      id="languages"
                      ariaLabel={t("language")}
                      options={langOptions}
                      value={language}
                      onChange={setLanguage}
                    />
                  </div>

                  {/* Interactive Sign-in Mode Switcher */}
                  <div
                    role="tablist"
                    aria-label="Sign in mode"
                    className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-muted"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === "quick"}
                      onClick={() => {
                        setAuthMode("quick");
                        setError("");
                      }}
                      className={`py-2 px-1.5 text-[11px] sm:text-xs font-medium leading-tight rounded-md transition-colors cursor-pointer min-w-0 ${
                        authMode === "quick"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t("loginQuickTab")}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === "credentials"}
                      onClick={() => {
                        setAuthMode("credentials");
                        setBackendAction("login");
                        setError("");
                      }}
                      className={`py-2 px-1.5 text-[11px] sm:text-xs font-medium leading-tight rounded-md transition-colors cursor-pointer min-w-0 ${
                        authMode === "credentials"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t("loginCredentialsTab")}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === "signup"}
                      onClick={() => {
                        setAuthMode("signup");
                        setBackendAction("register");
                        setPassword("");
                        setConfirmPassword("");
                        setShowPassword(false);
                        setError("");
                      }}
                      className={`py-2 px-1.5 text-[11px] sm:text-xs font-medium leading-tight rounded-md transition-colors cursor-pointer min-w-0 ${
                        authMode === "signup"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t("loginSignUpTab")}
                    </button>
                  </div>

                  {authMode === "quick" ? (
                    <div className="space-y-2">
                      {roles.map((r, idx) => {
                        const Icon = roleIcons[r];
                        const preset = rolePresets[r];
                        return (
                          <SpotlightCard key={r}>
                            <button
                              ref={idx === 0 ? firstRoleRef : undefined}
                              type="button"
                              onClick={() => onSelectRole(r)}
                              className="w-full py-2.5 px-3 flex items-center gap-3 text-left transition-colors group cursor-pointer"
                            >
                              <span className="w-9 h-9 rounded-lg bg-secondary text-primary grid place-items-center shrink-0 transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                                <Icon size={18} aria-hidden="true" />
                              </span>
                              <span className="flex-1 min-w-0">
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <strong className="text-sm font-semibold text-foreground shrink-0">
                                    {t(r)}
                                  </strong>
                                  <span aria-hidden="true" className="text-muted-foreground">
                                    ·
                                  </span>
                                  <span className="text-xs text-muted-foreground truncate">
                                    {preset.persona}
                                  </span>
                                </span>
                                <span className="block text-xs text-muted-foreground mt-0.5 truncate">
                                  {t(roleDescriptions[r])}
                                </span>
                              </span>
                              <ArrowUpRight
                                size={16}
                                aria-hidden="true"
                                className="text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0"
                              />
                            </button>
                          </SpotlightCard>
                        );
                      })}
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => void handleCredentialSubmit(e)}
                      noValidate
                      className="space-y-4"
                    >
                      {liveBackendAvailable && (
                        <div className="rounded-lg border border-border bg-secondary/30 p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                              <Database size={14} className="text-primary" aria-hidden="true" />
                              {useBackendApi
                                ? "Hospital Account · Spring Boot API"
                                : "Standard Credential Sign-in"}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-muted">
                            <button
                              type="button"
                              onClick={() => switchConnectionMode(false)}
                              className={`py-1.5 px-2 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                                !useBackendApi
                                  ? "bg-card text-foreground shadow-xs"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              Standard Sign-in
                            </button>
                            <button
                              type="button"
                              onClick={() => switchConnectionMode(true)}
                              className={`py-1.5 px-2 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                                useBackendApi
                                  ? "bg-card text-foreground shadow-xs"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              Live Spring Boot API
                            </button>
                          </div>
                          {useBackendApi && backendOnline === false && (
                            <div className="rounded-md border border-warning/40 bg-warning-soft p-2.5 text-[11px] text-foreground space-y-2">
                              <p className="leading-relaxed">
                                The configured CareLoop backend server is temporarily unreachable.
                                You can retry connecting or switch back to Standard Sign-in.
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void checkBackend()}
                                  className="h-7 text-[11px] bg-card"
                                >
                                  Retry connection
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => switchConnectionMode(false)}
                                  className="h-7 text-[11px] bg-card"
                                >
                                  Switch to Standard Sign-in
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {liveBackendAvailable && useBackendApi && (
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="inline-flex gap-1 p-0.5 rounded-md bg-muted">
                            <button
                              type="button"
                              onClick={() => setBackendAction("login")}
                              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                                backendAction === "login"
                                  ? "bg-card text-foreground shadow-xs"
                                  : "text-muted-foreground"
                              }`}
                            >
                              Sign in
                            </button>
                            <button
                              type="button"
                              onClick={() => setBackendAction("register")}
                              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                                backendAction === "register"
                                  ? "bg-card text-foreground shadow-xs"
                                  : "text-muted-foreground"
                              }`}
                            >
                              Register account
                            </button>
                          </div>
                        </div>
                      )}

                      <div>
                        <span className="block text-xs font-medium text-muted-foreground mb-2">
                          {useBackendApi && backendAction === "login"
                            ? "Select account role"
                            : t("loginSubtitle")}
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          {roles.map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => selectPreset(r)}
                              className={`py-2 px-1.5 text-[11px] leading-tight text-center font-medium rounded-md border transition-colors cursor-pointer ${
                                selectedRole === r
                                  ? "bg-secondary border-primary text-primary font-semibold"
                                  : "bg-background border-border text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {t(r)}
                            </button>
                          ))}
                        </div>
                      </div>

                      {(authMode === "signup" ||
                        authMode === "credentials" ||
                        (liveBackendAvailable && useBackendApi && backendAction === "register")) &&
                        !(useBackendApi && backendAction === "login") && (
                          <label className="care-field">
                            <span>
                              {authMode === "credentials" && !useBackendApi
                                ? selectedRole === "doctor"
                                  ? "Your doctor name (shown across portal)"
                                  : selectedRole === "ayurveda"
                                    ? "Your practitioner name (shown across portal)"
                                    : t("loginOptionalNameLabel")
                                : t("patientName")}
                            </span>
                            <input
                              ref={authMode === "signup" ? signUpNameRef : undefined}
                              type="text"
                              autoComplete="name"
                              required={
                                authMode === "signup" ||
                                (useBackendApi && backendAction === "register")
                              }
                              maxLength={120}
                              value={fullName}
                              onChange={(e) => {
                                lastAutoFilledNameRef.current = "";
                                setFullName(e.target.value);
                                if (error) setError("");
                              }}
                              placeholder={
                                authMode === "credentials" && !useBackendApi
                                  ? selectedRole === "doctor"
                                    ? "e.g., Dr. Priya Nair"
                                    : selectedRole === "ayurveda"
                                      ? "e.g., Dr. Arjun Rao"
                                      : t("loginOptionalNamePlaceholder")
                                  : t("loginFullNamePlaceholder")
                              }
                            />
                          </label>
                        )}

                      {(selectedRole === "doctor" || selectedRole === "ayurveda") &&
                        (authMode === "signup" || authMode === "credentials") &&
                        !useBackendApi && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <label className="care-field">
                              <span>Qualifications (optional)</span>
                              <input
                                type="text"
                                value={qualifications}
                                onChange={(e) => setQualifications(e.target.value)}
                                placeholder={
                                  selectedRole === "ayurveda" ? "e.g., BAMS, MD" : "e.g., MBBS, MD"
                                }
                              />
                            </label>
                            <label className="care-field">
                              <span>Registration No. (optional)</span>
                              <input
                                type="text"
                                value={registrationNumber}
                                onChange={(e) => setRegistrationNumber(e.target.value)}
                                placeholder={
                                  selectedRole === "ayurveda"
                                    ? "e.g., KAUPB-1234"
                                    : "e.g., KMC-12345"
                                }
                              />
                            </label>
                          </div>
                        )}

                      <label className="care-field">
                        <span>{identifierMeta.label}</span>
                        <input
                          type={identifierMeta.isEmail ? "email" : "text"}
                          autoComplete={identifierMeta.isEmail ? "email" : "username"}
                          spellCheck={false}
                          autoCapitalize="none"
                          maxLength={254}
                          required
                          aria-invalid={Boolean(error)}
                          value={email}
                          onChange={(e) => {
                            const nextEmail = e.target.value;
                            setEmail(nextEmail);
                            if (authMode === "credentials" && !useBackendApi) {
                              const saved = readLocalAccountProfile(nextEmail);
                              if (
                                saved?.name &&
                                (!fullName.trim() || fullName === lastAutoFilledNameRef.current)
                              ) {
                                lastAutoFilledNameRef.current = saved.name;
                                setFullName(saved.name);
                              } else if (
                                !saved?.name &&
                                fullName === lastAutoFilledNameRef.current
                              ) {
                                lastAutoFilledNameRef.current = "";
                                setFullName("");
                              }
                            }
                            if (error) setError("");
                          }}
                          placeholder={identifierMeta.placeholder}
                        />
                      </label>

                      <label className="care-field">
                        <span>{t("loginPasswordLabel")}</span>
                        <div className="relative">
                          <input
                            type={showPassword ? "text" : "password"}
                            autoComplete={
                              authMode === "signup" ||
                              (useBackendApi && backendAction === "register")
                                ? "new-password"
                                : "current-password"
                            }
                            minLength={12}
                            maxLength={128}
                            required
                            aria-invalid={Boolean(error)}
                            aria-describedby="password-policy-hint"
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              if (error) setError("");
                            }}
                            placeholder="Strong password (12+ chars, A-Z, a-z, 0-9 & symbol)"
                            className="pr-10"
                          />
                          <button
                            type="button"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        <span
                          id="password-policy-hint"
                          className="block text-[11px] text-muted-foreground mt-1"
                        >
                          Must be strong: 12+ chars with uppercase, lowercase, number, and symbol
                          (no spaces or repeated runs).
                          {passwordPolicy.strengthLabel && (
                            <>
                              {" "}
                              ·{" "}
                              <strong
                                className={
                                  passwordPolicy.valid
                                    ? "text-success"
                                    : "text-warning font-semibold"
                                }
                              >
                                {passwordPolicy.strengthLabel}
                              </strong>
                            </>
                          )}
                          {failedAttempts > 0 && failedAttempts < MAX_FAILED_ATTEMPTS
                            ? ` · ${MAX_FAILED_ATTEMPTS - failedAttempts} attempts remaining`
                            : ""}
                        </span>
                      </label>

                      {authMode === "signup" && (
                        <>
                          <label className="care-field">
                            <span>{t("loginConfirmPasswordLabel")}</span>
                            <input
                              type={showPassword ? "text" : "password"}
                              autoComplete="new-password"
                              minLength={12}
                              maxLength={128}
                              required
                              aria-invalid={Boolean(error)}
                              value={confirmPassword}
                              onChange={(e) => {
                                setConfirmPassword(e.target.value);
                                if (error) setError("");
                              }}
                              placeholder={t("loginConfirmPasswordPlaceholder")}
                            />
                          </label>

                          <label className="flex items-start gap-2.5 text-xs text-muted-foreground cursor-pointer">
                            <input
                              type="checkbox"
                              checked={signUpConsent}
                              onChange={(e) => {
                                setSignUpConsent(e.target.checked);
                                if (error) setError("");
                              }}
                              className="mt-0.5 h-4 w-4 rounded border-border accent-primary shrink-0"
                            />
                            <span className="leading-relaxed">{t("loginSignUpConsent")}</span>
                          </label>

                          {!useBackendApi && (
                            <p className="text-[11px] text-muted-foreground">
                              {t("loginSignUpDemoNote")}
                            </p>
                          )}
                        </>
                      )}

                      {error && (
                        <p role="alert" className="text-xs text-destructive font-medium">
                          {error}
                        </p>
                      )}

                      <Button
                        type="submit"
                        disabled={submitting || (lockoutUntil > 0 && Date.now() < lockoutUntil)}
                        className="w-full h-11 text-sm font-semibold"
                      >
                        <Lock size={15} aria-hidden="true" />
                        {submitting
                          ? "Connecting..."
                          : useBackendApi
                            ? `${authMode === "signup" || backendAction === "register" ? "Register & sign in" : "Sign in via Spring Boot"}`
                            : authMode === "signup"
                              ? `${t("loginSignUpButton")} · ${t(selectedRole)}`
                              : `${t("loginSignInButton")} · ${t(selectedRole)}`}
                      </Button>
                    </form>
                  )}

                  <div className="pt-1 text-center text-xs text-muted-foreground">
                    {authMode === "signup" ? (
                      <>
                        {t("loginHaveAccountPrompt")}{" "}
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode("credentials");
                            setBackendAction("login");
                            setError("");
                          }}
                          className="font-semibold text-primary underline underline-offset-4 hover:text-primary/80 cursor-pointer"
                        >
                          {t("loginCredentialsTab")}
                        </button>
                      </>
                    ) : (
                      <>
                        {t("loginNewHerePrompt")}{" "}
                        <button
                          type="button"
                          onClick={jumpToSignUp}
                          className="font-semibold text-primary underline underline-offset-4 hover:text-primary/80 cursor-pointer"
                        >
                          {t("loginSignUpTab")}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-border flex items-start gap-2 text-xs text-muted-foreground">
                  <ShieldCheck
                    size={15}
                    className="text-primary shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="leading-relaxed">{t("roleNote")}</p>
                </div>
              </aside>
            </div>

            {/* Tilted Lounge Visual + Connected Stepper ("How CareLoop works") */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <TiltedCard className="lg:col-span-5 min-w-0">
                <div className="relative rounded-xl overflow-hidden border border-border bg-secondary/40 aspect-[16/9] lg:aspect-auto lg:h-full min-h-[220px] w-full">
                  {!heroImgFailed ? (
                    <img
                      src={loginSanctuary}
                      alt={t("loginHeroAlt")}
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-secondary via-background to-hero p-6 text-center">
                      <Hospital size={34} className="text-primary" aria-hidden="true" />
                      <p className="text-sm font-medium text-foreground">{t("hospital")}</p>
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent pointer-events-none"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-2 text-white">
                    <p className="text-xs sm:text-sm font-medium tracking-tight">
                      {t("loginHeroCaption")}
                    </p>
                    <span className="text-xs text-white/90 tabular-nums">
                      Outpatient 8 AM–8 PM · Emergency 24h
                    </span>
                  </div>
                </div>
              </TiltedCard>

              <Stepper
                steps={howItWorksSteps}
                title={t("howItWorksTitle")}
                subtitle={t("howItWorksSub")}
                titleId="how-it-works-title"
              />
            </div>
          </div>
        </section>

        {/* 2. CORE OUTPATIENT CONTINUITY (CLEAN HAIRLINE CARDS) */}
        <section id="capabilities" className="scroll-mt-32 border-t border-border bg-card/30">
          <ScrollReveal className="max-w-[1360px] mx-auto px-4 sm:px-8 py-14 lg:py-20 space-y-10">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-medium text-primary">{t("loginCapEyebrow")}</p>
              <h2
                className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground"
                style={{ textWrap: "balance" }}
              >
                {t("loginCapHeading")}
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Marquee Capability Card (7 cols) */}
              <article className="lg:col-span-7 bg-card border border-border hover:border-[var(--line-strong)] transition-all duration-200 hover:-translate-y-0.5 rounded-xl overflow-hidden flex flex-col justify-between min-w-0">
                <TiltedCard maxTilt={2.5}>
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-muted">
                    {!docImgFailed ? (
                      <img
                        src={doctorBriefImg}
                        alt={t("loginDocImgAlt")}
                        referrerPolicy="no-referrer"
                        onError={() => setDocImgFailed(true)}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-secondary/50">
                        <Stethoscope size={32} className="text-primary" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                </TiltedCard>
                <div className="p-6 sm:p-7 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-medium text-muted-foreground">
                        {t("loginCapCard1Kicker")}
                      </span>
                      <Button
                        variant="link"
                        className="px-0 h-auto text-xs font-semibold"
                        onClick={() => onSelectRole("doctor")}
                      >
                        {t("loginCapCard1Action")}
                        <ArrowRight size={14} aria-hidden="true" />
                      </Button>
                    </div>
                    <h3 className="text-xl font-semibold tracking-tight text-foreground">
                      {t("loginCapCard1Title")}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {t("loginCapCard1Body")}
                    </p>
                  </div>
                </div>
              </article>

              {/* Secondary Capability Card + Pharmacy Receipt Printer (5 cols) */}
              <article className="lg:col-span-5 bg-card border border-border hover:border-[var(--line-strong)] transition-all duration-200 hover:-translate-y-0.5 rounded-xl overflow-hidden flex flex-col justify-between min-w-0">
                <TiltedCard maxTilt={2.5}>
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
                    {!pharmImgFailed ? (
                      <img
                        src={pharmacyCareImg}
                        alt={t("loginPharmImgAlt")}
                        referrerPolicy="no-referrer"
                        onError={() => setPharmImgFailed(true)}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-secondary/50">
                        <Pill size={32} className="text-primary" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                </TiltedCard>
                <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-medium text-muted-foreground">
                        {t("loginCapCard2Kicker")}
                      </span>
                      <Button
                        variant="link"
                        className="px-0 h-auto text-xs font-semibold"
                        onClick={() => onSelectRole("pharmacist")}
                      >
                        {t("loginCapCard2Action")}
                        <ArrowRight size={14} aria-hidden="true" />
                      </Button>
                    </div>
                    <h3 className="text-xl font-semibold tracking-tight text-foreground">
                      {t("loginCapCard2Title")}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {t("loginCapCard2Body")}
                    </p>
                  </div>
                  <ReceiptPrinter />
                </div>
              </article>
            </div>
          </ScrollReveal>
        </section>

        {/* 3. END-TO-END CARE LOOP (SWIPE TABS + STAR BORDER + SPRING CHECK) */}
        <section id="flow" className="scroll-mt-32 border-t border-border bg-background">
          <ScrollReveal className="max-w-[1360px] mx-auto px-4 sm:px-8 py-14 lg:py-20 space-y-6">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-medium text-primary">{t("loginFlowEyebrow")}</p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                {t("loginFlowHeading")}
              </h2>
            </div>

            <SwipeTabs
              tabs={journeyStages.map((s) => ({ id: s.id, label: s.label }))}
              activeId={activeStage}
              onChange={setActiveStage}
              ariaLabel="Care continuity stages"
            >
              <div className="bg-card border border-border rounded-xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                    {currentStage.headline}
                  </h3>
                  <p className="text-sm sm:text-[15px] leading-relaxed text-muted-foreground max-w-[62ch]">
                    {currentStage.summary}
                  </p>
                  <div className="pt-2">
                    <StarBorder>
                      <Button
                        onClick={() => onSelectRole(currentStage.role)}
                        className="whitespace-nowrap shrink-0"
                      >
                        {currentStage.cta}
                        <ArrowUpRight size={16} aria-hidden="true" />
                      </Button>
                    </StarBorder>
                  </div>
                </div>

                <div className="lg:col-span-5 divide-y divide-border border-t lg:border-t-0 lg:border-l border-border pt-6 lg:pt-0 lg:pl-8">
                  {currentStage.points.map((point) => (
                    <div key={point} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                      <SpringCheck checked size={18} className="mt-0.5" />
                      <p className="text-xs sm:text-sm leading-relaxed text-foreground">{point}</p>
                    </div>
                  ))}
                </div>
              </div>
            </SwipeTabs>
          </ScrollReveal>
        </section>

        {/* 4. PRIVACY & SAFETY ARCHITECTURE (MAGIC BENTO + HAIRLINE LISTS) */}
        <section id="safety-standards" className="scroll-mt-32 border-t border-border bg-card/30">
          <ScrollReveal className="max-w-[1360px] mx-auto px-4 sm:px-8 py-14 lg:py-20 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium text-primary">{t("loginSafetyEyebrow")}</p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                {t("loginSafetyHeading")}
              </h2>
            </div>

            <MagicBento>
              {/* Bento 1: 6-Switch Consent Center with live Squish Switches */}
              <MagicBentoCard className="lg:col-span-7">
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-lg bg-secondary text-primary grid place-items-center shrink-0">
                      <ShieldCheck size={19} aria-hidden="true" />
                    </span>
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-base font-semibold text-foreground">
                        {t("loginConsentCardTitle")}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {t("loginConsentCardBody")}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 divide-y sm:divide-y-0 border-t border-border pt-1">
                    {consentPreviewRows.map((item) => {
                      const isOn = state.consent[item.key];
                      const labelText = t(item.labelKey);
                      return (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-3 py-2.5 sm:border-b border-border/70"
                        >
                          <span
                            id={`landing-consent-${item.key}`}
                            className="text-xs font-medium text-foreground truncate"
                          >
                            {labelText}
                          </span>
                          <SquishSwitch
                            size="sm"
                            checked={isOn}
                            ariaLabelledBy={`landing-consent-${item.key}`}
                            onCheckedChange={(val) => handleConsentPreviewToggle(item.key, val)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </MagicBentoCard>

              {/* Bento 2: 55 Safety Checks with interactive Spring Check list */}
              <MagicBentoCard className="lg:col-span-5">
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-lg bg-secondary text-primary grid place-items-center shrink-0">
                      <FileCheck2 size={19} aria-hidden="true" />
                    </span>
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-base font-semibold text-foreground">
                        {t("loginAttackCardTitle")}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {t("loginAttackCardBody")}
                      </p>
                    </div>
                  </div>

                  <ul className="divide-y divide-border/70 border-t border-border">
                    {[
                      {
                        id: "internal",
                        label: `${attackTestVectors.length} internal attack tests`,
                      },
                      {
                        id: "unseen",
                        label: `${unseenAttackVectors.length} unseen attack tests`,
                      },
                      {
                        id: "harmless",
                        label: `${harmlessMessages.length} harmless controls`,
                      },
                    ].map((check) => {
                      const active = !!safetyChecksVerified[check.id];
                      return (
                        <li key={check.id}>
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setSafetyChecksVerified((prev) => ({
                                ...prev,
                                [check.id]: !prev[check.id],
                              }))
                            }
                            className="w-full flex items-center gap-2.5 py-2.5 px-1 text-left text-xs font-medium text-foreground hover:text-primary transition-colors cursor-pointer"
                          >
                            <SpringCheck checked={active} size={18} />
                            <span className="tabular-nums">{check.label}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </MagicBentoCard>

              {/* Bento 3: DPDP, ABHA & ABDM FHIR R4 */}
              <MagicBentoCard className="lg:col-span-7">
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-lg bg-secondary text-primary grid place-items-center shrink-0">
                      <CalendarDays size={19} aria-hidden="true" />
                    </span>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-foreground">
                          {t("loginComplianceCardTitle")}
                        </h3>
                        <span className="text-[11px] font-medium text-primary">
                          · {t("demoSimulationBadge")}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {t("loginComplianceCardBody")}
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-border/70 border-t border-border/70 pt-2 text-xs">
                    {["DPDP", "ABDM FHIR R4", "ABHA", "72-hour breach tracking"].map((claim) => (
                      <div
                        key={claim}
                        className="py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="font-medium text-foreground">{claim}</span>
                        <span className="inline-flex items-center gap-2.5">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {t("demoSimulationBadge")}
                          </span>
                          <Link
                            to="/implementation-status"
                            className="text-[11px] font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
                          >
                            {t("viewRealVsSimulated")}
                          </Link>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </MagicBentoCard>

              {/* Bento 4: Multilingual & Accessible */}
              <MagicBentoCard className="lg:col-span-5">
                <div className="space-y-3 flex-1 flex flex-col justify-between">
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-lg bg-secondary text-primary grid place-items-center shrink-0">
                      <Hospital size={19} aria-hidden="true" />
                    </span>
                    <div className="space-y-1.5 min-w-0">
                      <h3 className="text-base font-semibold text-foreground">
                        {t("loginLangCardTitle")}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {t("loginLangCardBody")}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>EN · ಕನ್ನಡ · हिन्दी</span>
                    <span className="font-medium text-foreground">WCAG AA · 112 Triage</span>
                  </div>
                </div>
              </MagicBentoCard>
            </MagicBento>

            {/* Secondary Evaluation Link Band */}
            <div className="flex flex-wrap items-center justify-between gap-6 pt-2">
              <div className="space-y-1">
                <h3 className="text-lg font-bold tracking-tight text-foreground">
                  {t("loginBottomHeading")}
                </h3>
                <p className="text-xs text-muted-foreground">{t("loginBottomSub")}</p>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  onSelectRole("admin");
                  void router.navigate({
                    to: "/workspace/$view",
                    params: { view: "evaluation" },
                  });
                }}
              >
                <BarChart3 size={16} aria-hidden="true" />
                {t("loginBottomEvalBtn")}
              </Button>
            </div>
          </ScrollReveal>
        </section>
      </main>

      {/* Clean Footer: Disclaimers, Links, Fictional Contact & Squish Switch Dark-Mode Toggle */}
      <footer className="border-t border-border bg-card">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row flex-wrap items-start sm:items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <Activity size={15} className="text-primary" aria-hidden="true" />
              <span>
                {t("app")} · {t("hospital")}
              </span>
            </div>
            <p className="font-medium text-foreground">{t("medicalDisclaimer")}</p>
            <p className="text-muted-foreground">{t("safetyAiRule")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <Link
              to="/implementation-status"
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              {t("implementation-status")}
            </Link>
            <Link
              to="/privacy"
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              {t("privacyPolicyLink")}
            </Link>
            <span className="break-words">
              {t("contactLabel")}: {t("contactDetails")}
            </span>
            <div className="inline-flex items-center gap-2 pl-1">
              {isDark ? (
                <Moon size={14} className="text-primary shrink-0" aria-hidden="true" />
              ) : (
                <Sun size={14} className="text-primary shrink-0" aria-hidden="true" />
              )}
              <span id="footer-dark-mode-label" className="text-xs font-medium text-foreground">
                Dark mode
              </span>
              <SquishSwitch
                size="sm"
                checked={isDark}
                ariaLabelledBy="footer-dark-mode-label"
                onCheckedChange={() => toggleTheme()}
              />
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
