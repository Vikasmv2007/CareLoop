import { useRef, type KeyboardEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, AlertTriangle, ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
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
        <div className="max-w-4xl mx-auto px-5 sm:px-8 h-16 flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg text-foreground">
            <span className="w-8 h-8 rounded-lg bg-primary text-primary-foreground grid place-items-center">
              <Activity size={17} aria-hidden="true" />
            </span>
            <span>
              Care<span className="text-primary">Loop</span>
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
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
            <Button variant="outline" size="sm" asChild>
              <Link to="/">
                <ArrowLeft size={14} aria-hidden="true" />
                {t("backToHome")}
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-5 sm:px-8 py-10 space-y-6">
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
          <p className="text-xs text-foreground">{t("safetyAiRule")}</p>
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
        <div className="max-w-4xl mx-auto px-5 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <strong className="text-foreground">{t("medicalDisclaimer")}</strong>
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
          </div>
        </div>
      </footer>
    </div>
  );
}
