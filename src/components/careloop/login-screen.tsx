import { useState, type FormEvent } from "react";
import {
  Activity,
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
      "Editable health profile with allergies, conditions, routine, and optional ABHA ID",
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
      "Doctors review a rule-based summary where every single line links back to intake answers or active charts, accept or edit the draft, and prescribe strictly within their medical system.",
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
    cta: "Open Coordinator Ops",
    headline: "Keep follow-ups, billing tariffs, and AI guardrails accountable.",
    summary:
      "Coordinators monitor missed-visit risk scores, smart overbooking suggestions, overdue follow-up call scripts, fixed hospital billing checks, and an interactive 25-vector prompt-injection suite.",
    points: [
      "Overbooking suggests 1 extra slot per 6 high-risk appointments with staff sign-off",
      "Isolated Care vs. Marketing reminder simulator respecting separate opt-ins",
      "Live 72-hour breach reporting countdown, DPDP JSON export, and FHIR R4 bundles",
    ],
  },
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

  const currentStage = journeyStages.find((s) => s.id === activeStage) ?? journeyStages[0]!;

  function selectPreset(role: Role, backend = useBackendApi) {
    setSelectedRole(role);
    setEmail(backend ? rolePresets[role].backendEmail : rolePresets[role].email);
    if (backend) setPassword("Password123!");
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
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 w-full border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-foreground whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-primary text-primary-foreground grid place-items-center shrink-0">
              <Activity size={18} strokeWidth={2.5} />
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
              href="#capabilities"
              className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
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
              <ArrowUpRight size={16} />
            </Button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* 1. HERO PROPOSITION + INTERACTIVE WORKSPACE SIGN-IN */}
        <section className="max-w-[1360px] mx-auto px-5 sm:px-8 pt-8 pb-14 lg:pt-12 lg:pb-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Hero Column */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-7 min-w-0">
            <div className="space-y-4">
              <p className="text-xs font-medium text-primary flex flex-wrap items-center gap-2">
                <span>{t("hospital")}</span>
                <span aria-hidden="true">·</span>
                <span>Bengaluru</span>
                <span aria-hidden="true">·</span>
                <span>Allopathy & Ayurveda</span>
                <span aria-hidden="true">·</span>
                <span>{t("demo")}</span>
              </p>

              <h1
                className="text-[clamp(2.25rem,3.9vw,3.55rem)] font-bold leading-[1.08] tracking-[-0.025em] text-foreground max-w-[17ch]"
                style={{ textWrap: "balance" }}
              >
                {t("loginHeadline")}
              </h1>

              <p className="text-[15px] sm:text-base leading-relaxed text-muted-foreground max-w-[62ch]">
                {t("loginLead")}
              </p>

              {/* Unboxed Quantitative Summary Strip (all counts computed live from code modules) */}
              <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground tabular-nums">
                <span>
                  <strong className="text-sm font-semibold text-foreground">
                    {Object.keys(roleViews).length}
                  </strong>{" "}
                  Role Workspaces
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-sm font-semibold text-foreground">
                    {new Set(Object.values(roleViews).flat()).size}
                  </strong>{" "}
                  Workspace Screens
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-sm font-semibold text-foreground">
                    {Object.keys(translations).length}
                  </strong>{" "}
                  Languages (EN / KN / HI)
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-sm font-semibold text-foreground">
                    {attackTestVectors.length + unseenAttackVectors.length}
                  </strong>{" "}
                  Attack Guard Vectors
                </span>
              </div>
            </div>

            {/* 16:9 Architectural Sanctuary Visual */}
            <div className="relative rounded-xl overflow-hidden border border-border bg-secondary/40 aspect-[16/9] w-full">
              {!heroImgFailed ? (
                <img
                  src={loginSanctuary}
                  alt="Sunlit outpatient hospital care lounge at Sanjeevani Hospital"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-secondary via-background to-hero p-8 text-center">
                  <Hospital size={36} className="text-primary" />
                  <p className="text-sm font-medium text-foreground">{t("hospital")}</p>
                </div>
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent pointer-events-none"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-2 text-white">
                <p className="text-xs sm:text-sm font-medium tracking-tight">
                  {t("loginHeroCaption")}
                </p>
                <span className="text-xs text-white/85 tabular-nums">
                  Outpatient 8 AM–8 PM · Emergency 24h
                </span>
              </div>
            </div>
          </div>

          {/* Right Sign-In & Role Portal Card (single elevation level) */}
          <div
            id="signin"
            className="lg:col-span-5 flex flex-col justify-between bg-card border border-border rounded-xl p-6 sm:p-8 shadow-sm min-w-0"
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

                {/* Interactive Language Switcher */}
                <div
                  id="languages"
                  role="group"
                  aria-label={t("language")}
                  className="inline-flex items-center gap-1 p-1 rounded-lg bg-muted"
                >
                  {(
                    [
                      { code: "en", label: "EN" },
                      { code: "kn", label: "ಕನ್ನಡ" },
                      { code: "hi", label: "हिन्दी" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setLanguage(item.code as Language)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        language === item.code
                          ? "bg-card text-foreground shadow-xs"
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
                  {roles.map((r) => {
                    const Icon = roleIcons[r];
                    const preset = rolePresets[r];
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => onSelectRole(r)}
                        className="w-full py-3.5 px-2 flex items-center gap-3.5 text-left transition-colors hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md group"
                      >
                        <span className="w-10 h-10 rounded-lg bg-secondary text-primary grid place-items-center shrink-0">
                          <Icon size={19} />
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
                        <Database size={14} className="text-primary" />
                        {useBackendApi
                          ? "Spring Boot API · PostgreSQL (seeded test accounts)"
                          : t("demoCredentialsNotice")}
                      </span>
                      {useBackendApi ? (
                        <button
                          type="button"
                          onClick={() => void checkBackend()}
                          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                            backendOnline ? "text-emerald-700" : "text-amber-700 hover:underline"
                          }`}
                        >
                          <RefreshCw size={11} />
                          {backendOnline ? "Backend UP" : "Backend offline · Retry"}
                        </button>
                      ) : (
                        <span className="text-[11px] font-medium text-emerald-700">
                          Ready (No server needed)
                        </span>
                      )}
                    </div>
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
                          started locally (<code>cd backend && mvn spring-boot:run</code>) or via{" "}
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
                          Use Demo Session &amp; Sign in as{" "}
                          {selectedRole === "admin"
                            ? "Admin"
                            : selectedRole === "walkin"
                              ? "Walk-in"
                              : t(selectedRole).split(" ")[0]}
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
                              ? "bg-secondary border-primary text-primary"
                              : "bg-background border-border text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {r === "admin"
                            ? "Admin"
                            : r === "walkin"
                              ? "Walk-in"
                              : t(r).split(" ")[0]}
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
                        placeholder="Full name"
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
                    <Lock size={15} />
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
              <ShieldCheck size={16} className="text-primary shrink-0 mt-0.5" />
              <p className="leading-relaxed">{t("roleNote")}</p>
            </div>
          </div>
        </section>

        {/* 2. ASYMMETRIC BENTO CAPABILITIES SHOWCASE */}
        <section id="capabilities" className="border-t border-border bg-card/40">
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold text-primary">Core Outpatient Continuity</p>
              <h2
                className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground"
                style={{ textWrap: "balance" }}
              >
                Designed around every handoff between home, clinic, and pharmacy.
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Marquee Bento Block (7 cols) */}
              <article className="lg:col-span-7 bg-card border border-border rounded-xl overflow-hidden flex flex-col justify-between">
                <div className="aspect-[16/9] w-full overflow-hidden bg-muted">
                  {!docImgFailed ? (
                    <img
                      src={doctorBriefImg}
                      alt="Clinician reviewing structured patient brief on a tablet"
                      referrerPolicy="no-referrer"
                      onError={() => setDocImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-secondary/50">
                      <Stethoscope size={32} className="text-primary" />
                    </div>
                  )}
                </div>
                <div className="p-6 sm:p-8 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      01 · Clinician Brief & Prescribing
                    </span>
                    <Button
                      variant="link"
                      className="px-0 h-auto text-xs font-semibold"
                      onClick={() => onSelectRole("doctor")}
                    >
                      Open Doctor Workspace
                      <ArrowRight size={14} />
                    </Button>
                  </div>
                  <h3 className="text-xl font-bold tracking-tight text-foreground">
                    Source-linked doctor briefs with system-isolated prescriptions.
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Physicians inspect pre-visit intake answers alongside verified medication charts
                    before writing Allopathy or Ayurveda prescriptions—backed by deterministic
                    severity alerts and explicit faithfulness checks.
                  </p>
                </div>
              </article>

              {/* Secondary Bento Block (5 cols) */}
              <article className="lg:col-span-5 bg-card border border-border rounded-xl overflow-hidden flex flex-col justify-between">
                <div className="aspect-[4/3] w-full overflow-hidden bg-muted">
                  {!pharmImgFailed ? (
                    <img
                      src={pharmacyCareImg}
                      alt="Modern sunlit community pharmacy dispensing counter"
                      referrerPolicy="no-referrer"
                      onError={() => setPharmImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-secondary/50">
                      <Pill size={32} className="text-primary" />
                    </div>
                  )}
                </div>
                <div className="p-6 sm:p-8 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      02 · Refills & Pharmacy Handoff
                    </span>
                    <Button
                      variant="link"
                      className="px-0 h-auto text-xs font-semibold"
                      onClick={() => onSelectRole("pharmacist")}
                    >
                      Open Pharmacist Queue
                      <ArrowRight size={14} />
                    </Button>
                  </div>
                  <h3 className="text-xl font-bold tracking-tight text-foreground">
                    Human-reviewed refills with live stock verification.
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Patients request refills only for active, doctor-authorized medicines.
                    Pharmacists verify stock, consult doctors on interactions, and update Ready,
                    Picked up, or Out for delivery states.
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
                <p className="text-xs font-semibold text-primary">End-to-End Care Loop</p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  Follow a patient journey across every role.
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
                    <ArrowUpRight size={16} />
                  </Button>
                </div>
              </div>

              <div className="lg:col-span-5 divide-y divide-border border-t lg:border-t-0 lg:border-l border-border pt-6 lg:pt-0 lg:pl-8">
                {currentStage.points.map((point) => (
                  <div key={point} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                    <CheckCircle2 size={17} className="text-primary shrink-0 mt-0.5" />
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
              <p className="text-xs font-semibold text-primary">Privacy & Safety Architecture</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Consent-first engineering with verifiable clinical guardrails.
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border border-y border-border">
              <div className="py-6 sm:px-6 first:pl-0 last:pr-0 space-y-2.5">
                <ShieldCheck size={20} className="text-primary" />
                <h3 className="text-sm font-semibold text-foreground">
                  {Object.keys(initialState.consent).length}-Switch Consent Center
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Independent controls for reminders, AI recording, care team sharing, pharmacy
                  handoffs, family helper alerts, and marketing messages (default OFF). Basic care
                  stays uninterrupted.
                </p>
              </div>

              <div className="py-6 sm:px-6 first:pl-0 last:pr-0 space-y-2.5">
                <FileCheck2 size={20} className="text-primary" />
                <h3 className="text-sm font-semibold text-foreground">
                  {attackTestVectors.length} + {unseenAttackVectors.length} Attack Guard
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  25 “our own test cases” plus 15 unseen attack phrasings and 15 harmless control
                  queries tested live alongside the human approval queue.
                </p>
              </div>

              <div className="py-6 sm:px-6 first:pl-0 last:pr-0 space-y-2.5">
                <CalendarDays size={20} className="text-primary" />
                <h3 className="text-sm font-semibold text-foreground">DPDP & ABDM FHIR R4</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  One-click JSON data portability, session data erasure with minimal audit trail,
                  72-hour breach tracking, and ABDM-compatible FHIR R4 Bundle export.
                </p>
              </div>

              <div className="py-6 sm:px-6 first:pl-0 last:pr-0 space-y-2.5">
                <Hospital size={20} className="text-primary" />
                <h3 className="text-sm font-semibold text-foreground">
                  Multilingual & Installable
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Core interface in English, Kannada and Hindi, Hinglish voice & emergency detection
                  (112), and installable PWA offline shell support.
                </p>
              </div>
            </div>

            {/* Final Conversion Band */}
            <div className="flex flex-wrap items-center justify-between gap-6 pt-2">
              <div className="space-y-1">
                <h3 className="text-lg font-bold tracking-tight text-foreground">
                  Ready to explore the live workspace?
                </h3>
                <p className="text-xs text-muted-foreground">
                  Actions you take in one role stay visible when you switch to another role.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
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
                  <BarChart3 size={16} />
                  Open Model & RAG Evaluation
                </Button>
                <Button onClick={() => onSelectRole("patient")}>
                  {t("loginQuickPatient")}
                  <ArrowUpRight size={16} />
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer with Medical Disclaimer, Privacy Page & Contact */}
      <footer className="border-t border-border bg-card">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row flex-wrap items-start sm:items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <Activity size={15} className="text-primary" />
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
