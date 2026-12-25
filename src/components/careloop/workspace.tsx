import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import { canAccess, isValidWorkspaceView } from "@/lib/careloop/data";
import { Dashboard } from "./dashboard";
import { PageHeading, Note, ComingSoon, CareErrorBoundary, Go } from "./shared";
import {
  AppointmentsView,
  IntakeView,
  ProfileView,
  PrescriptionsView,
  MedicinesView,
  FollowupView,
  ConsentView,
  FamilyView,
  PrivacyView,
  AssistantView,
} from "./patient-views";
import {
  PatientsView,
  BriefView,
  PrescribeView,
  RefillsView,
  CrossSystemView,
  DispensingView,
  PartnersView,
} from "./clinical-views";
import {
  CalendarView,
  TasksView,
  OverdueView,
  ApprovalsView,
  PermissionsView,
  RemindersView,
  AuditView,
  BreachesView,
  BillingView,
} from "./admin-views";
import {
  RegisterView,
  WalkinSymptomChatView,
  TeleconsultView,
  ConsultView,
  HospitalsView,
} from "./walkin-views";
import { EvaluationView } from "./evaluation-view";
import { ImplementationStatusView } from "./implementation-status-view";
import { WebResearchView } from "./web-research-view";
import { SupportView } from "./support-view";
import { DoctorTreatmentRequestsPanel } from "./treatment-requests-panel";
import {
  AyurvedaBriefView,
  AyurvedaPatientsView,
  AyurvedaConsultationsView,
  AyurvedaPrescribeView,
  AyurvedaLibraryView,
  AyurvedaRequestsView,
} from "./ayurveda-views";
export function WorkspaceView({ view }: { view: string }) {
  const { state, t, isRoleLocked } = useCare();
  if (!isValidWorkspaceView(view)) {
    return (
      <section className="care-panel" role="alert">
        <PageHeading title={t("workspaceNotFoundTitle")} subtitle={t("workspaceNotFoundBody")} />
        <div className="row-actions">
          <Button asChild>
            <Link to="/workspace/$view" params={{ view: "overview" }}>
              {t("backToOverview")}
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/">{t("backToHome")}</Link>
          </Button>
        </div>
      </section>
    );
  }
  if (!canAccess(state.role, view))
    return (
      <div role="alert">
        <PageHeading title={t("accessDenied")} />
        <Note warning>
          {isRoleLocked
            ? "Choose a screen available for your signed-in account. Sign out to use a different account."
            : t("ownWorkspace")}
        </Note>
        <div className="row-actions">
          <Go view="overview">{t("backToOverview")}</Go>
        </div>
      </div>
    );
  const renderView = () => {
    switch (view) {
      case "overview":
        return <Dashboard />;
      case "appointments":
        return <AppointmentsView />;
      case "intake":
        return <IntakeView />;
      case "profile":
        return <ProfileView />;
      case "prescriptions":
        return <PrescriptionsView />;
      case "medicines":
        return <MedicinesView />;
      case "followup":
        return <FollowupView />;
      case "consent":
        return <ConsentView />;
      case "family":
        return <FamilyView />;
      case "privacy":
        return <PrivacyView />;
      case "assistant":
        return <AssistantView />;
      case "patients":
        return state.role === "ayurveda" ? <AyurvedaPatientsView /> : <PatientsView />;
      case "brief":
        return state.role === "ayurveda" ? <AyurvedaBriefView /> : <BriefView />;
      case "prescribe":
        return <PrescribeView />;
      case "refills":
        return <RefillsView />;
      case "treatment-requests":
        return <DoctorTreatmentRequestsPanel />;
      case "consultations":
        return <AyurvedaConsultationsView />;
      case "ayurveda-prescribe":
        return <AyurvedaPrescribeView />;
      case "requests":
        return <AyurvedaRequestsView />;
      case "library":
        return <AyurvedaLibraryView />;
      case "cross-system":
        return <CrossSystemView />;
      case "dispensing":
        return <DispensingView />;
      case "partners":
        return <PartnersView />;
      case "calendar":
        return <CalendarView />;
      case "tasks":
        return <TasksView />;
      case "followups":
        return <OverdueView />;
      case "approvals":
        return <ApprovalsView />;
      case "permissions":
        return <PermissionsView />;
      case "evaluation":
        return <EvaluationView />;
      case "reminders":
        return <RemindersView />;
      case "billing":
        return <BillingView />;
      case "audit":
        return <AuditView />;
      case "breaches":
        return <BreachesView />;
      case "register":
        return <RegisterView />;
      case "symptoms":
        return <WalkinSymptomChatView />;
      case "teleconsult":
        return <TeleconsultView />;
      case "consult":
        return <ConsultView />;
      case "hospitals":
        return <HospitalsView />;
      case "research":
        return <WebResearchView />;
      case "support":
        return <SupportView />;
      case "implementation-status":
        return <ImplementationStatusView />;
      default:
        return <ComingSoon />;
    }
  };
  return <CareErrorBoundary resetKey={view}>{renderView()}</CareErrorBoundary>;
}
