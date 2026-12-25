import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from "recharts";
import {
  CalendarDays,
  Pill,
  ClipboardList,
  Bell,
  ShieldCheck,
  Stethoscope,
  HeartHandshake,
  MapPin,
  MessageCircle,
  Leaf,
  LifeBuoy,
} from "lucide-react";
import { useCare } from "@/lib/careloop/store";
import { formatRelativeDisplayDate } from "@/lib/careloop/data";
import {
  PageHeading,
  Section,
  Go,
  Status,
  Avatar,
  Note,
  AttentionStrip,
  type AttentionItem,
} from "./shared";
import { AyurvedaDashboard } from "./ayurveda-views";
import careTeam from "@/assets/care-team.jpg";
const weekly = [
  { day: "Mon", visits: 24, followups: 18 },
  { day: "Tue", visits: 30, followups: 24 },
  { day: "Wed", visits: 27, followups: 23 },
  { day: "Thu", visits: 34, followups: 28 },
  { day: "Fri", visits: 29, followups: 25 },
  { day: "Sat", visits: 37, followups: 32 },
  { day: "Sun", visits: 31, followups: 28 },
];
export function StaffDashboard() {
  const {
    state,
    t,
    language,
    activeDoctorProfile,
    allDoctors,
    treatmentRequests,
    supportTickets,
    aiBriefs,
  } = useCare();
  const role = state.role;
  if (role === "ayurveda") return <AyurvedaDashboard />;
  if (role === "walkin")
    return (
      <>
        <PageHeading title={t("walkinWelcome")} subtitle={t("walkinSub")} />
        <section className="welcome-band">
          <div>
            <span className="eyebrow">{t("hospital")}</span>
            <h2>{t("tagline")}</h2>
            <p>{t("symptomSub")}</p>
            <Go view="register">{t("verifyIdentity")}</Go>
          </div>
          <img
            src={careTeam}
            width={1024}
            height={768}
            alt="Doctor and patient in a care consultation"
          />
        </section>
        <div className="feature-grid">
          {[
            { title: "symptoms", desc: "symptomSub", icon: MessageCircle },
            { title: "teleconsult", desc: "teleSub", icon: Stethoscope },
            {
              title: "hospitals",
              desc: "Track your location to find real nearby hospitals. For an emergency, call 112.",
              icon: MapPin,
              literal: true,
            },
          ].map((item) => (
            <div
              className="care-panel feature-card transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-card-hover)]"
              key={item.title}
            >
              <span className="icon-tile">
                <item.icon />
              </span>
              <h2>{t(item.title as "symptoms")}</h2>
              <p>{"literal" in item && item.literal ? item.desc : t(item.desc as "symptomSub")}</p>
              <Go className="mt-5" view={item.title}>
                {t("viewDetails")}
              </Go>
            </div>
          ))}
        </div>
        <Note>{t("safety")}</Note>
      </>
    );
  const isAdmin = role === "admin";
  const isDoctor = role === "doctor";
  const upcoming = state.appointments.filter((a) => a.status === "confirmed");
  const briefReviewed = state.brief !== "pending" ? 1 : 0;
  const approvalReviewed = state.aiApproval !== "pending" ? 1 : 0;
  const totalReviewedDrafts = briefReviewed + approvalReviewed;
  const pendingDraftsCount =
    (state.brief === "pending" ? 1 : 0) + (state.aiApproval === "pending" ? 1 : 0);
  const approvedCount =
    (state.brief === "accepted" ? 1 : 0) + (state.aiApproval === "approved" ? 1 : 0);
  const editedCount = (state.brief === "edited" ? 1 : 0) + (state.aiApproval === "edited" ? 1 : 0);
  const rejectedCount =
    (state.brief === "rejected" ? 1 : 0) + (state.aiApproval === "rejected" ? 1 : 0);
  const attentionItems: AttentionItem[] = [];
  const openTasks = state.tasks.filter((task) => task.status === "open").length;
  const missedVisits = state.appointments.filter((a) => a.status === "missed").length;
  if (openTasks > 0) {
    attentionItems.push({ count: openTasks, label: t("tasks"), tone: "amber", view: "tasks" });
  }
  if (missedVisits > 0) {
    attentionItems.push({
      count: missedVisits,
      label: t("metricMissed"),
      tone: "amber",
      view: "appointments",
    });
  }
  if (pendingDraftsCount > 0) {
    attentionItems.push({
      count: pendingDraftsCount,
      label: t("pendingHuman"),
      tone: "blue",
      view: "approvals",
    });
  }

  const pendingTreatmentRequests = treatmentRequests.filter(
    (r) =>
      r.status === "pending" ||
      r.status === "under_review" ||
      r.status === "consultation_requested",
  ).length;
  const openSupportTickets = supportTickets.filter(
    (tItem) => tItem.status === "open" || tItem.status === "in_progress",
  ).length;
  const completedBriefsCount = Object.values(aiBriefs).filter(
    (b) => b.status === "completed",
  ).length;
  const doctorGreetingTitle =
    isDoctor && activeDoctorProfile?.name && activeDoctorProfile.id !== "meera"
      ? `Welcome, ${activeDoctorProfile.name}`
      : isDoctor && !activeDoctorProfile?.name
        ? "Doctor Workspace"
        : t("doctorWelcome");
  const doctorBadgeText = activeDoctorProfile?.name
    ? `${activeDoctorProfile.name} · ${activeDoctorProfile.system}`
    : isDoctor
      ? "Allopathy"
      : t("allopathyProfile");

  if (isDoctor && pendingTreatmentRequests > 0) {
    attentionItems.push({
      count: pendingTreatmentRequests,
      label: "Treatment requests",
      tone: "blue",
      view: "treatment-requests",
    });
  }
  if (isAdmin && openSupportTickets > 0) {
    attentionItems.push({
      count: openSupportTickets,
      label: "Support tickets",
      tone: "amber",
      view: "support",
    });
  }

  const metrics = isAdmin
    ? [
        {
          label: t("metricMissed"),
          value: `${state.appointments.filter((a) => a.status === "missed").length + 3}`,
          icon: CalendarDays,
        },
        { label: t("metricCompletion"), value: "86%", icon: HeartHandshake },
        { label: t("metricRefills"), value: `${state.refills.length}`, icon: Pill },
        { label: t("metricReminders"), value: `${state.reminders}`, icon: Bell },
      ]
    : [
        { label: t("todayPatients"), value: `${upcoming.length}`, icon: CalendarDays },
        {
          label: t("refills"),
          value: `${state.refills.filter((r) => r.status === (isDoctor ? "doctor review" : "pharmacy review")).length}`,
          icon: Pill,
        },
        {
          label: isDoctor ? "Treatment requests" : t("tasks"),
          value: `${isDoctor ? pendingTreatmentRequests : state.tasks.filter((task) => task.status === "open").length}`,
          icon: isDoctor ? Leaf : ClipboardList,
        },
        {
          label: t("metricAI"),
          value: `${Math.max(briefReviewed, completedBriefsCount)} / 4`,
          icon: ShieldCheck,
        },
      ];
  return (
    <>
      <PageHeading
        title={
          isAdmin ? t("adminWelcome") : isDoctor ? doctorGreetingTitle : t("pharmacistWelcome")
        }
        subtitle={t(isAdmin ? "adminSub" : isDoctor ? "doctorSub" : "pharmacistSub")}
        action={<Status>{isDoctor ? doctorBadgeText : t("hospital")}</Status>}
      />
      <AttentionStrip items={attentionItems} />
      <div className="stats-grid stats-wide">
        {metrics.map((metric, i) => (
          <div className="stat-card" key={metric.label}>
            <div className="stat-top">
              <span
                className={`stat-icon ${["tone-teal", "tone-peach", "tone-sky", "tone-lavender"][i]}`}
              >
                <metric.icon size={18} />
              </span>
              {metric.label}
            </div>
            <strong>{metric.value}</strong>
            <p>
              {isAdmin
                ? t("overviewWeek")
                : i === 3 && state.brief === "pending"
                  ? t("pendingHuman")
                  : formatRelativeDisplayDate(0, "full", language)}
            </p>
          </div>
        ))}
      </div>
      {isAdmin && (
        <Section
          title={t("trends")}
          className="chart-panel"
          action={<Status tone="neutral">{t("overviewWeek")}</Status>}
        >
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weekly} margin={{ top: 10, right: 10, left: -22, bottom: 0 }}>
                <defs>
                  <linearGradient id="visitsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="followupsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--info)" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="var(--info)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ stroke: "var(--line-strong)", strokeDasharray: "3 3" }}
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 8,
                    boxShadow: "var(--shadow-card-hover)",
                    color: "var(--popover-foreground)",
                    fontSize: 12,
                    fontVariantNumeric: "tabular-nums",
                  }}
                  labelStyle={{
                    color: "var(--muted-foreground)",
                    fontWeight: 600,
                    marginBottom: 4,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Area
                  type="monotone"
                  dataKey="visits"
                  name={t("visits")}
                  stroke="var(--primary)"
                  fill="url(#visitsFill)"
                  strokeWidth={2}
                  isAnimationActive
                  animationDuration={750}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }}
                />
                <Area
                  type="monotone"
                  dataKey="followups"
                  name={t("followupsLegend")}
                  stroke="var(--info)"
                  fill="url(#followupsFill)"
                  strokeWidth={2}
                  isAnimationActive
                  animationDuration={900}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="small-copy">{t("chartMock")}</p>
        </Section>
      )}
      <div className="two-columns">
        <Section
          title={isDoctor ? t("todayPatients") : isAdmin ? t("tasks") : t("refills")}
          action={
            <Go view={isDoctor ? "patients" : isAdmin ? "tasks" : "refills"}>{t("viewAll")}</Go>
          }
        >
          {isDoctor ? (
            upcoming.slice(0, 4).map((a) => (
              <div className="list-row" key={a.id}>
                <Avatar
                  initials={a.patient
                    .split(" ")
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)}
                />
                <div>
                  <h3>{a.patient}</h3>
                  <p>
                    {a.slot} ·{" "}
                    {allDoctors.find((d) => d.id === a.doctorId)?.department ?? "General Medicine"}
                  </p>
                </div>
                <Go view="patients">{t("viewDetails")}</Go>
              </div>
            ))
          ) : isAdmin ? (
            state.tasks
              .filter((task) => task.status === "open")
              .slice(0, 4)
              .map((task) => (
                <div className="list-row" key={task.id}>
                  <div>
                    <h3>{task.patient}</h3>
                    <p>{task.title}</p>
                  </div>
                  <Status tone={task.priority === "high" ? "red" : "neutral"}>
                    {t(task.priority === "high" ? "high" : "routinePriority")}
                  </Status>
                </div>
              ))
          ) : state.consent.pharmacy ? (
            state.refills
              .filter((r) => r.status === "pharmacy review" || r.status === "approved")
              .map((r) => (
                <div className="list-row" key={r.id}>
                  <div>
                    <h3>{r.patient}</h3>
                    <p>{state.medicines.find((m) => m.id === r.medicineId)?.name}</p>
                  </div>
                  <Status tone="amber">{r.status}</Status>
                </div>
              ))
          ) : (
            <Note>{t("noConsent")}</Note>
          )}
        </Section>
        <Section title={isAdmin ? t("approvals") : isDoctor ? t("brief") : t("dispensing")}>
          <span className="icon-tile mb-4">
            {isAdmin ? <ShieldCheck /> : isDoctor ? <Stethoscope /> : <Pill />}
          </span>
          <h3>
            {isAdmin
              ? t("approvalTitle")
              : isDoctor
                ? `Patient: ${state.patient.name}`
                : t("humanReview")}
          </h3>
          {isDoctor && (
            <p className="text-xs font-medium text-muted-foreground mt-1">
              Reviewing doctor: {activeDoctorProfile?.name ?? "Doctor"}
            </p>
          )}
          <p className="muted-copy mt-3">
            {t(isAdmin ? "approvalBody" : isDoctor ? "briefSub" : "dispensingSub")}
          </p>
          <Go className="mt-5" view={isAdmin ? "approvals" : isDoctor ? "brief" : "dispensing"}>
            {t("viewDetails")}
          </Go>
        </Section>
      </div>
      {isDoctor && (
        <div className="care-note justify-between">
          <div className="flex items-center gap-2">
            <Leaf size={18} />
            <div>
              <strong>Ayurvedic treatment requests:</strong> {pendingTreatmentRequests} pending
              review. Approving sends a referral without replacing modern prescriptions.
            </div>
          </div>
          <Go view="treatment-requests">Review requests</Go>
        </div>
      )}
      {isAdmin && (
        <div className="space-y-3">
          <div className="care-note justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} />
              <div>
                {t("metricAI")}: {totalReviewedDrafts}/2 ({approvedCount} {t("approved")} ·{" "}
                {editedCount} {t("editedLabel")} · {rejectedCount} {t("rejected")}) ·{" "}
                {pendingDraftsCount} {t("pendingHuman")}
              </div>
            </div>
            <Go view="approvals">{t("approvals")}</Go>
          </div>
          <div className="care-note justify-between">
            <div className="flex items-center gap-2">
              <LifeBuoy size={18} />
              <div>
                <strong>Support queue:</strong> {openSupportTickets} open ticket(s) waiting for
                Reception/Admin response.
              </div>
            </div>
            <Go view="support">Open support</Go>
          </div>
        </div>
      )}
      <Note>{t("safety")}</Note>
    </>
  );
}
