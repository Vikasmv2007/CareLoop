import { useCare } from "@/lib/careloop/store";
import { canAccess } from "@/lib/careloop/data";
import { Dashboard } from "./dashboard";
import { PageHeading, Note, ComingSoon } from "./shared";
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
import { RegisterView, TeleconsultView, ConsultView, HospitalsView } from "./walkin-views";
import { EvaluationView } from "./evaluation-view";
import { ImplementationStatusView } from "./implementation-status-view";
export function WorkspaceView({ view }: { view: string }) {
  const { state, t } = useCare();
  if (!canAccess(state.role, view))
    return (
      <>
        <PageHeading title={t("accessDenied")} />
        <Note>{t("ownWorkspace")}</Note>
      </>
    );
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
      return <PatientsView />;
    case "brief":
      return <BriefView />;
    case "prescribe":
      return <PrescribeView />;
    case "refills":
      return <RefillsView />;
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
      return <AssistantView symptom />;
    case "teleconsult":
      return <TeleconsultView />;
    case "consult":
      return <ConsultView />;
    case "hospitals":
      return <HospitalsView />;
    case "implementation-status":
      return <ImplementationStatusView />;
    default:
      return <ComingSoon />;
  }
}
