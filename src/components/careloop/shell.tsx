import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { toast } from "sonner";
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
  BarChart3,
  RotateCcw,
  AlertTriangle,
  X,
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
import { canAccess, isValidWorkspaceView, roleViews, type Role } from "@/lib/careloop/data";
import { en, type Language, type TextKey } from "@/lib/careloop/translations";
import { Avatar } from "./shared";
import { LoginScreen } from "./login-screen";
const icons: Record<string, typeof Activity> = {
  overview: LayoutDashboard,
  appointments: CalendarDays,
  intake: ClipboardList,
  prescriptions: FileText,
  medicines: Pill,
  followup: HeartHandshake,
  assistant: MessageCircle,
  research: Globe2,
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
  evaluation: BarChart3,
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
  "implementation-status": ClipboardList,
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
export const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

export function CareShell({ children }: { children: ReactNode }) {
  const { state, dispatch, t, language, setLanguage, sessionMode, authUserEmail, signOutSession } =
    useCare();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [roleDialog, setRoleDialog] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const navToggleRef = useRef<HTMLButtonElement | null>(null);
  const mobileCloseRef = useRef<HTMLButtonElement | null>(null);
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const activeView = pathname.startsWith("/workspace/")
    ? pathname.slice("/workspace/".length).split("/")[0] || "overview"
    : "overview";
  const pendingWorkspaceView = pathname.startsWith("/workspace/") ? activeView : null;
  const role = state.role;
  const unreadNoticeCount = state.notices.filter((n) => !n.read).length;

  useEffect(() => {
    if (typeof document === "undefined") return;
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "robots";
      document.head.appendChild(meta);
    }
    const isPrivate = Boolean(role) || pathname.startsWith("/workspace/");
    meta.content = isPrivate ? "noindex, nofollow" : "index, follow";
  }, [role, pathname]);

  useEffect(() => {
    if (!mobile) return;
    mobileCloseRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobile(false);
        navToggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobile]);

  useEffect(() => {
    if (!role) return;
    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        dispatch({
          type: "log",
          message: "Session timed out after 15 minutes of inactivity",
        });
        void signOutSession().then(() => router.navigate({ to: "/" }));
        toast.info(t("sessionTimeoutToast"));
      }, IDLE_TIMEOUT_MS);
    };
    resetTimer();
    const events = ["keydown", "pointerdown", "mousedown", "touchstart"] as const;
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [role, dispatch, signOutSession, router, t]);

  function changeRole(nextRole: Role) {
    dispatch({ type: "role", role: nextRole });
    setRoleDialog(false);
    setMobile(false);
    if (pathname.startsWith("/workspace/")) {
      // Preserve current workspace URL if allowed or invalid (shows 404); fallback to overview only when switching into a disallowed role view
      if (canAccess(nextRole, activeView) || !isValidWorkspaceView(activeView)) {
        return;
      }
      router.navigate({ to: "/workspace/$view", params: { view: "overview" } });
      return;
    }
    router.navigate({ to: "/workspace/$view", params: { view: "overview" } });
  }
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

  // Allow public pages (/privacy, /implementation-status) and unknown 404 routes to render directly without being masked by LoginScreen
  if (
    pathname === "/privacy" ||
    pathname === "/implementation-status" ||
    (pathname !== "/" && !pathname.startsWith("/workspace/"))
  ) {
    return <>{children}</>;
  }
  if (!role) {
    return <LoginScreen onSelectRole={changeRole} pendingView={pendingWorkspaceView} />;
  }
  const nav = roleViews[role];
  const settings = [
    "family",
    "consent",
    "profile",
    "privacy",
    "implementation-status",
    "coming-soon",
  ];
  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        {t("skipToContent")}
      </a>
      {mobile && (
        <div
          className="sidebar-scrim"
          aria-hidden="true"
          onClick={() => {
            setMobile(false);
            navToggleRef.current?.focus();
          }}
        />
      )}
      <aside
        id="workspace-sidebar"
        aria-label="Workspace navigation"
        className={`app-sidebar ${mobile ? "mobile-open" : ""}`}
      >
        <div className="sidebar-brand-row">
          <Link to="/" className="brand-link" aria-label="CareLoop">
            <Brand />
          </Link>
          <Button
            ref={mobileCloseRef}
            type="button"
            variant="ghost"
            size="icon"
            className="mobile-drawer-close"
            aria-label={t("closeNavigation")}
            onClick={() => {
              setMobile(false);
              navToggleRef.current?.focus();
            }}
          >
            <X size={18} aria-hidden="true" />
          </Button>
        </div>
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
        <div className="emergency-top-bar" role="region" aria-label="Emergency notice">
          <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
          <span>{t("emergencyTopBar")}</span>
        </div>
        <header className="app-header">
          <div className="header-left">
            <Button
              ref={navToggleRef}
              variant="ghost"
              size="icon"
              title={collapsed ? t("openNavigation") : t("closeNavigation")}
              aria-label={mobile ? t("closeNavigation") : t("openNavigation")}
              aria-controls="workspace-sidebar"
              aria-expanded={mobile || !collapsed}
              onClick={() => {
                if (window.innerWidth < 850) setMobile(!mobile);
                else setCollapsed(!collapsed);
              }}
            >
              {collapsed ? (
                <PanelLeftOpen aria-hidden="true" />
              ) : (
                <PanelLeftClose aria-hidden="true" />
              )}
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
              <Globe2 size={16} aria-hidden="true" />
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
              aria-label={
                unreadNoticeCount > 0
                  ? `${t("notifications")} (${unreadNoticeCount} unread)`
                  : t("notifications")
              }
              onClick={() => setNotifications(true)}
            >
              <Bell aria-hidden="true" />
              {unreadNoticeCount > 0 && <span className="notification-dot" aria-hidden="true" />}
            </Button>
            <Button
              variant="ghost"
              className="header-avatar"
              onClick={() => setRoleDialog(true)}
              aria-label={t("switchRole")}
            >
              <Avatar initials={initials} />
              <ChevronDown size={14} aria-hidden="true" />
            </Button>
          </div>
        </header>
        <div className="demo-banner">
          <ShieldCheck size={14} />
          <span>
            {sessionMode === "backend"
              ? `Live Spring Boot API · PostgreSQL (${authUserEmail ?? role})`
              : t("demo")}
          </span>
          <span className="banner-divider">·</span>
          <span className="banner-note">
            {sessionMode === "backend" ? "In-memory JWT + HttpOnly refresh cookie" : t("secure")}
          </span>
          {sessionMode === "demo" ? (
            <div className="flex flex-wrap items-center gap-1 ml-auto">
              <Button variant="ghost" size="sm" onClick={() => setRoleDialog(true)}>
                {t("switchRole")}
                <ArrowUpRight size={13} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  dispatch({ type: "resetDemo" });
                  toast.success(t("demoResetToast"));
                }}
              >
                <RotateCcw size={13} />
                {t("resetDemo")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  void signOutSession().then(() => router.navigate({ to: "/" }));
                }}
              >
                <LogOut size={13} />
                {t("signOut")}
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void signOutSession().then(() => router.navigate({ to: "/" }));
              }}
            >
              <LogOut size={13} />
              {t("signOut")}
            </Button>
          )}
        </div>
        <main id="main-content" tabIndex={-1} className="page-content">
          {children}
        </main>
        <footer className="app-footer">
          <span>
            <Activity size={14} />
            {t("medicalDisclaimer")}
          </span>
          <span>
            <ShieldCheck size={14} />
            <Link
              to="/implementation-status"
              className="underline underline-offset-4 hover:text-foreground"
            >
              {t("implementation-status")}
            </Link>
            {" · "}
            <Link to="/privacy" className="underline underline-offset-4 hover:text-foreground">
              {t("privacyPolicyLink")}
            </Link>
            {" · "}
            {t("contactDetails")}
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
              setRoleDialog(false);
              void signOutSession().then(() => router.navigate({ to: "/" }));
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
