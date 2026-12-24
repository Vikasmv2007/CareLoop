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
  Globe2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import { doctors, formatRelativeDisplayDate } from "@/lib/careloop/data";
import careTeam from "@/assets/care-team.jpg";
import { Go, Section, Status, Avatar, Empty, AttentionStrip, type AttentionItem } from "./shared";
import { StaffDashboard } from "./staff-dashboard";
export function Dashboard() {
  const { state } = useCare();
  return state.role === "patient" ? <PatientDashboard /> : <StaffDashboard />;
}
function PatientDashboard() {
  const { state, dispatch, t, language } = useCare();
  const appointment = state.appointments.find(
    (a) => a.patient === state.patient.name && a.status === "confirmed",
  );
  const doctor = doctors.find((d) => d.id === appointment?.doctorId);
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
    attentionItems.push({ count: missedDoses, label: t("missed"), tone: "amber", view: "medicines" });
  }
  return (
    <div className="patient-dashboard">
      <div className="dashboard-heading">
        <div>
          <span className="date-line">
            <CalendarDays size={14} />
            {formatRelativeDisplayDate(0, "full", language)}
          </span>
          <h1>{state.patient.name === "Ananya Sharma" ? t("welcome") : state.patient.name}</h1>
          <p>{t("welcomeSub")}</p>
        </div>
        <Button asChild className="book-button">
          <GoButton view="appointments">
            <CalendarDays />
            {t("book")}
          </GoButton>
        </Button>
      </div>
      <AttentionStrip items={attentionItems} />
      <section className="welcome-band">
        <div>
          <span className="eyebrow">
            <span className="live-dot" />
            {t("hospital")}
          </span>
          <h2>{t("tagline")}</h2>
          <p>{t("journeySub")}</p>
          <Go view="profile">{t("viewDetails")}</Go>
          <div className="welcome-trust">
            <ShieldCheck size={14} />
            {t("privacyNote")}
          </div>
        </div>
        <img
          src={careTeam}
          alt="An Indian doctor talking with a patient"
          width={1024}
          height={768}
        />
      </section>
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
      <div className="two-columns">
        <Section
          title={t("rxExplainerTitle")}
          action={<Status tone="blue">{t("rxExplainerBadge")}</Status>}
        >
          <p className="muted-copy mb-4">{t("rxExplainerSub")}</p>
          <Button asChild>
            <GoButton view="prescriptions">
              <Volume2 size={15} aria-hidden="true" />
              {t("rxExplainerTitle")}
              <ArrowRight size={15} aria-hidden="true" />
            </GoButton>
          </Button>
        </Section>
        <Section
          title={t("research")}
          action={<Status tone="blue">{t("researchAllowlistBadge")}</Status>}
        >
          <p className="muted-copy mb-4">{t("researchSub")}</p>
          <Button variant="outline" asChild>
            <GoButton view="research">
              <Globe2 size={15} aria-hidden="true" />
              {t("research")}
              <ArrowRight size={15} aria-hidden="true" />
            </GoButton>
          </Button>
        </Section>
      </div>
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
                  <p>{doctor?.department}</p>
                  <span className="doctor-system">{doctor?.system}</span>
                </div>
                <Status>{t("confirmed")}</Status>
              </div>
              <div className="appointment-info">
                <div>
                  <CalendarDays />
                  <span>
                    <small>{t("date")}</small>
                    <strong>{formatDate(appointment.date)}</strong>
                  </span>
                </div>
                <div>
                  <Clock />
                  <span>
                    <small>{t("time")}</small>
                    <strong>{appointment.slot}</strong>
                  </span>
                </div>
                <div>
                  <MapPin />
                  <span>
                    <small>{t("hospital")}</small>
                    <strong>{t("room")}</strong>
                  </span>
                </div>
              </div>
              <div className="appointment-prep">
                <FileHeart size={17} />
                <span>{t("appointmentPrepare")}</span>
              </div>
              <div className="checkin-row">
                <div>
                  <span className="qr-icon">
                    <ScanLine size={30} />
                  </span>
                  <p>{t("checkinHint")}</p>
                </div>
                <Button variant="outline" asChild>
                  <GoButton view="intake">
                    <ScanLine />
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
            <span className="sun-icon">☀</span>
            {t("morning")}
            <span>{t("afterBreakfast")}</span>
          </div>
          {morning.slice(0, 3).map((m) => (
            <div className="dose-row" key={m.id}>
              <span className={`medicine-icon ${m.status === "taken" ? "medicine-done" : ""}`}>
                <Pill size={18} />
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
                      <Check />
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
                    <RotateCcw size={14} />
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
              <span className="timeline-marker">{i < 2 ? <CircleCheck /> : <step.icon />}</span>
              <div className="timeline-body">
                <strong>{t(step.title as "visit")}</strong>
                <span>{step.date}</span>
                <small>{t(step.sub as "active")}</small>
              </div>
            </div>
          ))}
        </div>
      </Section>
      <div className="bottom-grid">
        <section className="tip-panel">
          <div className="section-kicker">
            <Footprints size={18} />
            {t("healthTip")}
          </div>
          <h3>{t("tipTitle")}</h3>
          <p>{t("tipBody")}</p>
          <div className="template-source">
            <ShieldCheck size={13} />
            {t("approvedTemplate")}
          </div>
        </section>
        <section className="team-panel">
          <div className="section-kicker">
            <HeartHandshake size={18} />
            {t("meetTeam")}
          </div>
          <div className="team-doctor">
            <Avatar />
            <div>
              <strong>{t("doctorName")}</strong>
              <span>{t("primaryDoctor")}</span>
            </div>
          </div>
          <p>{t("helpBody")}</p>
          <Go view="assistant">{t("messageTeam")}</Go>
        </section>
        <section className="assistant-panel">
          <div className="section-kicker">
            <SparkleIcon />
            {t("careAssistant")}
          </div>
          <h3>{t("assistantReady")}</h3>
          <p>{t("questionsExample")}</p>
          <Button variant="outline" asChild>
            <GoButton view="assistant">
              <MessageCircle />
              {t("askAssistant")}
              <ArrowRight />
            </GoButton>
          </Button>
        </section>
      </div>
    </div>
  );
}
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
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
function SparkleIcon() {
  return <Activity size={18} />;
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
        <text className="adherence-label" x="42" y="46" textAnchor="middle">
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
          <Icon size={19} />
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
