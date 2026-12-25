import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  RotateCcw,
  CalendarDays,
  Pill,
  HeartHandshake,
  FileHeart,
  ArrowRight,
  MapPin,
  Clock,
  ScanLine,
  Check,
  CircleCheck,
  Footprints,
  MessageCircle,
  ShieldCheck,
  Activity,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCare, deriveDisplayNameFromIdentifier } from "@/lib/careloop/store";
import { formatRelativeDisplayDate } from "@/lib/careloop/data";
import { Go, Section, Status, Avatar, Empty, AttentionStrip, type AttentionItem } from "./shared";
import { StaffDashboard } from "./staff-dashboard";
import { ScrollReveal } from "./motion-ui";

export function Dashboard() {
  const { state } = useCare();
  return state.role === "patient" ? <PatientDashboard /> : <StaffDashboard />;
}

function PatientDashboard() {
  const { state, dispatch, t, language, isRoleLocked, authUserName, authUserEmail, allDoctors } =
    useCare();
  const appointment = state.appointments.find(
    (a) => a.patient === state.patient.name && a.status === "confirmed",
  );
  const doctor = allDoctors.find((d) => d.id === appointment?.doctorId);
  const morning = state.medicines.filter((m) => m.active && m.system === "Allopathy");
  const taken = morning.filter((m) => m.status === "taken").length;
  const pendingDoses = morning.filter((m) => m.status === "pending").length;
  const missedDoses = state.medicines.filter((m) => m.status === "missed").length;
  const attentionItems: AttentionItem[] = [];
  if (pendingDoses > 0) {
    attentionItems.push({
      count: pendingDoses,
      label: t("todayMedicines"),
      tone: "amber",
      view: "medicines",
    });
  }
  if (missedDoses > 0) {
    attentionItems.push({
      count: missedDoses,
      label: t("missed"),
      tone: "amber",
      view: "medicines",
    });
  }

  return (
    <div className="patient-dashboard space-y-6">
      {/* Zone 1: Calm heading, inline attention summary, and hairline 4-KPI strip */}
      <div>
        <div className="dashboard-heading">
          <div>
            <span className="date-line tabular-nums">
              <CalendarDays size={13} aria-hidden="true" />
              {formatRelativeDisplayDate(0, "full", language)}
              <span aria-hidden="true">·</span>
              <span>{t("hospital")}</span>
            </span>
            <h1 className="mt-1">
              {!isRoleLocked && state.patient.name === "Ananya Sharma"
                ? t("welcome")
                : state.patient.name === "Ananya Sharma"
                  ? authUserName ||
                    (authUserEmail ? deriveDisplayNameFromIdentifier(authUserEmail) : "Patient")
                  : state.patient.name}
            </h1>
            <p>{t("welcomeSub")}</p>
          </div>
          <Button asChild className="book-button">
            <GoButton view="appointments">
              <CalendarDays size={15} aria-hidden="true" />
              {t("book")}
            </GoButton>
          </Button>
        </div>

        <AttentionStrip items={attentionItems} />

        <div className="stats-grid">
          <Stat
            icon={CalendarDays}
            title={t("nextAppointment")}
            value={appointment ? formatDate(appointment.date) : "—"}
            caption={
              appointment ? `${appointment.slot} · ${doctor?.department}` : t("noAppointments")
            }
            tone="teal"
          />
          <Stat
            icon={Pill}
            title={t("morningMeds")}
            value={`${taken} / ${morning.length}`}
            caption={t("medicineNote")}
            tone="peach"
          />
          <Stat
            icon={HeartHandshake}
            title={t("followupStatus")}
            value={t("onTrack")}
            caption={t("followupNote")}
            tone="lavender"
          />
          <Stat
            icon={FileHeart}
            title={t("healthProfile")}
            value={t("updated")}
            caption={t("profileNote")}
            tone="sky"
          />
        </div>
      </div>

      {/* Zone 2: Core 2-column clinical work area */}
      <div className="dashboard-columns">
        <Section
          title={t("upcoming")}
          action={<Go view="appointments">{t("viewAll")}</Go>}
          className="appointment-panel"
        >
          {appointment ? (
            <>
              <div className="doctor-row">
                <Avatar large initials={doctor?.initials ?? "MK"} />
                <div>
                  <h3>{doctor?.name}</h3>
                  <p>
                    {doctor?.department}
                    <span aria-hidden="true"> · </span>
                    {doctor?.system}
                  </p>
                </div>
                <Status>{t("confirmed")}</Status>
              </div>
              <div className="appointment-info">
                <div>
                  <CalendarDays aria-hidden="true" />
                  <span>
                    <small>{t("date")}</small>
                    <strong className="tabular-nums">{formatDate(appointment.date)}</strong>
                  </span>
                </div>
                <div>
                  <Clock aria-hidden="true" />
                  <span>
                    <small>{t("time")}</small>
                    <strong className="tabular-nums">{appointment.slot}</strong>
                  </span>
                </div>
                <div>
                  <MapPin aria-hidden="true" />
                  <span>
                    <small>{t("hospital")}</small>
                    <strong>{t("room")}</strong>
                  </span>
                </div>
              </div>
              <div className="appointment-prep">
                <FileHeart size={16} aria-hidden="true" />
                <span>{t("appointmentPrepare")}</span>
              </div>
              <div className="checkin-row">
                <div>
                  <span className="qr-icon">
                    <ScanLine size={24} aria-hidden="true" />
                  </span>
                  <p>{t("checkinHint")}</p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <GoButton view="intake">
                    <ScanLine size={14} aria-hidden="true" />
                    {t("checkin")}
                  </GoButton>
                </Button>
              </div>
            </>
          ) : (
            <Empty text={t("noAppointments")} />
          )}
        </Section>

        <Section
          title={t("todayMedicines")}
          action={<Go view="medicines">{t("seeSchedule")}</Go>}
          className="medicine-panel"
        >
          <div className="medicine-time">
            <span>{t("morning")}</span>
            <span>{t("afterBreakfast")}</span>
          </div>
          {morning.slice(0, 3).map((m) => (
            <div className="dose-row" key={m.id}>
              <span className={`medicine-icon ${m.status === "taken" ? "medicine-done" : ""}`}>
                <Pill size={16} aria-hidden="true" />
              </span>
              <div>
                <strong>
                  {m.name} <span>{m.dose}</span>
                </strong>
                <small>
                  {m.frequency} · {t("tablet")}
                </small>
              </div>
              <div className="row-actions">
                <Button
                  variant={m.status === "taken" ? "ghost" : "outline"}
                  size="sm"
                  className={m.status === "taken" ? "taken-button" : ""}
                  onClick={() => dispatch({ type: "dose", id: m.id, status: "taken" })}
                >
                  {m.status === "taken" ? (
                    <>
                      <Check size={14} aria-hidden="true" />
                      {t("taken")}
                    </>
                  ) : (
                    t("markTaken")
                  )}
                </Button>
                {(m.status !== "pending" || m.misses > 0) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${t("undo")} ${m.name}`}
                    onClick={() => dispatch({ type: "dose", id: m.id, status: "pending" })}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    {t("undo")}
                  </Button>
                )}
              </div>
            </div>
          ))}
          <div className="medicine-progress">
            <AdherenceRing taken={taken} total={morning.length} />
            <p>{t("medicineNote")}</p>
          </div>
          <Go view="medicines" className="all-medicines">
            {t("allMedicines")}
          </Go>
        </Section>
      </div>

      {/* Zone 3: Care Timeline + Quiet Quick Tools Grid */}
      <ScrollReveal className="space-y-5">
        <Section
          title={t("journey")}
          action={<span className="journey-subtitle">{t("journeySub")}</span>}
          className="journey-panel"
        >
          <div className="care-timeline">
            {[
              {
                icon: CalendarDays,
                title: "visit",
                sub: "completed",
                date: formatRelativeDisplayDate(-7, "short", language),
              },
              {
                icon: FileHeart,
                title: "prescription",
                sub: "completed",
                date: formatRelativeDisplayDate(-7, "short", language),
              },
              { icon: Pill, title: "dailyCare", sub: "active", date: t("todayMedicines") },
              {
                icon: HeartHandshake,
                title: "followupVisit",
                sub: "scheduled",
                date: formatRelativeDisplayDate(7, "short", language),
              },
            ].map((step, i) => (
              <div
                className={`timeline-step ${i === 2 ? "current-step" : ""} ${i < 2 ? "complete-step" : ""}`}
                key={step.title}
              >
                <span className="timeline-marker">
                  {i < 2 ? <CircleCheck aria-hidden="true" /> : <step.icon aria-hidden="true" />}
                </span>
                <div className="timeline-body">
                  <strong>{t(step.title as "visit")}</strong>
                  <span className="tabular-nums">{step.date}</span>
                  <small>{t(step.sub as "active")}</small>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <Link
            to="/workspace/$view"
            params={{ view: "prescriptions" }}
            className="group rounded-xl border border-border bg-card p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-card-hover)] flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-primary">
                <Volume2 size={16} aria-hidden="true" />
                <span className="text-[11px] font-medium text-muted-foreground">
                  {t("rxExplainerBadge")}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-foreground">{t("rxExplainerTitle")}</h3>
              <p className="text-xs leading-relaxed text-muted-foreground line-clamp-2">
                {t("rxExplainerSub")}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary group-hover:translate-x-0.5 transition-transform">
              {t("viewDetails")}
              <ArrowRight size={13} aria-hidden="true" />
            </span>
          </Link>

          <Link
            to="/workspace/$view"
            params={{ view: "support" }}
            className="group rounded-xl border border-border bg-card p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-card-hover)] flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-primary">
                <HeartHandshake size={16} aria-hidden="true" />
                <span className="text-[11px] font-medium text-muted-foreground">
                  {t("support")}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-foreground">{t("getSupport")}</h3>
              <p className="text-xs leading-relaxed text-muted-foreground line-clamp-2">
                Search help topics or send a support ticket to our care desk anytime.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary group-hover:translate-x-0.5 transition-transform">
              {t("viewDetails")}
              <ArrowRight size={13} aria-hidden="true" />
            </span>
          </Link>

          <Link
            to="/workspace/$view"
            params={{ view: "assistant" }}
            className="group rounded-xl border border-border bg-card p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-card-hover)] flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-primary">
                <Activity size={16} aria-hidden="true" />
                <span className="text-[11px] font-medium text-muted-foreground">
                  {t("careAssistant")}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-foreground">{t("assistantReady")}</h3>
              <p className="text-xs leading-relaxed text-muted-foreground line-clamp-2">
                {t("questionsExample")}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary group-hover:translate-x-0.5 transition-transform">
              <MessageCircle size={13} aria-hidden="true" />
              {t("askAssistant")}
            </span>
          </Link>

          <div className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-primary text-[11px] font-medium">
                <Footprints size={15} aria-hidden="true" />
                {t("healthTip")}
              </div>
              <h3 className="text-sm font-semibold text-foreground">{t("tipTitle")}</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">{t("tipBody")}</p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck size={12} aria-hidden="true" />
              <span>{t("approvedTemplate")}</span>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </div>
  );
}

function GoButton({
  view,
  children,
  className,
}: {
  view: string;
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <Link className={className ?? ""} to="/workspace/$view" params={{ view }}>
      {children}
    </Link>
  );
}

function AdherenceRing({ taken, total }: { taken: number; total: number }) {
  const { t } = useCare();
  const safeTotal = Math.max(total, 1);
  const percent = Math.round((taken / safeTotal) * 100);
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="adherence-layout">
      <svg
        className="adherence-ring"
        viewBox="0 0 84 84"
        role="img"
        aria-label={`${taken} of ${total} ${t("tablet")}`}
      >
        <circle className="adherence-track" cx="42" cy="42" r={radius} />
        <circle
          className="adherence-value"
          cx="42"
          cy="42"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(taken, safeTotal) / safeTotal)}
        />
        <text className="adherence-label tabular-nums" x="42" y="46" textAnchor="middle">
          {percent}%
        </text>
      </svg>
      <div className="adherence-copy">
        <strong>
          {taken}/{total}
        </strong>
        <span>{t("careProgress")}</span>
      </div>
    </div>
  );
}

function Stat({
  icon: Icon,
  title,
  value,
  caption,
  tone,
}: {
  icon: typeof Pill;
  title: string;
  value: string;
  caption: string;
  tone: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span className={`stat-icon tone-${tone}`}>
          <Icon size={15} aria-hidden="true" />
        </span>
        <span>{title}</span>
      </div>
      <strong>{value}</strong>
      <p>{caption}</p>
    </div>
  );
}

export function formatDate(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}
