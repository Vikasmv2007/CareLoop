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
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Sun,
  UserRoundCheck,
} from "lucide-react";
import { Link, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import { useTheme } from "@/lib/careloop/theme";
import {
  roleViews,
  attackTestVectors,
  unseenAttackVectors,
  harmlessMessages,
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
  SoftAurora,
  SplitText,
  SpotlightCard,
  SpringCheck,
  SquishSwitch,
  StarBorder,
  StatusMark,
  Stepper,
  SwipeTabs,
  TiltedCard,
  type CommandActionItem,
} from "./motion-ui";
import loginSanctuary from "@/assets/images/careloop_login_sanctuary_1796053703854.jpg";
import doctorBriefImg from "@/assets/images/careloop_doctor_brief_1796053908866.jpg";
import pharmacyCareImg from "@/assets/images/careloop_pharmacy_care_1796053908897.jpg";

const roles: Role[] = ["patient", "doctor", "admin", "pharmacist", "walkin"];

const roleDescriptions: Record<Role, TextKey> = {
  patient: "rolePatientDesc",
  doctor: "roleDoctorDesc",
  admin: "roleAdminDesc",
  pharmacist: "rolePharmacistDesc",
  walkin: "roleWalkinDesc",
};

const roleIcons: Record<Role, typeof Activity> = {
  patient: HeartHandshake,
  doctor: Stethoscope,
  admin: Hospital,
  pharmacist: Pill,
  walkin: UserRoundCheck,
};

const rolePresets: Record<Role, { persona: string; email: string; backendEmail: string }> = {
  patient: {
    persona: "Ananya Sharma",
    email: "ananya.sharma@careloop.demo",
    backendEmail: "patient@careloop.local",
  },
  doctor: {
    persona: "Dr. Meera Krishnan · Allopathy",
    email: "meera.krishnan@careloop.demo",
    backendEmail: "doctor@careloop.local",
  },
  admin: {
    persona: "Nisha Rao · Reception & Ops",
    email: "nisha.rao@careloop.demo",
    backendEmail: "admin@careloop.local",
  },
  pharmacist: {
    persona: "Sanjay Desai · Pharmacy",
    email: "sanjay.desai@careloop.demo",
    backendEmail: "pharmacist@careloop.local",
  },
  walkin: {
    persona: "Guest Check-in",
    email: "walkin.guest@careloop.demo",
    backendEmail: "walkin@careloop.local",
  },
};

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
    saveConsent,
    t,
    language,
    setLanguage,
    backendOnline,
    backendStatus,
    checkBackend,
    signInWithBackend,
    registerWithBackend,
  } = useCare();
  const { isDark, toggleTheme } = useTheme();
  const router = useRouter();
  const [authMode, setAuthMode] = useState<"quick" | "credentials">("quick");
  const [useBackendApi, setUseBackendApi] = useState<boolean>(false);
  const [backendAction, setBackendAction] = useState<"login" | "register">("login");
  const [selectedRole, setSelectedRole] = useState<Role>("patient");
  const [email, setEmail] = useState(rolePresets.patient.email);
  const [password, setPassword] = useState("CareLoop@2026");
  const [fullName, setFullName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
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

  function selectPreset(role: Role, backend = useBackendApi) {
    setSelectedRole(role);
    setEmail(backend ? rolePresets[role].backendEmail : rolePresets[role].email);
    setPassword(backend ? "Password123!" : "CareLoop@2026");
    setError("");
  }

  function switchConnectionMode(backend: boolean) {
    setUseBackendApi(backend);
    setError("");
    setEmail(backend ? rolePresets[selectedRole].backendEmail : rolePresets[selectedRole].email);
    setPassword(backend ? "Password123!" : "CareLoop@2026");
    if (backend) {
      void checkBackend();
    }
  }

  function jumpToDemoSignIn() {
    setAuthMode("quick");
    const el = document.getElementById("signin");
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    firstRoleRef.current?.focus();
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
    if (!email.trim() || password.trim().length < (useBackendApi ? 8 : 6)) {
      setError(
        useBackendApi
          ? "Enter a valid email and password (minimum 8 characters for Spring Boot)."
          : t("loginInvalidCreds"),
      );
      return;
    }

    if (!useBackendApi) {
      setError("");
      onSelectRole(selectedRole);
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const reachable = await checkBackend();
      if (!reachable) {
        setError(
          "Spring Boot API is not running on this host. Switch to Demo Session below to sign in right away, or start /backend locally.",
        );
        return;
      }
      const authedRole =
        backendAction === "register"
          ? await registerWithBackend({
              email,
              password,
              role: selectedRole,
              name: fullName.trim() || "CareLoop Patient",
            })
          : await signInWithBackend(email, password);
      toast.success(`Authenticated with Spring Boot (${authedRole})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setError(
        backendOnline === false
          ? `Spring Boot backend is unreachable (${backendStatus}). Switch to Demo Session or start PostgreSQL + mvn spring-boot:run.`
          : msg,
      );
    } finally {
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
        {/* Persistent Emergency Top Bar with Status Mark */}
        <div className="emergency-top-bar" role="region" aria-label="Emergency notice">
          <StatusMark tone="emergency" />
          <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
          <span>{t("emergencyTopBar")}</span>
        </div>

        {/* Three-Zone Top Bar Contract with Pill Nav, Command Palette & Magnet CTA */}
        <header className="w-full border-b border-border bg-card/90 backdrop-blur-md">
          <div className="max-w-[1360px] mx-auto px-3 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-6">
            <a
              href="#top"
              className="flex items-center gap-2 text-lg sm:text-xl font-bold tracking-tight text-foreground whitespace-nowrap shrink-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              <span className="w-8 h-8 rounded-lg bg-primary text-primary-foreground grid place-items-center shrink-0">
                <Activity size={18} strokeWidth={2.5} aria-hidden="true" />
              </span>
              <span>
                Care<span className="text-primary">Loop</span>
              </span>
            </a>

            <PillNav items={navItems} ariaLabel="Primary" />

            <div className="flex items-center gap-2 shrink-0">
              <CommandPalette actions={commandActions} />
              <Magnet>
                <Button
                  onClick={() => onSelectRole("patient")}
                  className="whitespace-nowrap shrink-0 px-2.5 sm:px-4 py-2 h-9 sm:h-10 text-xs sm:text-sm"
                >
                  {t("loginQuickPatient")}
                  <ArrowUpRight size={15} aria-hidden="true" />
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

                {/* Hero Actions: Magnet "Try the Demo" + Implementation Status */}
                <div className="pt-1 flex flex-wrap items-center gap-4">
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
                  <Link
                    to="/implementation-status"
                    className="text-xs font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
                  >
                    {t("implementation-status")}
                  </Link>
                </div>

                {/* Stat Badges as Metric Cards with Animated Counters */}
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
                className="lg:col-span-5 flex flex-col justify-between bg-card/95 backdrop-blur-sm border border-border rounded-xl p-4 sm:p-6 shadow-sm min-w-0"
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
                    className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === "quick"}
                      onClick={() => {
                        setAuthMode("quick");
                        setError("");
                      }}
                      className={`py-1.5 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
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
                        setError("");
                      }}
                      className={`py-1.5 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                        authMode === "credentials"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t("loginCredentialsTab")}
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
                    <form onSubmit={(e) => void handleCredentialSubmit(e)} className="space-y-4">
                      <div className="rounded-lg border border-border bg-secondary/30 p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                            <Database size={14} className="text-primary" aria-hidden="true" />
                            {useBackendApi
                              ? "Spring Boot API · PostgreSQL (seeded test accounts)"
                              : t("demoCredentialsNotice")}
                          </span>
                          {useBackendApi ? (
                            <button
                              type="button"
                              onClick={() => void checkBackend()}
                              className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                backendOnline ? "text-success" : "text-warning hover:underline"
                              }`}
                            >
                              <RefreshCw size={11} aria-hidden="true" />
                              {backendOnline ? "Backend UP" : "Backend offline · Retry"}
                            </button>
                          ) : (
                            <span className="text-[11px] font-medium text-success">
                              Ready (No server needed)
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-medium text-foreground bg-card border border-border rounded px-2.5 py-1.5">
                          {t("demoPasswordHint")}
                        </p>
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
                            Demo Session (Ready Now)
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
                              <strong>No Spring Boot server detected here.</strong> Cloud preview
                              and shared URLs host the frontend only; Spring Boot + PostgreSQL must
                              be started locally (
                              <code>cd backend &amp;&amp; mvn spring-boot:run</code>) or via{" "}
                              <code>VITE_API_BASE_URL</code>.
                            </p>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                switchConnectionMode(false);
                                onSelectRole(selectedRole);
                              }}
                              className="h-7 text-[11px] bg-card"
                            >
                              Use Demo Session &amp; Sign in as {t(selectedRole)}
                            </Button>
                          </div>
                        )}
                      </div>

                      {useBackendApi && (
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
                          <span className="text-[11px] text-muted-foreground">
                            Seed pw: Password123!
                          </span>
                        </div>
                      )}

                      <div>
                        <span className="block text-xs font-medium text-muted-foreground mb-2">
                          {useBackendApi && backendAction === "login"
                            ? "Fill seeded Spring Boot account"
                            : t("loginSubtitle")}
                        </span>
                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                          {roles.map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => selectPreset(r, useBackendApi)}
                              className={`py-2 px-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap truncate cursor-pointer ${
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

                      {useBackendApi && backendAction === "register" && (
                        <label className="care-field">
                          <span>{t("patientName")}</span>
                          <input
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder={t("patientName")}
                          />
                        </label>
                      )}

                      <label className="care-field">
                        <span>{t("loginEmailLabel")}</span>
                        <input
                          type="text"
                          autoComplete="username"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder={
                            useBackendApi ? "patient@careloop.local" : "name@careloop.demo"
                          }
                        />
                      </label>

                      <label className="care-field">
                        <span>{t("loginPasswordLabel")}</span>
                        <div className="relative">
                          <input
                            type={showPassword ? "text" : "password"}
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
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
                      </label>

                      {error && (
                        <p role="alert" className="text-xs text-destructive font-medium">
                          {error}
                        </p>
                      )}

                      <Button
                        type="submit"
                        disabled={submitting}
                        className="w-full h-11 text-sm font-semibold"
                      >
                        <Lock size={15} aria-hidden="true" />
                        {submitting
                          ? "Connecting..."
                          : useBackendApi
                            ? `${backendAction === "register" ? "Register & sign in" : "Sign in via Spring Boot"}`
                            : `${t("loginSignInButton")} · ${t(selectedRole)}`}
                      </Button>
                    </form>
                  )}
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

        {/* 2. CORE OUTPATIENT CONTINUITY (TILTED CARDS + RECEIPT PRINTER) */}
        <section id="capabilities" className="scroll-mt-32 border-t border-border bg-card/40">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-14 lg:py-20 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold text-primary">{t("loginCapEyebrow")}</p>
              <h2
                className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground"
                style={{ textWrap: "balance" }}
              >
                {t("loginCapHeading")}
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Marquee Tilted Card (7 cols) */}
              <article className="lg:col-span-7 bg-card border border-border rounded-xl overflow-hidden flex flex-col justify-between min-w-0">
                <TiltedCard maxTilt={3.5}>
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-muted">
                    {!docImgFailed ? (
                      <img
                        src={doctorBriefImg}
                        alt={t("loginDocImgAlt")}
                        referrerPolicy="no-referrer"
                        onError={() => setDocImgFailed(true)}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-secondary/50">
                        <Stethoscope size={32} className="text-primary" aria-hidden="true" />
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-center justify-between gap-2 text-white">
                      <span className="text-xs font-medium tracking-tight">
                        {t("loginCapCard1Kicker")}
                      </span>
                    </div>
                  </div>
                </TiltedCard>
                <div className="p-6 sm:p-8 space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-3">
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
                    <h3 className="text-xl font-bold tracking-tight text-foreground">
                      {t("loginCapCard1Title")}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {t("loginCapCard1Body")}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2">
                    <Link
                      to="/implementation-status"
                      className="text-xs font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
                    >
                      {t("viewRealVsSimulated")}
                    </Link>
                  </div>
                </div>
              </article>

              {/* Secondary Tilted Card + Pharmacy Receipt Printer (5 cols) */}
              <article className="lg:col-span-5 bg-card border border-border rounded-xl overflow-hidden flex flex-col justify-between min-w-0">
                <TiltedCard maxTilt={3.5}>
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
                    {!pharmImgFailed ? (
                      <img
                        src={pharmacyCareImg}
                        alt={t("loginPharmImgAlt")}
                        referrerPolicy="no-referrer"
                        onError={() => setPharmImgFailed(true)}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-secondary/50">
                        <Pill size={32} className="text-primary" aria-hidden="true" />
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-center justify-between gap-2 text-white">
                      <span className="text-xs font-medium tracking-tight">
                        {t("loginCapCard2Kicker")}
                      </span>
                    </div>
                  </div>
                </TiltedCard>
                <div className="p-6 sm:p-7 space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-3">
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
                    <h3 className="text-xl font-bold tracking-tight text-foreground">
                      {t("loginCapCard2Title")}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {t("loginCapCard2Body")}
                    </p>
                    <ReceiptPrinter />
                  </div>
                  <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2">
                    <Link
                      to="/implementation-status"
                      className="text-xs font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
                    >
                      {t("viewRealVsSimulated")}
                    </Link>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 3. END-TO-END CARE LOOP (SWIPE TABS + STAR BORDER + SPRING CHECK) */}
        <section id="flow" className="scroll-mt-32 border-t border-border bg-background">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-14 lg:py-20 space-y-6">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-semibold text-primary">{t("loginFlowEyebrow")}</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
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
          </div>
        </section>

        {/* 4. PRIVACY & SAFETY ARCHITECTURE (MAGIC BENTO + SQUISH SWITCH + SPRING CHECK) */}
        <section id="safety-standards" className="scroll-mt-32 border-t border-border bg-card/40">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-14 lg:py-20 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-primary">{t("loginSafetyEyebrow")}</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {consentPreviewRows.map((item) => {
                      const isOn = state.consent[item.key];
                      const labelText = t(item.labelKey);
                      return (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border/80 bg-background/70 px-3 py-2.5"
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

                  <ul className="space-y-2 pt-1">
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
                            className="w-full flex items-center gap-2.5 rounded-lg border border-border/80 bg-background/70 px-3 py-2 text-left text-xs font-medium text-foreground hover:border-primary/40 transition-colors cursor-pointer"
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
          </div>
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
            <span>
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
