import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import { useTheme } from "@/lib/careloop/theme";
import { GooeyNav, SquishSwitch, ThemeToggleButton } from "@/components/careloop/motion-ui";
import type { Language } from "@/lib/careloop/translations";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy | CareLoop" },
      {
        name: "description",
        content:
          "How CareLoop and Sanjeevani Hospital handle demo patient consent, DPDP rights, JSON/FHIR data export, and session erasure.",
      },
      { property: "og:title", content: "Privacy Policy | CareLoop" },
      {
        property: "og:description",
        content:
          "Consent controls, 72-hour breach reporting transparency, and DPDP data portability in CareLoop.",
      },
      { name: "robots", content: "index, follow" },
    ],
  }),
  component: PublicPrivacyPage,
});

const langOptions: { code: Language; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "kn", label: "ಕನ್ನಡ" },
  { code: "hi", label: "हिन्दी" },
];

function PublicPrivacyPage() {
  const { t, language, setLanguage } = useCare();
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground transition-colors">
      <div className="sticky top-0 z-40">
        <div className="emergency-top-bar" role="region" aria-label="Emergency notice">
          <AlertTriangle size={12} className="shrink-0 opacity-90" aria-hidden="true" />
          <span className="truncate">{t("emergencyTopBar")}</span>
        </div>

        <header className="border-b border-border bg-background/88 backdrop-blur-md">
          <div className="max-w-4xl mx-auto px-3 sm:px-8 min-h-15 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <Link
              to="/"
              className="flex items-center gap-2 font-semibold text-lg tracking-tight text-foreground shrink-0"
            >
              <span className="w-7 h-7 rounded-lg bg-primary text-primary-foreground grid place-items-center shrink-0">
                <Activity size={16} aria-hidden="true" />
              </span>
              <span>
                Care<span className="text-primary">Loop</span>
              </span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <GooeyNav
                ariaLabel={t("language")}
                options={langOptions}
                value={language}
                onChange={setLanguage}
                layoutGroupId="careloop-privacy-lang"
              />
              <ThemeToggleButton />
              <Button variant="outline" size="sm" asChild className="h-8 text-xs">
                <Link to="/">
                  <ArrowLeft size={13} aria-hidden="true" />
                  {t("backToHome")}
                </Link>
              </Button>
            </div>
          </div>
        </header>
      </div>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-8 py-8 sm:py-10 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-primary">{t("privacyHeroEyebrow")}</p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            {t("privacyHeroTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("privacyHeroSub")}</p>
        </div>

        <section className="bg-card border border-border rounded-xl p-6 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-primary font-semibold text-sm">
            <ShieldCheck size={18} aria-hidden="true" />
            <h2>{t("privacySec1Title")}</h2>
            <span className="inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-primary">
              DPDP · {t("demoSimulationBadge")}
            </span>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">{t("privacySec1Body")}</p>
        </section>

        <section className="bg-card border border-border rounded-xl p-6 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-foreground">{t("privacySec2Title")}</h2>
            <span className="inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-primary">
              ABDM FHIR R4 · {t("demoSimulationBadge")}
            </span>
            <span className="inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-primary">
              ABHA · {t("demoSimulationBadge")}
            </span>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">{t("privacySec2Body")}</p>
          <Link
            to="/implementation-status"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
          >
            {t("viewRealVsSimulated")}
            <ArrowRight size={12} aria-hidden="true" />
          </Link>
        </section>

        <section className="bg-card border border-border rounded-xl p-6 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-foreground">{t("privacySec3Title")}</h2>
            <span className="inline-block rounded border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-primary">
              72h breach tracking · {t("demoSimulationBadge")}
            </span>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">{t("privacySec3Body")}</p>
          <Link
            to="/implementation-status"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
          >
            {t("viewRealVsSimulated")}
            <ArrowRight size={12} aria-hidden="true" />
          </Link>
        </section>

        <section className="bg-card border border-border rounded-xl p-6 space-y-2">
          <h2 className="text-base font-semibold text-foreground">{t("privacySec4Title")}</h2>
          <p className="text-sm text-muted-foreground">{t("privacySec4Body")}</p>
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="space-y-1">
            <strong className="block text-foreground">{t("medicalDisclaimer")}</strong>
            <p className="text-muted-foreground">{t("safetyAiRule")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/implementation-status"
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              {t("implementation-status")}
            </Link>
            <span>
              {t("contactLabel")}: {t("contactDetails")}
            </span>
            <div className="inline-flex items-center gap-2">
              {isDark ? (
                <Moon size={14} className="text-primary shrink-0" aria-hidden="true" />
              ) : (
                <Sun size={14} className="text-primary shrink-0" aria-hidden="true" />
              )}
              <span id="privacy-dark-mode-label" className="text-xs font-medium text-foreground">
                Dark mode
              </span>
              <SquishSwitch
                size="sm"
                checked={isDark}
                ariaLabelledBy="privacy-dark-mode-label"
                onCheckedChange={() => toggleTheme()}
              />
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
