import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImplementationStatusView } from "@/components/careloop/implementation-status-view";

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

function PublicImplementationStatusPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg text-foreground">
            <span className="w-8 h-8 rounded-lg bg-primary text-primary-foreground grid place-items-center">
              <Activity size={17} />
            </span>
            <span>
              Care<span className="text-primary">Loop</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/privacy">Privacy Policy</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/">
                <ArrowLeft size={14} />
                Back to CareLoop
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full px-5 sm:px-8 py-10 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-primary">
            Engineering &amp; Clinical Transparency
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Implementation Status
          </h1>
          <p className="text-sm text-muted-foreground">
            Every CareLoop capability is classified below as Real, Simulated, or Planned.
          </p>
        </div>

        <ImplementationStatusView embedded />
      </main>

      <footer className="border-t border-border bg-card">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <strong className="text-foreground">
            Demo only, not medical advice. In an emergency call 112
          </strong>
          <span>Contact: support@careloop.demo · +91 80 4000 1200</span>
        </div>
      </footer>
    </div>
  );
}
