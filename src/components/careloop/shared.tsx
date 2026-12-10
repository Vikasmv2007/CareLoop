import { Link } from "@tanstack/react-router";
import { ArrowRight, ShieldCheck, FileText, Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import { formatRelativeDisplayDate } from "@/lib/careloop/data";
import type { TextKey } from "@/lib/careloop/translations";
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
  return (
    <span className={`status status-${tone}`}>
      <span />
      {children}
    </span>
  );
}
export function Trust({ source, reviewed = false }: { source: string; reviewed?: boolean }) {
  const { t, language } = useCare();
  return (
    <div className="trust-label">
      <ShieldCheck size={14} />
      <span>
        {t("trustPrefix")} {source} | {t("reviewedBy")}{" "}
        {reviewed
          ? `${t("doctorName")} ${t("reviewOn")} ${formatRelativeDisplayDate(-7, "medium", language)}`
          : `${t("pendingHuman")} ${t("reviewOn")} —`}
      </span>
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
  const items: { key: TextKey; desc: TextKey; target?: string | undefined; location: string }[] = [
    {
      key: "voice",
      desc: "voiceSub",
      target: state.role === "patient" ? "followup" : undefined,
      location: `${t("patient")} → ${t("followup")}`,
    },
    {
      key: "attack",
      desc: "attackSub",
      target: state.role === "admin" ? "permissions" : undefined,
      location: `${t("admin")} → ${t("permissions")}`,
    },
    {
      key: "fhir",
      desc: "fhirSub",
      target: state.role === "admin" ? "audit" : state.role === "patient" ? "privacy" : undefined,
      location: `${t("patient")} → ${t("privacy")} · ${t("admin")} → ${t("audit")}`,
    },
    {
      key: "installable",
      desc: "installableSub",
      location: "PWA Manifest + Offline Shell",
    },
    {
      key: "billing",
      desc: "billingSub",
      target: state.role === "admin" ? "billing" : undefined,
      location: `${t("admin")} → ${t("billing")}`,
    },
    {
      key: "implementation-status",
      desc: "implementationStatusSub",
      target: "implementation-status",
      location: "All roles → Implementation status",
    },
  ];
  return (
    <>
      <PageHeading title={t("coming-soon")} subtitle={t("upcomingSub")} />
      <div className="feature-grid">
        {items.map((item) => (
          <div className="care-panel feature-card" key={item.key}>
            <div className="icon-tile">
              <FileText />
            </div>
            <Status tone="green">{t("soon")}</Status>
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
