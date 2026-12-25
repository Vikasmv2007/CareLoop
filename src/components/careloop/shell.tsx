import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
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
  Leaf,
  LifeBuoy,
  BookOpen,
  ClipboardPlus,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCare, deriveDisplayNameFromIdentifier } from "@/lib/careloop/store";
import { canAccess, isValidWorkspaceView, roleViews, type Role } from "@/lib/careloop/data";
import { en, type Language, type TextKey } from "@/lib/careloop/translations";
import { Avatar } from "./shared";
import { LoginScreen } from "./login-screen";
import { ThemeToggleButton } from "./motion-ui";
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
  support: LifeBuoy,
  "treatment-requests": Leaf,
  consultations: ClipboardPlus,
  "ayurveda-prescribe": FileText,
  requests: Send,
  library: BookOpen,
  "implementation-status": ClipboardList,
};
const roles: Role[] = ["patient", "doctor", "ayurveda", "admin", "pharmacist", "walkin"];
const roleDescriptions: Record<Role, TextKey> = {
  patient: "rolePatientDesc",
  doctor: "roleDoctorDesc",
  ayurveda: "roleAyurvedaDesc",
  admin: "roleAdminDesc",
  pharmacist: "rolePharmacistDesc",
  walkin: "roleWalkinDesc",
};
const roleIcons: Record<Role, typeof Activity> = {
  patient: HeartHandshake,
  doctor: Stethoscope,
  ayurveda: Leaf,
  admin: Hospital,
  pharmacist: Pill,
  walkin: UserRoundCheck,
};
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Activity strokeWidth={2.4} />
      </span>
      <span>
        Care<span className="text-primary">Loop</span>
      </span>
    </div>
  );
}
export const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

export function CareShell({ children }: { children: ReactNode }) {
  const {
    state,
    dispatch,
    t,
    language,
    setLanguage,
    sessionMode,
    isRoleLocked,
    authUserEmail,
    authUserName,
    activeDoctorProfile,
    treatmentRequests,
    ayurvedaReferrals,
    supportTickets,
    visibleNotices,
    markNoticeRead,
    markAllNoticesRead,
    signOutSession,
  } = useCare();
  const prefersReducedMotion = useReducedMotion();
  const isHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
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
  const unreadNoticeCount = visibleNotices.filter((n) => !n.read).length;
  const pendingTreatmentRequestsCount = treatmentRequests.filter(
    (r) =>
      r.status === "pending" ||
      r.status === "under_review" ||
      r.status === "consultation_requested",
  ).length;
  const openAyurvedaReferralsCount = ayurvedaReferrals.filter(
    (r) => r.status !== "completed",
  ).length;
  const openSupportTicketsCount = supportTickets.filter(
    (s) => s.status === "open" || s.status === "in_progress",
  ).length;
  const pendingRefillsCount =
    role === "doctor"
      ? state.refills.filter((r) => r.status === "doctor review" || r.status === "ask doctor")
          .length
      : role === "pharmacist"
        ? state.refills.filter((r) => r.status === "pharmacy review").length
        : 0;
  const isJsdom = typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent);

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
    if (isRoleLocked && nextRole !== role) {
      toast.error(
        "Role switching is disabled for signed-in accounts. Sign out to use a different account.",
      );
      setRoleDialog(false);
      return;
    }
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
  const fallbackLockedName =
    authUserName || (authUserEmail ? deriveDisplayNameFromIdentifier(authUserEmail) : null);
  const name =
    role === "doctor" || role === "ayurveda"
      ? activeDoctorProfile?.name ||
        fallbackLockedName ||
        (role === "ayurveda" ? "Ayurvedic Practitioner" : "Doctor")
      : role === "patient"
        ? isRoleLocked && state.patient.name === "Ananya Sharma"
          ? (fallbackLockedName ?? "Patient")
          : state.patient.name
        : role === "walkin"
          ? state.walkinGuestName || fallbackLockedName || "Guest"
          : fallbackLockedName ||
            (role === "admin" ? "Nisha Rao" : role === "pharmacist" ? "Sanjay Desai" : "Guest");
  const signOutLabel = t(isRoleLocked || sessionMode === "backend" ? "signOutAccount" : "signOut");
  const initials =
    name
      .replace(/^(Dr\.?|Vaidya|Mr\.?|Ms\.?|Mrs\.?)\s+/i, "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || (role ? role.slice(0, 2).toUpperCase() : "CL");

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
          className="fixed inset-0 z-25 bg-[var(--overlay)] backdrop-blur-[2px] md:hidden"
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
        className={`app-sidebar ${mobile ? "!flex" : ""}`}
      >
        <div className="sidebar-body">
          <div className="sidebar-brand-row">
            <Link to="/" className="brand-link" aria-label="CareLoop">
              <Brand />
            </Link>
            <Button
              ref={mobileCloseRef}
              type="button"
              variant="ghost"
              size="icon"
              className="md:hidden h-8 w-8"
              aria-label={t("closeNavigation")}
              onClick={() => {
                setMobile(false);
                navToggleRef.current?.focus();
              }}
            >
              <X size={16} aria-hidden="true" />
            </Button>
          </div>
          <div className="sidebar-context">
            <strong>{t("hospital")}</strong>
            <span>{t("hospitalLabel")}</span>
          </div>
          <div className="nav-group-label">{t(role === "patient" ? "myCare" : "teamCare")}</div>
          <nav className="main-nav">
            {nav
              .filter((v) => !settings.includes(v) && v !== "support")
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
                    <Link
                      to="/workspace/$view"
                      params={{ view: v }}
                      onClick={() => setMobile(false)}
                    >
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
                      {v === "refills" && pendingRefillsCount > 0 && (
                        <span className="nav-count">{pendingRefillsCount}</span>
                      )}
                      {v === "treatment-requests" && pendingTreatmentRequestsCount > 0 && (
                        <span className="nav-count">{pendingTreatmentRequestsCount}</span>
                      )}
                      {v === "requests" && openAyurvedaReferralsCount > 0 && (
                        <span className="nav-count">{openAyurvedaReferralsCount}</span>
                      )}
                    </Link>
                  </Button>
                );
              })}
          </nav>
          <div className="nav-group-label">{t("support")}</div>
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
                    <Link
                      to="/workspace/$view"
                      params={{ view: v }}
                      onClick={() => setMobile(false)}
                    >
                      <Icon />
                      <span>{t(v as TextKey)}</span>
                    </Link>
                  </Button>
                );
              })}
          </nav>
          <div className="sidebar-bottom">
            <Button
              asChild
              variant="ghost"
              className={`nav-item ${activeView === "support" ? "nav-active" : ""}`}
              title={collapsed ? t("getSupport") : undefined}
            >
              <Link
                to="/workspace/$view"
                params={{ view: "support" }}
                onClick={() => setMobile(false)}
              >
                <LifeBuoy />
                <span>{t("getSupport")}</span>
                {role === "admin" && openSupportTicketsCount > 0 && (
                  <span className="nav-count">{openSupportTicketsCount}</span>
                )}
              </Link>
            </Button>
            <Button
              variant="ghost"
              className="nav-item"
              title={collapsed ? signOutLabel : undefined}
              onClick={() => {
                void signOutSession().then(() => router.navigate({ to: "/" }));
              }}
            >
              <LogOut />
              <span>{signOutLabel}</span>
            </Button>
            {isRoleLocked ? (
              canAccess(role, "profile") ? (
                <Button asChild variant="ghost" className="account-button" title={t("profile")}>
                  <Link
                    to="/workspace/$view"
                    params={{ view: "profile" }}
                    onClick={() => setMobile(false)}
                  >
                    <Avatar initials={initials} />
                    <span>
                      <strong>{name}</strong>
                      <small>{t(role)}</small>
                    </span>
                  </Link>
                </Button>
              ) : (
                <div className="account-button cursor-default">
                  <Avatar initials={initials} />
                  <span>
                    <strong>{name}</strong>
                    <small>{t(role)}</small>
                  </span>
                </div>
              )
            ) : (
              <Button
                variant="ghost"
                className="account-button"
                onClick={() => setRoleDialog(true)}
                title={t("switchRole")}
              >
                <Avatar initials={initials} />
                <span>
                  <strong>{name}</strong>
                  <small>{t(role)}</small>
                </span>
                <ChevronDown size={15} />
              </Button>
            )}
          </div>
        </div>
      </aside>
      <div className="app-main">
        <div className="emergency-top-bar" role="region" aria-label="Emergency notice">
          <AlertTriangle size={12} className="shrink-0 opacity-90" aria-hidden="true" />
          <span className="truncate">{t("emergencyTopBar")}</span>
        </div>
        <header className="app-header">
          <div className="header-left">
            <Button
              ref={navToggleRef}
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
              title={collapsed ? t("openNavigation") : t("closeNavigation")}
              aria-label={mobile ? t("closeNavigation") : t("openNavigation")}
              aria-controls="workspace-sidebar"
              aria-expanded={mobile || !collapsed}
              onClick={() => {
                if (window.innerWidth < 900) setMobile(!mobile);
                else setCollapsed(!collapsed);
              }}
            >
              {collapsed ? (
                <PanelLeftOpen size={16} aria-hidden="true" />
              ) : (
                <PanelLeftClose size={16} aria-hidden="true" />
              )}
            </Button>
            <span className="portal-label">
              {t(role)}{" "}
              <span className="portal-word">{role === "patient" ? "portal" : "workspace"}</span>
            </span>
            <span className="hidden lg:inline text-muted-foreground/50 text-xs">·</span>
            <span className="hidden lg:inline text-xs text-muted-foreground truncate">
              {t("hospital")}
            </span>
          </div>
          <div className="header-right">
            <div className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2 rounded-lg border border-border bg-background text-xs text-foreground">
              <Globe2 size={13} className="text-muted-foreground shrink-0" aria-hidden="true" />
              <select
                aria-label={t("language")}
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="bg-transparent text-xs font-medium text-foreground focus:outline-none cursor-pointer pr-1"
              >
                <option value="en">EN</option>
                <option value="kn">ಕನ್ನಡ</option>
                <option value="hi">हिन्दी</option>
              </select>
            </div>
            <ThemeToggleButton />
            <Button
              variant="ghost"
              size="icon"
              className="notification-button h-8 w-8"
              aria-label={
                unreadNoticeCount > 0
                  ? `${t("notifications")} (${unreadNoticeCount} unread)`
                  : t("notifications")
              }
              onClick={() => setNotifications(true)}
            >
              <Bell size={16} aria-hidden="true" />
              {unreadNoticeCount > 0 && <span className="notification-dot" aria-hidden="true" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="demo-chip"
                  aria-label={isRoleLocked ? "Account options" : "Session and role options"}
                >
                  {isRoleLocked ? (
                    <UserRoundCheck
                      size={13}
                      className="text-primary shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldCheck size={13} className="text-primary shrink-0" aria-hidden="true" />
                  )}
                  <span className="hidden md:inline max-w-[9rem] truncate">
                    {isRoleLocked ? name : sessionMode === "backend" ? "Live API" : "Demo"}
                  </span>
                  <ChevronDown
                    size={13}
                    className="text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-semibold text-foreground">{name}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {sessionMode === "backend"
                        ? (authUserEmail ?? t(role))
                        : isRoleLocked
                          ? (authUserEmail ?? t(role))
                          : t("demo")}
                    </span>
                    <span className="text-[11px] text-muted-foreground/80">
                      {sessionMode === "backend"
                        ? "Verified account session"
                        : isRoleLocked
                          ? `${t(role)} · Signed-in account`
                          : t("secure")}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {isRoleLocked && canAccess(role, "profile") && (
                  <DropdownMenuItem asChild className="cursor-pointer">
                    <Link to="/workspace/$view" params={{ view: "profile" }}>
                      <FileHeart size={14} aria-hidden="true" />
                      <span>{t("profile")}</span>
                    </Link>
                  </DropdownMenuItem>
                )}
                {!isRoleLocked && (
                  <DropdownMenuItem onSelect={() => setRoleDialog(true)} className="cursor-pointer">
                    <ArrowUpRight size={14} aria-hidden="true" />
                    <span>{t("switchRole")}</span>
                  </DropdownMenuItem>
                )}
                {!isRoleLocked && sessionMode === "demo" && (
                  <DropdownMenuItem
                    onSelect={() => {
                      dispatch({ type: "resetDemo" });
                      toast.success(t("demoResetToast"));
                    }}
                    className="cursor-pointer"
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    <span>{t("resetDemo")}</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    void signOutSession().then(() => router.navigate({ to: "/" }));
                  }}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut size={14} aria-hidden="true" />
                  <span>{signOutLabel}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="page-content">
          {isHydrated && (prefersReducedMotion || isJsdom) ? (
            children
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${role}-${activeView}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          )}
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
      {!isRoleLocked && (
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
      )}
      <Dialog open={notifications} onOpenChange={setNotifications}>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {t("notifications")} {unreadNoticeCount > 0 ? `(${unreadNoticeCount} unread)` : ""}
            </DialogTitle>
            <DialogDescription>
              {t("hospital")} · Role-specific updates for {name}
            </DialogDescription>
          </DialogHeader>
          <Button variant="link" onClick={markAllNoticesRead} disabled={unreadNoticeCount === 0}>
            <CheckCheck />
            {t("allRead")}
          </Button>
          {visibleNotices.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">{t("noNotifications")}</p>
          ) : (
            <div className="space-y-2">
              {visibleNotices.map((n) => (
                <button
                  type="button"
                  key={n.id}
                  className={`notice-item w-full text-left cursor-pointer ${n.read ? "notice-read" : ""}`}
                  onClick={() => {
                    markNoticeRead(n.id);
                    if (n.targetView && role && canAccess(role, n.targetView)) {
                      setNotifications(false);
                      void router.navigate({
                        to: "/workspace/$view",
                        params: { view: n.targetView },
                      });
                    }
                  }}
                >
                  <Bell size={18} />
                  <div className="flex-1 min-w-0">
                    <strong>{n.title}</strong>
                    <p>{n.body}</p>
                    {n.createdAt && (
                      <small className="text-[11px] text-muted-foreground">
                        {new Date(n.createdAt).toLocaleString("en-IN")}
                        {n.targetView ? ` · Click to open ${n.targetView}` : ""}
                      </small>
                    )}
                  </div>
                  {!n.read && <span className="hospital-live" />}
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
