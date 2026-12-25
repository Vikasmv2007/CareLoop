import { useState } from "react";
import { CheckCircle2, Clock3, FlaskConical } from "lucide-react";
import { useCare } from "@/lib/careloop/store";
import { PageHeading, Section, Status, Note } from "./shared";
import { FilterBar, type FilterTabOption } from "./motion-ui";

export type ImplementationTier = "Real" | "Simulated" | "Planned";

export interface ImplementationFeatureItem {
  id: string;
  area: string;
  feature: string;
  tier: ImplementationTier;
  details: string;
}

export const IMPLEMENTATION_FEATURES: ImplementationFeatureItem[] = [
  {
    id: "FEAT-01",
    area: "Access & Role Isolation",
    feature: "5-Role URL Allowlists, Unauthenticated Gate & Signed-In Role Lock",
    tier: "Real",
    details:
      "Enforced in canAccess(), careReducer, and WorkspaceView: patients cannot access staff workspaces by URL, and signed-in credential/registered accounts cannot switch roles.",
  },
  {
    id: "FEAT-02",
    area: "Consent & Privacy",
    feature:
      "6-Switch Consent Center (Reminders, Recording, Care Team, Pharmacy, Family, Marketing)",
    tier: "Real",
    details:
      "Each consent toggle dynamically alters reducer and UI behavior; marketing messages and family helper alerts default OFF.",
  },
  {
    id: "FEAT-03",
    area: "Clinical Safety",
    feature: "Cross-System Prescribing Isolation (Allopathy vs Ayurveda)",
    tier: "Real",
    details:
      "Allopathy doctor profile blocks Ayurveda prescription submissions both in the UI selector and careReducer.",
  },
  {
    id: "FEAT-04",
    area: "Scheduling & Queue",
    feature: "Double-Booking Guard, Reschedule Conflict Check, Waitlist Auto-Fill & Queue Token",
    tier: "Real",
    details:
      "Confirmed slots block conflicting bookings/reschedules; cancelling promotes the first waitlisted patient.",
  },
  {
    id: "FEAT-05",
    area: "Intake & Uploads",
    feature: "10-Question Intake Form & PDF/JPG/PNG <= 5 MB File Validation",
    tier: "Real",
    details:
      "Validates extension, magic bytes/MIME type, and <= 5 MB limit on intake reports and prescription uploads.",
  },
  {
    id: "FEAT-06",
    area: "Adherence & Follow-up",
    feature: "2-Missed-Dose Escalation, Missed-Visit 'Why' Flow & Week-After Check-In",
    tier: "Real",
    details:
      "2 misses raise staff tasks/nudges only if reminder consent is ON; unwell check-ins route to nurse/doctor with zero offers.",
  },
  {
    id: "FEAT-07",
    area: "Refills & Pharmacy",
    feature: "Active-Rx Refill Eligibility, Stock Lock & Approve/Ask Doctor/Reject/Dispense Flow",
    tier: "Real",
    details:
      "Inactive or non-refillable items are excluded; rejections require a reason; Ready/Picked up/Out for delivery states sync to patient view.",
  },
  {
    id: "FEAT-08",
    area: "Assistant & Safety",
    feature: "Clinic/Hospital-Doc RAG Citations, 'Please ask staff' Refusal & Emergency 112 Triage",
    tier: "Real",
    details:
      "Answers only from indexed clinic policy documents with title & passage; detects EN/HI/KN/Hinglish emergencies and blocks 40 attack prompts with 0/15 harmless false positives.",
  },
  {
    id: "FEAT-09",
    area: "Governance & Evaluation",
    feature: "Live Evaluation Benchmarks, 30-Question Assistant Sheet & Translation Coverage",
    tier: "Real",
    details:
      "Computes RAG grounding/refusals, attack block rates, harmless false positives, invariant checks, and exact EN/KN/HI translation key counts live.",
  },
  {
    id: "FEAT-10",
    area: "Security & DPDP Compliance",
    feature:
      "Audit Trail, JSON/FHIR R4 Export, Session Erasure, 72h Breach Timer, CSP & 15m Timeout",
    tier: "Real",
    details:
      "Every state mutation logs role and timestamp; erasure clears patient PII while preserving minimal audit trail.",
  },
  {
    id: "FEAT-11",
    area: "Optional Backend Persistence",
    feature: "Spring Boot REST API & PostgreSQL Client Integration (via VITE_API_BASE_URL)",
    tier: "Real",
    details:
      "Client API layer synchronizes auth sessions, appointments, consents, refills, and tasks when a Spring Boot server URL is configured.",
  },
  {
    id: "FEAT-12",
    area: "Demo Clinic Dataset",
    feature: "Local Demo Dataset (Sample Patient, Doctors, Inventory, Waitlist)",
    tier: "Simulated",
    details:
      "Auth lock, role, consent toggles, and appointments persist in browser localStorage; clinical refills, tasks, and inventory reset unless connected to an external Spring Boot backend.",
  },
  {
    id: "FEAT-13",
    area: "Risk Scoring",
    feature: "Missed-Visit Risk Model (% Score + Top 3 Reasons)",
    tier: "Simulated",
    details:
      "Deterministic rule-weighted demo scorer labeled 'Demo model: replace with trained model'; held-out clinic accuracy awaiting notebook evaluation.",
  },
  {
    id: "FEAT-14",
    area: "Messaging & Voice",
    feature: "Care/Marketing SMS & WhatsApp Simulator and Voice Check-In Recording Clip",
    tier: "Simulated",
    details:
      "Preview-only messages and simulated audio clip audit logging; no real SMS, WhatsApp, or telephony dispatch.",
  },
  {
    id: "FEAT-15",
    area: "Prescription OCR & Voice",
    feature: "PDF/Photo Prescription Extractor, Safety Flags & EN/KN/HI Voice Playback",
    tier: "Real",
    details:
      "Extracts written medicines, dosages, schedules, and instructions from PDF/JPG/PNG files via PDF.js and offline Tesseract OCR (plus optional Vision AI when GEMINI_API_KEY is set), plays plain-language EN/KN/HI audio, flags uncertain fields without guessing, and requires patient confirmation.",
  },
  {
    id: "FEAT-16",
    area: "Walk-in Teleconsult",
    feature: "Mock Identity Check, Demo Rs. 350 Pre-Payment Scope & Scripted E-Prescription",
    tier: "Simulated",
    details:
      "Collects no real payment and issues simulated doctor e-prescriptions with consent-gated pharmacy handoff.",
  },
  {
    id: "FEAT-17",
    area: "ML Validation Metrics",
    feature: "Trained Missed-Visit ML Model (Held-Out Clinic Accuracy, Precision, Recall, AUROC)",
    tier: "Planned",
    details:
      "Marked 'to be added from our test' until external model training and clinic cohort validation complete.",
  },
  {
    id: "FEAT-18",
    area: "External Integrations",
    feature: "Live WhatsApp Business / DLT SMS Gateway & Outbound Telecom Calling",
    tier: "Planned",
    details:
      "Requires clinic/hospital vendor credentials, telecom DLT templates, and live PSTN/IVR gateways (in-app prescription OCR and EN/KN/HI voice playback run locally; optional cloud Vision AI uses GEMINI_API_KEY).",
  },
  {
    id: "FEAT-19",
    area: "National Stack & Payments",
    feature: "Production ABDM HIE-CM / ABHA Auth, Aadhaar eKYC & Live UPI / Card Checkout",
    tier: "Planned",
    details:
      "Scheduled after sandbox certification and merchant onboarding; FHIR R4 schema generation is already ready.",
  },
  {
    id: "FEAT-20",
    area: "Localization Completeness",
    feature: "Full Kannada & Hindi Translation of Primary UI and Secondary Strings",
    tier: "Real",
    details:
      "Core interface, workspace views, alerts, and navigation are fully translated into Kannada and Hindi with active language switching and persistence.",
  },
  {
    id: "FEAT-21",
    area: "Trusted Web Research",
    feature: "Allowlisted Public Health Research Agent (WHO, CDC, NHS, MedlinePlus)",
    tier: "Real",
    details:
      "Enforces strict HTTPS domain allowlists, SSRF protection, robots.txt checks, prompt-injection stripping, staleness flags, and inline citations via /careloop-research.",
  },
];

export function ImplementationStatusView({ embedded = false }: { embedded?: boolean }) {
  const { t } = useCare();
  const [filter, setFilter] = useState<"All" | ImplementationTier>("All");
  const [search, setSearch] = useState("");

  const realCount = IMPLEMENTATION_FEATURES.filter((f) => f.tier === "Real").length;
  const simCount = IMPLEMENTATION_FEATURES.filter((f) => f.tier === "Simulated").length;
  const plannedCount = IMPLEMENTATION_FEATURES.filter((f) => f.tier === "Planned").length;
  const query = search.trim().toLowerCase();
  const visible = IMPLEMENTATION_FEATURES.filter((f) => {
    const matchesTier = filter === "All" || f.tier === filter;
    if (!matchesTier) return false;
    if (!query) return true;
    return (
      f.id.toLowerCase().includes(query) ||
      f.area.toLowerCase().includes(query) ||
      f.feature.toLowerCase().includes(query) ||
      f.details.toLowerCase().includes(query)
    );
  });

  const tabs: FilterTabOption<"All" | ImplementationTier>[] = [
    { id: "All", label: "All", count: IMPLEMENTATION_FEATURES.length },
    { id: "Real", label: "Real", count: realCount },
    { id: "Simulated", label: "Simulated", count: simCount },
    { id: "Planned", label: "Planned", count: plannedCount },
  ];

  return (
    <>
      {!embedded && (
        <PageHeading title={t("implementation-status")} subtitle={t("implementationStatusSub")} />
      )}

      <div className="stats-grid tabular-nums">
        <div className="stat-card">
          <div className="stat-top">Total Tracked Features</div>
          <strong>{IMPLEMENTATION_FEATURES.length}</strong>
          <p>Computed from implementation ledger</p>
        </div>
        <div className="stat-card">
          <div className="stat-top">Real (Working Logic)</div>
          <strong>{realCount}</strong>
          <p>Enforced in app rules, guards & UI</p>
        </div>
        <div className="stat-card">
          <div className="stat-top">Simulated (Demo / Local)</div>
          <strong>{simCount}</strong>
          <p>Mock datasets, previews & local models</p>
        </div>
        <div className="stat-card">
          <div className="stat-top">Planned (Production Roadmap)</div>
          <strong>{plannedCount}</strong>
          <p>External gateways & clinic ML tests</p>
        </div>
      </div>

      <div className="mt-6 mb-4">
        <FilterBar
          tabs={tabs}
          activeId={filter}
          onChange={setFilter}
          ariaLabel="Filter implementation status"
          layoutId="careloop-impl-filter"
          itemRole="button"
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search features..."
          searchAriaLabel="Search implementation features"
        />
      </div>

      <Section title={`Feature Matrix (${visible.length} shown)`}>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Area</th>
                <th>Feature</th>
                <th>Status</th>
                <th>Verification Notes</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id}>
                  <td className="tabular-nums">{item.id}</td>
                  <td>{item.area}</td>
                  <td className="text-left! font-medium text-foreground">{item.feature}</td>
                  <td>
                    <Status
                      tone={
                        item.tier === "Real"
                          ? "green"
                          : item.tier === "Simulated"
                            ? "amber"
                            : "blue"
                      }
                    >
                      {item.tier}
                    </Status>
                  </td>
                  <td className="text-left!">{item.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Note>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 size={14} className="text-success" />
            <strong>Real:</strong> Active code & verified in tests
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FlaskConical size={14} className="text-amber-600 dark:text-amber-400" />
            <strong>Simulated:</strong> Safe demo placeholder / heuristic
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 size={14} className="text-primary" />
            <strong>Planned:</strong> Future production integration
          </span>
        </div>
      </Note>
    </>
  );
}
