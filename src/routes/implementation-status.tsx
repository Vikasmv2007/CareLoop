import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, AlertTriangle, ArrowLeft, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImplementationStatusView } from "@/components/careloop/implementation-status-view";
import { useCare } from "@/lib/careloop/store";
import { useTheme } from "@/lib/careloop/theme";
import { GooeyNav, SquishSwitch, ThemeToggleButton } from "@/components/careloop/motion-ui";
import type { Language } from "@/lib/careloop/translations";

export const Route = createFileRoute("/implementation-status")({
  head: () => ({
    meta: [
      { title: "Implementation Status | CareLoop" },
      {
        name: "description",
        content:
          "Transparent feature ledger marking every CareLoop capability as Real, Simulated, or Planned.",
      },
      { property: "og:title", content: "Implementation Status | CareLoop" },
      {
        property: "og:description",
        content: "See which CareLoop capabilities are Real, Simulated, or Planned.",
      },
      { name: "robots", content: "index, follow" },
    ],
  }),
  component: PublicImplementationStatusPage,
});

const langOptions: { code: Language; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "kn", label: "ಕನ್ನಡ" },
  { code: "hi", label: "हिन्दी" },
];

function PublicImplementationStatusPage() {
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
          <div className="max-w-5xl mx-auto px-3 sm:px-8 min-h-15 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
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
                layoutGroupId="careloop-impl-lang"
              />
              <ThemeToggleButton />
              <Button variant="ghost" size="sm" asChild className="h-8 text-xs">
                <Link to="/privacy">{t("privacyPolicyLink")}</Link>
              </Button>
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

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-8 py-8 sm:py-10 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-primary">{t("implHeroEyebrow")}</p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            {t("implHeroTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("implHeroSub")}</p>
        </div>

        <ImplementationStatusView embedded />
      </main>

      <footer className="border-t border-border bg-card">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="space-y-1">
            <strong className="block text-foreground">{t("medicalDisclaimer")}</strong>
            <p className="text-muted-foreground">{t("safetyAiRule")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/privacy"
              className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
            >
              {t("privacyPolicyLink")}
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
              <span id="impl-dark-mode-label" className="text-xs font-medium text-foreground">
                Dark mode
              </span>
              <SquishSwitch
                size="sm"
                checked={isDark}
                ariaLabelledBy="impl-dark-mode-label"
                onCheckedChange={() => toggleTheme()}
              />
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
