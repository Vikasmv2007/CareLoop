import { useState, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  Activity,
  LayoutDashboard,
  CalendarDays,
  ClipboardList,
  Pill,
  HeartHandshake,
  MessageCircle,
  Users,
  ShieldCheck,
  Settings2,
  FileHeart,
  Sparkles,
  Bell,
  ChevronDown,
  ArrowUpRight,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Stethoscope,
  Hospital,
  Clock,
  CheckCheck,
  FileText,
  ShieldAlert,
  Package,
  MapPin,
  UserRoundCheck,
  Send,
  Globe2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useCare } from "@/lib/careloop/store";
import { roleViews, type Role } from "@/lib/careloop/data";
import { en, type Language, type TextKey } from "@/lib/careloop/translations";
import { Avatar } from "./shared";
const icons: Record<string, typeof Activity> = {
  overview: LayoutDashboard,
  appointments: CalendarDays,
  intake: ClipboardList,
  prescriptions: FileText,
  medicines: Pill,
  followup: HeartHandshake,
  assistant: MessageCircle,
  family: Users,
  consent: ShieldCheck,
  profile: FileHeart,
  privacy: Settings2,
  "coming-soon": Sparkles,
  patients: Users,
  brief: Sparkles,
  prescribe: FileText,
  refills: Pill,
  "cross-system": Activity,
  calendar: CalendarDays,
  followups: HeartHandshake,
  tasks: ClipboardList,
  approvals: ShieldCheck,
  permissions: ShieldCheck,
  reminders: Bell,
  billing: FileText,
  audit: FileText,
  breaches: ShieldAlert,
  dispensing: Package,
  partners: MapPin,
  register: UserRoundCheck,
  symptoms: MessageCircle,
  teleconsult: CalendarDays,
  consult: Stethoscope,
  hospitals: Hospital,
};
const roles: Role[] = ["patient", "doctor", "admin", "pharmacist", "walkin"];
const roleDescriptions: Record<Role, TextKey> = {
  patient: "rolePatientDesc",
  doctor: "roleDoctorDesc",
  admin: "roleAdminDesc",
  pharmacist: "rolePharmacistDesc",
  walkin: "roleWalkinDesc",
};
const roleIcons: Record<Role, typeof Activity> = {
  patient: HeartHandshake,
  doctor: Stethoscope,
  admin: Hospital,
  pharmacist: Pill,
  walkin: UserRoundCheck,
};
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-symbol">
        <Activity strokeWidth={2.8} />
      </span>
      <span>
        Care<span className="brand-loop">Loop</span>
      </span>
    </div>
  );
}
export function CareShell({ children }: { children: ReactNode }) {
  const { state, dispatch, t, language, setLanguage } = useCare();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [roleDialog, setRoleDialog] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const activeView = pathname.startsWith("/workspace/") ? pathname.split("/").at(-1) : "overview";
  function changeRole(role: Role) {
    dispatch({ type: "role", role });
    setRoleDialog(false);
    setMobile(false);
    router.navigate({ to: "/" });
  }
  const role = state.role;
  const name =
    role === "patient"
      ? state.patient.name
      : role === "doctor"
        ? t("doctorName")
        : role === "admin"
          ? "Nisha Rao"
          : role === "pharmacist"
            ? "Sanjay Desai"
            : "Guest";
  const initials =
    role === "patient"
      ? "AS"
      : role === "doctor"
        ? "MK"
        : role === "admin"
          ? "NR"
          : role === "pharmacist"
            ? "SD"
            : "GU";
  const login = (
    <div className="demo-login">
      <Brand />
      <h1>{t("loginTitle")}</h1>
      <p>{t("loginSubtitle")}</p>
      <div className="role-list">
        {roles.map((r) => {
          const Icon = roleIcons[r];
          return (
            <Button className="role-choice" variant="outline" key={r} onClick={() => changeRole(r)}>
              <span className="icon-tile">
                <Icon />
              </span>
              <span>
                <strong>{t(r)}</strong>
                <small>{t(roleDescriptions[r])}</small>
              </span>
              <ArrowUpRight />
            </Button>
          );
        })}
      </div>
      <p className="login-note">{t("roleNote")}</p>
    </div>
  );
  if (!role)
    return (
      <div className="login-screen">
        <div className="demo-banner">
          <ShieldCheck size={14} />
          {t("demo")}
        </div>
        {login}
      </div>
    );
  const nav = roleViews[role];
  const settings = ["family", "consent", "profile", "privacy", "coming-soon"];
  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      {mobile && <div className="sidebar-scrim" onClick={() => setMobile(false)} />}
      <aside className={`app-sidebar ${mobile ? "mobile-open" : ""}`}>
        <Link to="/" className="brand-link" aria-label="CareLoop">
          <Brand />
        </Link>
        <div className="hospital-id">
          <Hospital size={18} />
          <div>
            <strong>{t("hospital")}</strong>
            <span>{t("hospitalLabel")}</span>
          </div>
          <span className="hospital-live" />
        </div>
        <div className="workspace-label">
          <span>{t(role === "patient" ? "myCare" : "teamCare")}</span>
        </div>
        <nav className="main-nav">
          {nav
            .filter((v) => !settings.includes(v))
            .map((v) => {
              const Icon = icons[v] ?? Activity;
              const label = v in en ? t(v as TextKey) : v;
              return (
                <Button
                  asChild
                  variant="ghost"
                  className={`nav-item ${activeView === v ? "nav-active" : ""}`}
                  key={v}
                  title={collapsed ? label : undefined}
                >
                  <Link to="/workspace/$view" params={{ view: v }} onClick={() => setMobile(false)}>
                    <Icon />
                    <span>{label}</span>
                    {v === "appointments" && (
                      <span className="nav-count">
                        {
                          state.appointments.filter(
                            (a) => a.patient === state.patient.name && a.status === "confirmed",
                          ).length
                        }
                      </span>
                    )}
                    {v === "tasks" && (
                      <span className="nav-count">
                        {state.tasks.filter((a) => a.status === "open").length}
                      </span>
                    )}
                  </Link>
                </Button>
              );
            })}
        </nav>
        <div className="workspace-label secondary-nav-label">
          <span>{t("support")}</span>
        </div>
        <nav className="main-nav">
          {nav
            .filter((v) => settings.includes(v))
            .map((v) => {
              const Icon = icons[v] ?? Activity;
              return (
                <Button
                  asChild
                  variant="ghost"
                  className={`nav-item ${activeView === v ? "nav-active" : ""}`}
                  key={v}
                  title={collapsed ? t(v as TextKey) : undefined}
                >
                  <Link to="/workspace/$view" params={{ view: v }} onClick={() => setMobile(false)}>
                    <Icon />
                    <span>{t(v as TextKey)}</span>
                    {v === "coming-soon" && <span className="soon-dot" />}
                  </Link>
                </Button>
              );
            })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span className="help-icon">
              <HeartHandshake />
            </span>
            <strong>{t("needHelp")}</strong>
            <p>{t("helpBody")}</p>
            <Button variant="outline" asChild>
              <Link
                to="/workspace/$view"
                params={{ view: role === "patient" ? "assistant" : "coming-soon" }}
              >
                {t("getSupport")}
                <ArrowUpRight />
              </Link>
            </Button>
          </div>
          <Button
            variant="ghost"
            className="account-button"
            onClick={() => setRoleDialog(true)}
            title={t("switchRole")}
          >
            <Avatar initials={initials} />
            <span>
              <strong>{name}</strong>
              <small>{t("loggedIn")}</small>
            </span>
            <ChevronDown />
          </Button>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-header">
          <div className="header-left">
            <Button
              variant="ghost"
              size="icon"
              title={collapsed ? "Expand navigation" : "Collapse navigation"}
              aria-label="Toggle navigation"
              onClick={() => {
                if (window.innerWidth < 850) setMobile(!mobile);
                else setCollapsed(!collapsed);
              }}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <span className="portal-label">
              {t(role)}{" "}
              <span className="portal-word">{role === "patient" ? "portal" : "workspace"}</span>
            </span>
            <span className="header-separator" />
            <span className="header-hospital">{t("hospital")}</span>
          </div>
          <div className="header-right">
            <div className="language-select">
              <Globe2 size={16} />
              <select
                aria-label={t("language")}
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
              >
                <option value="en">English</option>
                <option value="kn">ಕನ್ನಡ</option>
                <option value="hi">हिन्दी</option>
              </select>
            </div>
            <span className="header-separator" />
            <Button
              variant="ghost"
              size="icon"
              className="notification-button"
              aria-label={t("notifications")}
              onClick={() => setNotifications(true)}
            >
              <Bell />
              {state.notices.some((n) => !n.read) && <span className="notification-dot" />}
            </Button>
            <Button
              variant="ghost"
              className="header-avatar"
              onClick={() => setRoleDialog(true)}
              aria-label={t("switchRole")}
            >
              <Avatar initials={initials} />
              <ChevronDown size={14} />
            </Button>
          </div>
        </header>
        <div className="demo-banner">
          <ShieldCheck size={14} />
          <span>{t("demo")}</span>
          <span className="banner-divider">·</span>
          <span className="banner-note">{t("secure")}</span>
          <Button variant="ghost" size="sm" onClick={() => setRoleDialog(true)}>
            {t("switchRole")}
            <ArrowUpRight size={13} />
          </Button>
        </div>
        <main className="page-content">{children}</main>
        <footer className="app-footer">
          <span>
            <Activity size={14} />
            {t("footer")}
          </span>
          <span>
            <ShieldCheck size={14} />
            {t("privacyNote")}
          </span>
        </footer>
      </div>
      <Dialog open={roleDialog} onOpenChange={setRoleDialog}>
        <DialogContent className="role-dialog">
          <DialogHeader>
            <DialogTitle>{t("logoutTitle")}</DialogTitle>
            <DialogDescription>{t("roleNote")}</DialogDescription>
          </DialogHeader>
          <div className="role-list">
            {roles.map((r) => {
              const Icon = roleIcons[r];
              return (
                <Button
                  variant="outline"
                  className={`role-choice ${role === r ? "selected-role" : ""}`}
                  key={r}
                  onClick={() => changeRole(r)}
                >
                  <span className="icon-tile">
                    <Icon />
                  </span>
                  <span>
                    <strong>{t(r)}</strong>
                    <small>{t(roleDescriptions[r])}</small>
                  </span>
                  <ArrowUpRight />
                </Button>
              );
            })}
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              dispatch({ type: "role", role: null });
              setRoleDialog(false);
              router.navigate({ to: "/" });
            }}
          >
            <LogOut />
            {t("signOut")}
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={notifications} onOpenChange={setNotifications}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("notifications")}</DialogTitle>
            <DialogDescription>{t("hospital")}</DialogDescription>
          </DialogHeader>
          <Button variant="link" onClick={() => dispatch({ type: "readNotices" })}>
            <CheckCheck />
            {t("allRead")}
          </Button>
          {state.notices.length === 0 ? (
            <p>{t("noNotifications")}</p>
          ) : (
            state.notices.map((n) => (
              <div className={`notice-item ${n.read ? "notice-read" : ""}`} key={n.id}>
                <Bell size={18} />
                <div>
                  <strong>{n.title}</strong>
                  <p>{n.body}</p>
                </div>
                {!n.read && <span className="hospital-live" />}
              </div>
            ))
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
