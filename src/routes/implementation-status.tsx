import { useRef, type KeyboardEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, AlertTriangle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImplementationStatusView } from "@/components/careloop/implementation-status-view";
import { useCare } from "@/lib/careloop/store";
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
  const langRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function handleLangKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % langOptions.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + langOptions.length) % langOptions.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = langOptions.length - 1;
    else return;
    e.preventDefault();
    const next = langOptions[nextIdx];
    if (next) {
      setLanguage(next.code);
      langRefs.current[nextIdx]?.focus();
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <div
        className="sticky top-0 z-40 emergency-top-bar"
        role="region"
        aria-label="Emergency notice"
      >
        <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
        <span>{t("emergencyTopBar")}</span>
      </div>

      <header className="sticky top-8 z-30 border-b border-border bg-card">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 h-16 flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg text-foreground">
            <span className="w-8 h-8 rounded-lg bg-primary text-primary-foreground grid place-items-center">
              <Activity size={17} aria-hidden="true" />
            </span>
            <span>
              Care<span className="text-primary">Loop</span>
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div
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
                  onKeyDown={(e) => handleLangKeyDown(e, idx)}
                  onClick={() => setLanguage(item.code)}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    language === item.code
                      ? "bg-card text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/privacy">{t("privacyPolicyLink")}</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/">
                <ArrowLeft size={14} aria-hidden="true" />
                {t("backToHome")}
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full px-5 sm:px-8 py-10 space-y-6">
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
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <strong className="text-foreground">{t("medicalDisclaimer")}</strong>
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
          </div>
        </div>
      </footer>
    </div>
  );
}
