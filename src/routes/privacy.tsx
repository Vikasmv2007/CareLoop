import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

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

function PublicPrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg text-foreground">
            <span className="w-8 h-8 rounded-lg bg-primary text-primary-foreground grid place-items-center">
              <Activity size={17} />
            </span>
            <span>
              Care<span className="text-primary">Loop</span>
            </span>
          </Link>
          <Button variant="outline" size="sm" asChild>
            <Link to="/">
              <ArrowLeft size={14} />
              Back to CareLoop
            </Link>
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-5 sm:px-8 py-10 space-y-8">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-primary">DPDP &amp; Consent Charter</p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Privacy Policy &amp; Patient Consent Controls
          </h1>
          <p className="text-sm text-muted-foreground">
            Sanjeevani Hospital CareLoop Demo · Fictional patient records only.
          </p>
        </div>

        <section className="bg-card border border-border rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-primary font-semibold text-sm">
            <ShieldCheck size={18} />
            <h2>1. Six Independent Consent Choices</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Patients independently control Care Reminders, AI Call Recording, Cross-Team Clinical
            Sharing, Pharmacy Handoff, Family Helper Alerts, and separate Marketing Messages
            (default OFF). Disabling any optional switch never blocks basic outpatient care or
            appointment booking.
          </p>
        </section>

        <section className="bg-card border border-border rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-foreground">
            2. Demo Storage, Data Portability &amp; Erasure
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            In Offline Demo mode, records live strictly inside your current browser memory session
            with no cloud persistence or third-party tracking. Patients can download a complete JSON
            copy or ABDM FHIR R4 Bundle at any time, or erase demo records while keeping only a
            minimal compliance audit entry.
          </p>
        </section>

        <section className="bg-card border border-border rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-foreground">
            3. File Upload Safety &amp; Breach Reporting
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Uploads accept only PDF or JPG/JPEG files up to 5 MB (filenames only in demo mode).
            Coordinators track simulated incidents against a 72-hour regulatory reporting countdown
            inside the admin Breach Log.
          </p>
        </section>

        <section className="bg-card border border-border rounded-xl p-6 space-y-2">
          <h2 className="text-base font-semibold text-foreground">4. Privacy Officer Contact</h2>
          <p className="text-sm text-muted-foreground">
            Email: support@careloop.demo · Phone: +91 80 4000 1200 · Address: 4th Block, Jayanagar,
            Bengaluru 560011
          </p>
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <strong className="text-foreground">
            Demo only, not medical advice. In an emergency call 112
          </strong>
          <span>Contact: support@careloop.demo · +91 80 4000 1200</span>
        </div>
      </footer>
    </div>
  );
}
