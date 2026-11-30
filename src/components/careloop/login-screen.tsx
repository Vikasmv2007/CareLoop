import { useState, type FormEvent } from "react";
import {
  Activity,
  ArrowUpRight,
  Eye,
  EyeOff,
  HeartHandshake,
  Hospital,
  Lock,
  Pill,
  ShieldCheck,
  Stethoscope,
  UserRoundCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import type { Role } from "@/lib/careloop/data";
import type { Language, TextKey } from "@/lib/careloop/translations";
import loginSanctuary from "@/assets/images/careloop_login_sanctuary_1796053703854.jpg";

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

const rolePresets: Record<Role, { persona: string; email: string }> = {
  patient: { persona: "Ananya Sharma", email: "ananya.sharma@careloop.demo" },
  doctor: { persona: "Dr. Meera Krishnan · Allopathy", email: "meera.krishnan@careloop.demo" },
  admin: { persona: "Nisha Rao · Reception & Ops", email: "nisha.rao@careloop.demo" },
  pharmacist: { persona: "Sanjay Desai · Pharmacy", email: "sanjay.desai@careloop.demo" },
  walkin: { persona: "Guest Check-in", email: "walkin.guest@careloop.demo" },
};

export function LoginScreen({ onSelectRole }: { onSelectRole: (role: Role) => void }) {
  const { t, language, setLanguage } = useCare();
  const [authMode, setAuthMode] = useState<"quick" | "credentials">("quick");
  const [selectedRole, setSelectedRole] = useState<Role>("patient");
  const [email, setEmail] = useState(rolePresets.patient.email);
  const [password, setPassword] = useState("CareLoop@2026");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [imgFailed, setImgFailed] = useState(false);

  function selectPreset(role: Role) {
    setSelectedRole(role);
    setEmail(rolePresets[role].email);
    setError("");
  }

  function handleCredentialSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || password.trim().length < 6) {
      setError(t("loginInvalidCreds"));
      return;
    }
    setError("");
    onSelectRole(selectedRole);
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Three-zone Top Bar Contract */}
      <header className="w-full border-b border-border bg-card/90 backdrop-blur-sm">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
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
              href="#continuity"
              className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
            >
              {t("loginNavContinuity")}
            </a>
            <a
              href="#workspaces"
              className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
            >
              {t("loginNavWorkspaces")}
            </a>
            <a
              href="#safety-consent"
              className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
            >
              {t("loginNavSafety")}
            </a>
            <a
              href="#languages"
              className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
            >
              {t("loginNavLanguages")}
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

      {/* Main Split Editorial & Workspace Auth Stage */}
      <main
        id="top"
        className="flex-1 w-full max-w-[1320px] mx-auto px-5 sm:px-8 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch"
      >
        {/* Left Editorial Showcase */}
        <section className="lg:col-span-7 flex flex-col justify-between gap-8 min-w-0">
          <div className="space-y-4">
            <p className="text-xs font-medium text-primary flex flex-wrap items-center gap-2">
              <span>{t("hospital")}</span>
              <span aria-hidden="true">·</span>
              <span>Allopathy & Ayurveda</span>
              <span aria-hidden="true">·</span>
              <span>{t("demo")}</span>
            </p>

            <h1
              className="text-[clamp(2.15rem,3.6vw,3.3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-foreground max-w-[18ch]"
              style={{ textWrap: "balance" }}
            >
              {t("loginHeadline")}
            </h1>

            <p className="text-[15px] leading-relaxed text-muted-foreground max-w-[62ch]">
              {t("loginLead")}
            </p>
          </div>

          {/* Architectural Hospital Sanctuary Visual */}
          <div className="relative rounded-xl overflow-hidden border border-border bg-secondary/40 aspect-[16/9] w-full">
            {!imgFailed ? (
              <img
                src={loginSanctuary}
                alt="Sunlit outpatient hospital care lounge at Sanjeevani Hospital"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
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
              <span className="text-xs text-white/85 tabular-nums">Bengaluru · 24×7 Care</span>
            </div>
          </div>

          {/* Hairline-separated Continuity Highlights (no nested boxes) */}
          <div
            id="continuity"
            className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-border"
          >
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-foreground">{t("loginPillar1Title")}</h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t("loginPillar1Desc")}
              </p>
            </div>
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-foreground">{t("loginPillar2Title")}</h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t("loginPillar2Desc")}
              </p>
            </div>
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-foreground">{t("loginPillar3Title")}</h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t("loginPillar3Desc")}
              </p>
            </div>
          </div>
        </section>

        {/* Right Interactive Auth & Role Portal Card (single elevation level) */}
        <section
          id="workspaces"
          className="lg:col-span-5 flex flex-col justify-between bg-card border border-border rounded-xl p-6 sm:p-8 shadow-sm min-w-0"
        >
          <div className="space-y-6">
            {/* Header + Interactive Language Segmented Selector */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  {t("loginTitle")}
                </h2>
                <p className="text-xs text-muted-foreground mt-1">{t("loginSubtitle")}</p>
              </div>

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
              /* 1-Click Workspace Selector (clean hairline-divided rows, zero nested cards) */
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
                          <strong className="text-sm font-semibold text-foreground">{t(r)}</strong>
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
              /* Interactive Credentials Sign-In Form */
              <form onSubmit={handleCredentialSubmit} className="space-y-4">
                <div>
                  <span className="block text-xs font-medium text-muted-foreground mb-2">
                    {t("loginSubtitle")}
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {roles.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => selectPreset(r)}
                        className={`py-2 px-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap truncate ${
                          selectedRole === r
                            ? "bg-secondary border-primary text-primary"
                            : "bg-background border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {r === "admin" ? "Admin" : r === "walkin" ? "Walk-in" : t(r).split(" ")[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="care-field">
                  <span>{t("loginEmailLabel")}</span>
                  <input
                    type="text"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@careloop.demo"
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

                <Button type="submit" className="w-full h-11 text-sm font-semibold">
                  <Lock size={15} />
                  {t("loginSignInButton")} · {t(selectedRole)}
                </Button>
              </form>
            )}
          </div>

          {/* Bottom Trust & Safety Strip */}
          <div
            id="safety-consent"
            className="mt-6 pt-4 border-t border-border flex items-start gap-2.5 text-xs text-muted-foreground"
          >
            <ShieldCheck size={16} className="text-primary shrink-0 mt-0.5" />
            <p className="leading-relaxed">{t("roleNote")}</p>
          </div>
        </section>
      </main>

      {/* Quiet Single-Row Footer */}
      <footer className="border-t border-border bg-card/50">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            {t("app")} · {t("footer")}
          </span>
          <span>
            {t("privacyNote")} · {t("secure")}
          </span>
        </div>
      </footer>
    </div>
  );
}
