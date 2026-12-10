import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  FileCheck2,
  HeartHandshake,
  Hospital,
  Lock,
  Pill,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  UserRoundCheck,
} from "lucide-react";
import { Link, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import {
  initialState,
  roleViews,
  attackTestVectors,
  unseenAttackVectors,
  type Role,
} from "@/lib/careloop/data";
import { translations, type Language, type TextKey } from "@/lib/careloop/translations";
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
      "AI assists with summaries and reminders only. Doctors write and approve every prescription after inspecting intake answers and active charts.",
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
      "Coordinators monitor missed-visit risk scores, smart overbooking suggestions, overdue follow-up call scripts, fixed hospital billing checks, and 40 automated safety tests.",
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
    t,
    language,
    setLanguage,
    backendOnline,
    backendStatus,
    checkBackend,
    signInWithBackend,
    registerWithBackend,
  } = useCare();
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
  const firstRoleRef = useRef<HTMLButtonElement | null>(null);
  const langRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const currentStage = journeyStages.find((s) => s.id === activeStage) ?? journeyStages[0]!;
  const howItWorksSteps = [
    {
      id: "book",
      icon: CalendarDays,
      title: t("step1Title"),
      desc: t("step1Desc"),
    },
    {
      id: "consult",
      icon: Stethoscope,
      title: t("step2Title"),
      desc: t("step2Desc"),
    },
    {
      id: "refill",
      icon: Pill,
      title: t("step3Title"),
      desc: t("step3Desc"),
    },
  ];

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

  function handleLanguageKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % langOptions.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + langOptions.length) % langOptions.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = langOptions.length - 1;
    else return;
    e.preventDefault();
    const target = langOptions[nextIdx];
    if (target) {
      setLanguage(target.code);
      langRefs.current[nextIdx]?.focus();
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
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <div className="sticky top-0 z-40">
        {/* Persistent Emergency Top Bar */}
        <div className="emergency-top-bar" role="region" aria-label="Emergency notice">
          <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
          <span>{t("emergencyTopBar")}</span>
        </div>

        {/* Three-Zone Top Bar Contract (exactly ONE primary CTA button) */}
        <header className="w-full border-b border-border bg-card/95 backdrop-blur-sm">
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
            <a
              href="#top"
              className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-foreground whitespace-nowrap shrink-0"
            >
              <span className="w-8 h-8 rounded-lg bg-primary text-primary-foreground grid place-items-center shrink-0">
                <Activity size={18} strokeWidth={2.5} aria-hidden="true" />
              </span>
              <span>
                Care<span className="text-primary">Loop</span>
              </span>
            </a>

            <nav
              aria-label="Primary"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-muted-foreground"
            >
              <a
                href="#how-it-works"
                className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
              >
                {t("loginNavCapabilities")}
              </a>
              <a
                href="#flow"
                className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
              >
                {t("loginNavContinuity")}
              </a>
              <a
                href="#safety-standards"
                className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
              >
                {t("loginNavSafety")}
              </a>
              <a
                href="#signin"
                className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
              >
                {t("loginNavWorkspaces")}
              </a>
            </nav>

            <div className="shrink-0">
              <Button
                onClick={() => onSelectRole("patient")}
                className="whitespace-nowrap shrink-0 px-4 py-2 h-10"
              >
                {t("loginQuickPatient")}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Button>
            </div>
          </div>
        </header>
      </div>

      <main id="top" className="flex-1">
        {/* 1. HERO + 3-STEP HOW IT WORKS + STICKY ROLE SIGN-IN CARD */}
        <section className="max-w-[1360px] mx-auto px-5 sm:px-8 pt-8 pb-14 lg:pt-12 lg:pb-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Hero + How-It-Works Column */}
          <div className="lg:col-span-7 flex flex-col gap-8 min-w-0">
            <div className="space-y-4">
              <p className="text-xs font-medium text-primary flex flex-wrap items-center gap-2">
                <span>{t("hospital")}</span>
                <span aria-hidden="true">·</span>
                <span>Bengaluru</span>
                <span aria-hidden="true">·</span>
                <span>Allopathy &amp; Ayurveda</span>
                <span aria-hidden="true">·</span>
                <span>{t("demo")}</span>
              </p>

              <h1
                className="text-[clamp(2.25rem,3.9vw,3.55rem)] font-bold leading-[1.08] tracking-[-0.025em] text-foreground max-w-[18ch]"
                style={{ textWrap: "balance" }}
              >
                {t("loginHeadline")}
              </h1>

              <p className="text-[15px] sm:text-base leading-relaxed text-muted-foreground max-w-[62ch]">
                {t("loginLead")}
              </p>

              <p className="text-xs font-medium text-foreground">{t("safetyAiRule")}</p>

              {/* Hero Action: "Try the Demo" */}
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <Button onClick={jumpToDemoSignIn} size="lg" className="h-11 px-6">
                  {t("tryDemoBtn")}
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
                <Link
                  to="/implementation-status"
                  className="text-xs font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
                >
                  {t("implementation-status")}
                </Link>
              </div>

              {/* Outcome Stats Strip (replacing "35 Workspace Screens") */}
              <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground tabular-nums">
                <span className="font-medium text-foreground">{t("outcomeBookSpeed")}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-foreground">{t("outcomeIntake")}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-foreground">{t("outcomeLanguages")}</span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-sm font-semibold text-foreground">
                    {attackTestVectors.length + unseenAttackVectors.length}
                  </strong>{" "}
                  automated safety tests
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-sm font-semibold text-foreground">
                    {Object.keys(roleViews).length}
                  </strong>{" "}
                  role workspaces
                </span>
              </div>
            </div>

            {/* 16:9 Architectural Sanctuary Visual */}
            <div className="relative rounded-xl overflow-hidden border border-border bg-secondary/40 aspect-[16/9] w-full">
              {!heroImgFailed ? (
                <img
                  src={loginSanctuary}
                  alt={t("loginHeroAlt")}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-secondary via-background to-hero p-8 text-center">
                  <Hospital size={36} className="text-primary" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">{t("hospital")}</p>
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent pointer-events-none"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-2 text-white">
                <p className="text-xs sm:text-sm font-medium tracking-tight">
                  {t("loginHeroCaption")}
                </p>
                <span className="text-xs text-white/90 tabular-nums">
                  Outpatient 8 AM–8 PM · Emergency 24h
                </span>
              </div>
            </div>

            {/* Short 3-Step Visual (Book -> Consult -> Refill) above long sections */}
            <section
              id="how-it-works"
              aria-labelledby="how-it-works-title"
              className="rounded-xl border border-border bg-card p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="how-it-works-title" className="text-base font-bold text-foreground">
                  {t("howItWorksTitle")}
                </h2>
                <p className="text-xs text-muted-foreground">{t("howItWorksSub")}</p>
              </div>
              <ol className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {howItWorksSteps.map((step, index) => {
                  const StepIcon = step.icon;
                  return (
                    <li
                      key={step.id}
                      className="relative flex flex-col gap-2 rounded-lg border border-border bg-background p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="w-8 h-8 rounded-md bg-secondary text-primary grid place-items-center shrink-0">
                          <StepIcon size={17} aria-hidden="true" />
                        </span>
                        {index < howItWorksSteps.length - 1 && (
                          <ArrowRight
                            size={15}
                            className="hidden sm:block text-primary"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-foreground">{step.title}</h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">{step.desc}</p>
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>

          {/* Right Sticky Sign-In & One-Click Role Cards */}
          <aside
            id="signin"
            aria-label={t("loginTitle")}
            className="lg:col-span-5 lg:sticky lg:top-28 lg:self-start flex flex-col justify-between bg-card border border-border rounded-xl p-6 sm:p-8 shadow-sm min-w-0"
          >
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-foreground">
                    {t("loginTitle")}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">{t("loginSubtitle")}</p>
                  {pendingView && (
                    <p className="text-xs font-medium text-primary mt-1.5">
                      {t("sessionReloadNotice")} (/workspace/{pendingView})
                    </p>
                  )}
                </div>

                {/* Keyboard-Navigable Language Switcher */}
                <div
                  id="languages"
                  role="group"
                  aria-label={t("language")}
                  className="inline-flex items-center gap-1 p-1 rounded-lg bg-muted"
                >
                  {langOptions.map((item, idx) => (
                    <button
                      key={item.code}
                      ref={(el) => {
                        langRefs.current[idx] = el;
                      }}
                      type="button"
                      aria-pressed={language === item.code}
                      onKeyDown={(e) => handleLanguageKeyDown(e, idx)}
                      onClick={() => setLanguage(item.code)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        language === item.code
                          ? "bg-card text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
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
                  className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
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
                  className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                    authMode === "credentials"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t("loginCredentialsTab")}
                </button>
              </div>

              {authMode === "quick" ? (
                <div className="divide-y divide-border border-y border-border">
                  {roles.map((r, idx) => {
                    const Icon = roleIcons[r];
                    const preset = rolePresets[r];
                    return (
                      <button
                        key={r}
                        ref={idx === 0 ? firstRoleRef : undefined}
                        type="button"
                        onClick={() => onSelectRole(r)}
                        className="w-full py-3.5 px-2 flex items-center gap-3.5 text-left transition-colors hover:bg-secondary/50 rounded-md group"
                      >
                        <span className="w-10 h-10 rounded-lg bg-secondary text-primary grid place-items-center shrink-0">
                          <Icon size={19} aria-hidden="true" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center gap-2">
                            <strong className="text-sm font-semibold text-foreground">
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
                          size={17}
                          aria-hidden="true"
                          className="text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0"
                        />
                      </button>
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
                        className={`py-1.5 px-2 text-[11px] font-medium rounded transition-colors ${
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
                        className={`py-1.5 px-2 text-[11px] font-medium rounded transition-colors ${
                          useBackendApi
                            ? "bg-card text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Live Spring Boot API
                      </button>
                    </div>
                    {useBackendApi && backendOnline === false && (
                      <div className="rounded-md border border-amber-300/70 bg-amber-50/80 p-2.5 text-[11px] text-amber-950 space-y-2">
                        <p className="leading-relaxed">
                          <strong>No Spring Boot server detected here.</strong> Cloud preview and
                          shared URLs host the frontend only; Spring Boot + PostgreSQL must be
                          started locally (<code>cd backend &amp;&amp; mvn spring-boot:run</code>)
                          or via <code>VITE_API_BASE_URL</code>.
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
                          className={`px-2.5 py-1 rounded text-xs font-medium ${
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
                          className={`px-2.5 py-1 rounded text-xs font-medium ${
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
                          className={`py-2 px-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap truncate ${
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
                      placeholder={useBackendApi ? "patient@careloop.local" : "name@careloop.demo"}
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
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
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

            <div className="mt-6 pt-4 border-t border-border flex items-start gap-2.5 text-xs text-muted-foreground">
              <ShieldCheck size={16} className="text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">{t("roleNote")}</p>
            </div>
          </aside>
        </section>

        {/* 2. ASYMMETRIC BENTO CAPABILITIES SHOWCASE */}
        <section id="capabilities" className="border-t border-border bg-card/40">
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-10">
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
              {/* Marquee Bento Block (7 cols) */}
              <article className="lg:col-span-7 bg-card border border-border rounded-xl overflow-hidden flex flex-col justify-between">
                <div className="aspect-[16/9] w-full overflow-hidden bg-muted">
                  {!docImgFailed ? (
                    <img
                      src={doctorBriefImg}
                      alt={t("loginDocImgAlt")}
                      referrerPolicy="no-referrer"
                      onError={() => setDocImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-secondary/50">
                      <Stethoscope size={32} className="text-primary" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="p-6 sm:p-8 space-y-4">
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
              </article>

              {/* Secondary Bento Block (5 cols) */}
              <article className="lg:col-span-5 bg-card border border-border rounded-xl overflow-hidden flex flex-col justify-between">
                <div className="aspect-[4/3] w-full overflow-hidden bg-muted">
                  {!pharmImgFailed ? (
                    <img
                      src={pharmacyCareImg}
                      alt={t("loginPharmImgAlt")}
                      referrerPolicy="no-referrer"
                      onError={() => setPharmImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-secondary/50">
                      <Pill size={32} className="text-primary" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="p-6 sm:p-8 space-y-4">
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
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 3. INTERACTIVE CARE-CONTINUITY STAGE EXPLORER */}
        <section id="flow" className="border-t border-border bg-background">
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <p className="text-xs font-semibold text-primary">{t("loginFlowEyebrow")}</p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  {t("loginFlowHeading")}
                </h2>
              </div>

              {/* Interactive Stage Selector Tabs */}
              <div
                role="tablist"
                aria-label="Care continuity stages"
                className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-muted"
              >
                {journeyStages.map((stage) => (
                  <button
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={activeStage === stage.id}
                    onClick={() => setActiveStage(stage.id)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      activeStage === stage.id
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {stage.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                  {currentStage.headline}
                </h3>
                <p className="text-sm sm:text-[15px] leading-relaxed text-muted-foreground max-w-[62ch]">
                  {currentStage.summary}
                </p>
                <div className="pt-2">
                  <Button
                    onClick={() => onSelectRole(currentStage.role)}
                    className="whitespace-nowrap shrink-0"
                  >
                    {currentStage.cta}
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </Button>
                </div>
              </div>

              <div className="lg:col-span-5 divide-y divide-border border-t lg:border-t-0 lg:border-l border-border pt-6 lg:pt-0 lg:pl-8">
                {currentStage.points.map((point) => (
                  <div key={point} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                    <CheckCircle2
                      size={17}
                      className="text-primary shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <p className="text-xs sm:text-sm leading-relaxed text-foreground">{point}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 4. TRUST, PRIVACY & COMPLIANCE ARCHITECTURE */}
        <section id="safety-standards" className="border-t border-border bg-card/40">
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-primary">{t("loginSafetyEyebrow")}</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                {t("loginSafetyHeading")}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border border-y border-border">
              <div className="py-6 sm:px-6 first:pl-0 last:pr-0 space-y-2.5">
                <ShieldCheck size={20} className="text-primary" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-foreground">
                  {Object.keys(initialState.consent).length} · {t("loginConsentCardTitle")}
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t("loginConsentCardBody")}
                </p>
              </div>

              <div className="py-6 sm:px-6 first:pl-0 last:pr-0 space-y-2.5">
                <FileCheck2 size={20} className="text-primary" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-foreground">
                  {t("loginAttackCardTitle")}
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t("loginAttackCardBody")}
                </p>
              </div>

              <div className="py-6 sm:px-6 first:pl-0 last:pr-0 space-y-2.5">
                <CalendarDays size={20} className="text-primary" aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    {t("loginComplianceCardTitle")}
                  </h3>
                  <span className="inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-primary">
                    {t("demoSimulationBadge")}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t("loginComplianceCardBody")}
                </p>
                <div className="space-y-1.5 pt-1 text-[11px]">
                  {["DPDP", "ABDM FHIR R4", "ABHA", "72-hour breach tracking"].map((claim) => (
                    <div key={claim} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{claim}</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-primary">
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

              <div className="py-6 sm:px-6 first:pl-0 last:pr-0 space-y-2.5">
                <Hospital size={20} className="text-primary" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-foreground">{t("loginLangCardTitle")}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t("loginLangCardBody")}
                </p>
              </div>
            </div>

            {/* Secondary Evaluation Link Band (no duplicate primary CTA) */}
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

      {/* Clean Footer: Medical Disclaimer, Privacy Policy, Implementation Status & Fictional Demo Contact */}
      <footer className="border-t border-border bg-card">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row flex-wrap items-start sm:items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <Activity size={15} className="text-primary" aria-hidden="true" />
              <span>
                {t("app")} · {t("hospital")}
              </span>
            </div>
            <p className="font-medium text-foreground">{t("medicalDisclaimer")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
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
          </div>
        </div>
      </footer>
    </div>
  );
}
