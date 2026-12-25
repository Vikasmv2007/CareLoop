import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ShieldCheck,
  FileText,
  Inbox,
  AlertTriangle,
  RotateCcw,
  Bell,
  CircleCheck,
} from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import { canAccess, formatRelativeDisplayDate } from "@/lib/careloop/data";
import type { TextKey } from "@/lib/careloop/translations";

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string | undefined;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundaryInner extends Component<
  ErrorBoundaryProps & { title: string; body: string; tryAgain: string; backOverview: string },
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error captured by localized CareErrorBoundary fallback UI
  }

  override render() {
    if (this.state.hasError) {
      return (
        <section className="care-panel" role="alert">
          <div className="flex items-start gap-3">
            <span className="icon-tile">
              <AlertTriangle size={20} aria-hidden="true" />
            </span>
            <div className="space-y-3">
              <h2>{this.props.title}</h2>
              <p className="muted-copy">{this.props.body}</p>
              <div className="row-actions">
                <Button
                  variant="outline"
                  onClick={() => {
                    this.setState({ hasError: false });
                  }}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  {this.props.tryAgain}
                </Button>
                <Button asChild>
                  <Link to="/workspace/$view" params={{ view: "overview" }}>
                    {this.props.backOverview}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}

export function CareErrorBoundary({ children, resetKey }: ErrorBoundaryProps) {
  const { t } = useCare();
  return (
    <ErrorBoundaryInner
      resetKey={resetKey}
      title={t("errorBoundaryTitle")}
      body={t("errorBoundaryBody")}
      tryAgain={t("tryAgain")}
      backOverview={t("backToOverview")}
    >
      {children}
    </ErrorBoundaryInner>
  );
}

export function WorkspaceSkeleton() {
  const { t } = useCare();
  return (
    <div className="view-stack" role="status" aria-busy="true" aria-label={t("loadingWorkspace")}>
      <div className="skeleton-pulse h-9 w-56 rounded-md" />
      <div className="care-panel space-y-4">
        <div className="skeleton-pulse h-5 w-40 rounded" />
        <div className="skeleton-pulse h-16 w-full rounded" />
        <div className="skeleton-pulse h-16 w-full rounded" />
      </div>
    </div>
  );
}

export function Go({
  view,
  children,
  className = "",
  icon = true,
}: {
  view: string;
  children: ReactNode;
  className?: string;
  icon?: boolean;
}) {
  return (
    <Button variant="link" className={`care-link ${className}`} asChild>
      <Link to="/workspace/$view" params={{ view }}>
        {children}
        {icon && <ArrowRight />}
      </Link>
    </Button>
  );
}
export function PageHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
export function Section({
  title,
  children,
  action,
  className = "",
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`care-panel ${className}`}>
      <div className="section-heading">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Status({
  children,
  tone = "green",
}: {
  children: ReactNode;
  tone?: "green" | "amber" | "red" | "neutral" | "blue";
}) {
  return <span className={`status status-${tone}`}>{children}</span>;
}
export function Trust({
  source,
  reviewed = false,
  reviewerName,
}: {
  source: string;
  reviewed?: boolean;
  reviewerName?: string;
}) {
  const { t, language, activeDoctorProfile } = useCare();
  const resolvedReviewer = reviewerName || activeDoctorProfile?.name || t("doctorName");
  return (
    <div className="trust-label">
      <ShieldCheck size={14} />
      <span>
        {t("trustPrefix")} {source} | {t("reviewedBy")}{" "}
        {reviewed
          ? `${resolvedReviewer} ${t("reviewOn")} ${formatRelativeDisplayDate(-7, "medium", language)}`
          : `${t("pendingHuman")} ${t("reviewOn")} —`}
      </span>
    </div>
  );
}
export type AttentionItem = {
  count: number;
  label: string;
  tone: "amber" | "blue";
  view: string;
};
export function AttentionStrip({ items }: { items: AttentionItem[] }) {
  const { t } = useCare();
  if (items.length === 0) {
    return (
      <div className="attention-strip attention-clear" role="status">
        <span className="attention-icon">
          <CircleCheck size={18} />
        </span>
        <span>{t("onTrack")}</span>
      </div>
    );
  }
  return (
    <div className="attention-strip" role="status">
      <span className="attention-icon">
        <Bell size={18} />
      </span>
      <div className="attention-items">
        {items.map((item) => (
          <Link
            key={`${item.view}-${item.label}`}
            to="/workspace/$view"
            params={{ view: item.view }}
            className={`attention-chip attention-${item.tone}`}
          >
            <span className="attention-count">{item.count}</span>
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
export function Empty({ text }: { text?: string }) {
  const { t } = useCare();
  return (
    <div className="empty-state">
      <Inbox />
      <p>{text ?? t("empty")}</p>
    </div>
  );
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="care-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Note({ children, warning = false }: { children: ReactNode; warning?: boolean }) {
  return (
    <div className={`care-note ${warning ? "warning-note" : ""}`}>
      <ShieldCheck size={18} />
      <div>{children}</div>
    </div>
  );
}
export function Avatar({
  initials = "MK",
  large = false,
}: {
  initials?: string | undefined;
  large?: boolean;
}) {
  return <div className={`care-avatar ${large ? "large" : ""}`}>{initials}</div>;
}
export function ComingSoon() {
  const { state, t } = useCare();
  const items: {
    key: TextKey;
    desc: TextKey;
    tierTone: "green" | "amber" | "blue" | "neutral";
    tierLabel: TextKey;
    target?: string | undefined;
    location: string;
  }[] = [
    {
      key: "rxExplainerTitle",
      desc: "rxExplainerSub",
      tierTone: "green",
      tierLabel: "soon",
      target: state.role === "patient" ? "prescriptions" : undefined,
      location: `${t("patient")} → ${t("prescriptions")}`,
    },
    {
      key: "research",
      desc: "researchSub",
      tierTone: "green",
      tierLabel: "soon",
      target: state.role && canAccess(state.role, "research") ? "research" : undefined,
      location: `${t("doctor")} / ${t("ayurveda")} / ${t("admin")} / ${t("pharmacist")} → ${t("research")}`,
    },
    {
      key: "voice",
      desc: "voiceSub",
      tierTone: "amber",
      tierLabel: "tierSimulated",
      target: state.role === "patient" ? "followup" : undefined,
      location: `${t("patient")} → ${t("followup")}`,
    },
    {
      key: "attack",
      desc: "attackSub",
      tierTone: "green",
      tierLabel: "soon",
      target: state.role === "admin" ? "permissions" : undefined,
      location: `${t("admin")} → ${t("permissions")}`,
    },
    {
      key: "fhir",
      desc: "fhirSub",
      tierTone: "amber",
      tierLabel: "tierDemoExport",
      target: state.role === "admin" ? "audit" : state.role === "patient" ? "privacy" : undefined,
      location: `${t("patient")} → ${t("privacy")} · ${t("admin")} → ${t("audit")}`,
    },
    {
      key: "installable",
      desc: "installableSub",
      tierTone: "green",
      tierLabel: "soon",
      location: "PWA Manifest + Offline Shell",
    },
    {
      key: "billing",
      desc: "billingSub",
      tierTone: "green",
      tierLabel: "soon",
      target: state.role === "admin" ? "billing" : undefined,
      location: `${t("admin")} → ${t("billing")}`,
    },
    {
      key: "liveMessaging",
      desc: "liveMessagingSub",
      tierTone: "neutral",
      tierLabel: "tierPlanned",
      target: "implementation-status",
      location: "Requires vendor credentials & DLT templates",
    },
    {
      key: "implementation-status",
      desc: "implementationStatusSub",
      tierTone: "green",
      tierLabel: "soon",
      target: "implementation-status",
      location: "All roles → Implementation status",
    },
  ];
  return (
    <>
      <PageHeading title={t("coming-soon")} subtitle={t("upcomingSub")} />
      <Note>
        <strong>Status legend:</strong> <strong>Available in demo</strong> runs live in this
        browser. <strong>Simulated</strong> shows preview scripts or local mock records — no real
        calls, SMS, or WhatsApp messages are sent. <strong>Planned integration</strong> requires
        future backend or vendor credentials.
      </Note>
      <div className="feature-grid mt-4">
        {items.map((item) => (
          <div className="care-panel feature-card" key={item.key}>
            <div className="icon-tile">
              <FileText />
            </div>
            <Status tone={item.tierTone}>{t(item.tierLabel)}</Status>
            <h2>{t(item.key)}</h2>
            <p>{t(item.desc)}</p>
            {item.target ? (
              <Go view={item.target}>{t("viewDetails")}</Go>
            ) : (
              <p className="small-copy mt-2">{item.location}</p>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
