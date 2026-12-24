<div align="center">

# CareLoop

**Care that stays with you — an end-to-end hospital care-continuity platform connecting visits, intake, prescriptions, adherence, refills, and consent across five roles.**

[![Java](https://img.shields.io/badge/Java-21-007396?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.2.5-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Tests](https://img.shields.io/badge/Vitest-93%20Passing-6E9F18?style=flat-square&logo=vitest&logoColor=white)](#testing--verification)

[Features](#complete-75-feature-matrix-a1j5) · [Architecture](#architecture) · [Quick Start](#quick-start) · [Security & AI Safety](#security-privacy--ai-safety) · [API & Testing](#testing--verification)

</div>

---

## Why CareLoop?

Hospital care rarely fails inside the consultation room — it breaks down **between** visits: unreadable intake histories, missed medication doses, stalled pharmacy refills, unfollowed missed appointments, and fragmented consent.

**CareLoop** bridges the entire outpatient continuity loop for **Allopathy** and **Ayurveda** care teams with strict role boundaries, human-in-the-loop clinical controls, and multilingual accessibility (**English**, **Kannada**, **Hindi**, and **Hinglish**).

> **Clinical & Data Safety Notice:** All patient, clinician, and hospital records included in this repository are **100% synthetic demo data**. CareLoop never auto-diagnoses, never auto-prescribes, and keeps human clinicians in control of every medical decision.

---

## Key Capabilities

- **5 Role-Isolated Workspaces**: Tailored views and strict RBAC allowlists for **Patient**, **Doctor**, **Pharmacist**, **Admin / Reception**, and **Walk-in User**.
- **Pre-Visit Readiness**: Booking with double-booking prevention, waitlist auto-fill on cancellation, 10-question pre-visit intake, safe PDF/JPG report uploads, and QR-style queue token check-in.
- **Clinician Brief & Prescribing**: Source-linked patient brief with explicit faithfulness checks (`0 invented facts`), raw intake access, medical-system isolation (`ALLOPATHY` vs `AYURVEDA`), and deterministic drug interaction warnings (20 seeded pairs + `UNKNOWN` fallback).
- **Adherence, Refills & Pharmacy Handoff**: Daily dose schedule, 2-missed-dose gentle staff/family escalation, active-only refill eligibility, pharmacist stock toggle, doctor re-authorization/dose editing, and partner pharmacy tracking (`Ready`, `Picked up`, `Out for delivery`).
- **Follow-Ups & Coordinator Ops**: 48-hour reminders, missed-visit reason routing (`FEELING_FINE`, `TOO_FAR`, `COST`, `FORGOT`, `UNWELL`), 1-week check-ins (strictly non-promotional), attendance risk + overbooking math (`1 extra slot per 6 at-risk`), and fixed-tariff invoice auditing.
- **Grounded Care Assistant & Interoperability**: Source-cited Q&A, 112 emergency triage, 25-vector prompt-injection guard, DPDP JSON export & erasure, ABDM-ready FHIR R4 Bundle export, and an installable PWA with an offline shell service worker.

---

## Architecture

CareLoop is structured as a full-stack monorepo containing a standalone interactive React/TanStack Start web app and a Spring Boot 3 REST backend.

```mermaid
flowchart LR
    U[Browser / Mobile PWA<br/>EN · KN · HI] --> FE

    subgraph FE[Frontend · /src]
        Router[TanStack Router<br/>Role Allowlists] --> Store[CareProvider & Reducer<br/>Shared Cross-Role State]
        Store --> Views[5 Role Workspaces<br/>shadcn/ui + Tailwind CSS]
        PWA[manifest.webmanifest + sw.js]
    end

    FE -.->|REST /api/v1 + HttpOnly Refresh Cookie| BE

    subgraph BE[Backend · /backend · Java 21 + Spring Boot 3]
        Sec[Spring Security 6<br/>15m JWT · Rate Limiter · Headers] --> Ctrl[Feature Controllers<br/>OpenAPI / RFC 7807]
        Ctrl --> Svc[Service Layer<br/>Ownership · Consent · Brief · RAG]
        Svc --> Repo[Spring Data JPA]
    end

    Repo --> DB[(PostgreSQL 16<br/>Flyway V1–V3)]
    Svc --> StoreFiles[(Safe Upload Dir<br/>Outside Web Root)]
```

### Repository Layout

```text
careloop/
├── docs/
│   └── roadmap.md              # Prototype delivery checklist
├── notebooks/
│   └── careloop_missed_appointment_model.ipynb  # Colab training notebook
├── src/
│   ├── assets/                 # Locally bundled images
│   ├── components/
│   │   ├── careloop/
│   │   │   ├── layout/         # App shell, login screen, workspace router, shared UI helpers
│   │   │   ├── dashboards/     # Patient & staff overview dashboards
│   │   │   ├── views/          # Role views (patient, clinical, admin, walk-in, research, evaluation)
│   │   │   └── motion-ui/      # Hydration-safe motion primitives & controls
│   │   └── ui/                 # Accessible shadcn/ui primitives
│   ├── hooks/                  # Shared React hooks
│   ├── lib/
│   │   └── careloop/
│   │       ├── core/           # Reducer & rules (data.ts), store, theme, downloads, EN/KN/HI i18n
│   │       ├── services/       # API client, browser OCR, explainer, research, evaluation, ML models
│   │       └── handlers/       # Server/dev middleware handlers (TTS, Vision OCR, web research)
│   ├── routes/                 # TanStack Start routes (/, /workspace/$view, /privacy, /implementation-status)
│   └── test/                   # Consolidated Vitest test suites (unit, routing, UI, follow-up verification)
├── public/
│   ├── fonts/                  # Self-hosted Anek fonts (Latin, Kannada, Devanagari)
│   ├── favicon.ico             # App favicon
│   ├── manifest.webmanifest    # Installable PWA manifest
│   └── sw.js                   # Lightweight offline shell service worker
└── backend/
    ├── docker-compose.yml      # Local PostgreSQL 16 container
    ├── pom.xml                 # Java 21, Spring Boot 3.2.5, Flyway, Testcontainers
    ├── postman/                # Ready-to-import CareLoop_API_Collection.json
    └── src/
        ├── main/java/com/careloop/backend/
        │   ├── auth/           # BCrypt-12, 15m JWT, rotating HttpOnly refresh cookies, lockout
        │   ├── user/           # User profile & RBAC endpoints
        │   ├── patient/        # Health profile, ABHA ID, family helper, timeline, DPDP & FHIR export
        │   ├── doctor/         # Doctor directory & Allopathy/Ayurveda isolation
        │   ├── appointment/    # Booking, waitlist, check-in queue, risk & overbooking math
        │   ├── intake/         # 10-question intake, magic-byte file upload, RuleBasedBriefGenerator
        │   ├── prescription/   # System-locked Rx, 20 interaction pairs, explainer, dose schedule & escalation
        │   ├── refill/         # Refill lifecycle, stock toggle, doctor dose edit, partner pharmacies
        │   ├── followup/       # 48h scheduler, missed reasons, 1-week check-in, AI voice check-in
        │   ├── task/           # Escalation task queue for reception & nurses
        │   ├── breach/         # Incident log with 72-hour reporting countdown
        │   ├── consent/        # 5-switch consent center enforced in services
        │   ├── notification/   # Patient notification inbox
        │   ├── audit/          # Insert-only audit trail (actor, role, action, entity, IP, timestamp)
        │   ├── admin/          # KPIs, human approval queue, billing tariff check, health tips, live summary
        │   ├── assistant/      # Grounded RAG Q&A, emergency detection, walk-in triage, 25-vector guard
        │   └── common/         # RateLimitFilter, SecurityConfig, RFC 7807 GlobalExceptionHandler
        ├── main/resources/db/migration/
        │   ├── V1__init_schema.sql
        │   ├── V2__care_continuity_modules.sql
        │   └── V3__missing_features.sql
        └── test/               # JUnit 5 + Testcontainers integration & security test suites
```

---

## Security, Privacy & AI Safety

| Control                         | Implementation                                                                                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Authentication**              | BCrypt (strength 12), 15-minute JWT access tokens, SHA-256 hashed rotating refresh tokens in `HttpOnly; Secure; SameSite=Strict` cookies with reuse revocation (`AuthService`).                              |
| **Brute-Force & Abuse Defense** | Account lockout after 5 consecutive failed logins; sliding-window `RateLimitFilter` returning RFC 7807 `429 application/problem+json`.                                                                       |
| **Anti-IDOR & RBAC**            | `@PreAuthorize` on every endpoint plus service-layer ownership checks (`patient` reads only own records; `doctor` reads only assigned/appointment patients and prescribes only in their own medical system). |
| **5-Switch Consent Center**     | Independent toggles (`reminders`, `recording`, `careTeam`, `pharmacy`, `family`) enforced in services without ever gating basic medical care.                                                                |
| **Immutable Audit Trail**       | Insert-only `audit_logs` recording every create, update, approval, rejection, file upload, export, and AI interaction with timestamp and client IP.                                                          |
| **Hardened File Uploads**       | 5 MB limit, strict PDF/JPG MIME + magic-byte inspection, randomized UUID filenames stored outside the web root (`CARELOOP_UPLOAD_DIR`).                                                                      |
| **AI Trust & Guardrails**       | Zero autonomous diagnosis or prescribing; source citations on every brief/RAG response; human approval queue before outreach; 25-vector prompt-injection & tool-poisoning attack test suite.                 |

---

## Complete 75-Feature Matrix (`A1`–`J5`)

Every requirement from the **CareLoop Prototype Feature List** (`43 P1 + 25 Next + 7 Later = 75 features`) is implemented end-to-end across both the website and backend API:

| Section                           | IDs        | Capabilities Covered                                                                                                                                                                                                                                                                                          | Frontend Views                                                                                            | Backend Modules                                                      |
| --------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **A. Accounts, Roles & Security** | `A1`–`A8`  | Auth & rotating refresh cookies, 5-role RBAC, Allopathy/Ayurveda tags, immutable audit log, 5-switch consent center, DPDP JSON export & deletion, breach log (72h deadline), EN/KN/HI UI                                                                                                                      | `shell.tsx`, `ConsentView`, `PrivacyView`, `AuditView`, `BreachesView`                                    | `auth`, `user`, `consent`, `patient`, `breach`, `audit`              |
| **B. Before the Visit**           | `B1`–`B8`  | Double-booking-safe appointments, reschedule/cancel, editable profile + ABHA ID, queue token check-in + wait estimate, 10-question intake, PDF/JPG upload, waitlist auto-offer                                                                                                                                | `AppointmentsView`, `IntakeView`, `ProfileView`, `CalendarView`                                           | `appointment`, `intake`, `patient`                                   |
| **C. Doctor Tools**               | `C1`–`C8`  | Rule-based brief with source citations, accept/edit/reject + raw answers, system-locked Rx + follow-up, 20-pair + `UNKNOWN` interaction checker, refill review/edit/reject, patient timeline, consent-gated cross-system view                                                                                 | `PatientsView`, `BriefView`, `PrescribeView`, `RefillsView`, `CrossSystemView`                            | `intake`, `prescription`, `patient`, `refill`                        |
| **D. After the Visit (Patient)**  | `D1`–`D11` | Active Rx list, daily dose schedule + SMS/WhatsApp simulator, tap taken/missed, 2-miss escalation, 48h reminder, 5-reason missed-visit flow, 1-week check-in (never offers), refill request (active + refillable only), family helper alerts, health tips (`HT-01`..`HT-04`), Kannada/Hinglish voice check-in | `PrescriptionsView`, `MedicinesView`, `FollowupView`, `FamilyView`                                        | `prescription`, `followup`, `refill`, `patient`, `admin`             |
| **E. Pharmacy**                   | `E1`–`E5`  | Refill queue (validity, qty, warnings), `APPROVE`/`ASK_DOCTOR`/`REJECT` with reason, dispensing status (`READY`/`PICKED_UP`/`DELIVERY`), partner directory & choice, stock availability toggle                                                                                                                | `RefillsView`, `DispensingView`, `PartnersView`, `PrescriptionsView`                                      | `refill`                                                             |
| **F. Admin & Coordinator**        | `F1`–`F8`  | Calendar/walk-in tokens, overdue call list (`FC-01`), missed-visit risk + top reasons, overbooking (`1 per 6 at-risk`), staff tasks, continuity KPIs, live workspace summary, billing tariff check                                                                                                            | `CalendarView`, `OverdueView`, `TasksView`, `StaffDashboard`, `BillingView`                               | `appointment`, `followup`, `task`, `admin`                           |
| **G. Grounded Assistant**         | `G1`–`G5`  | Hospital Q&A with enforced citations, safe refusal (`Please ask staff`), 112 emergency priority, plain-language Rx explainer, English/Hinglish/Kannada chat                                                                                                                                                   | `AssistantView`, `PrescriptionsView`                                                                      | `assistant`, `prescription`                                          |
| **H. Walk-in User**               | `H1`–`H7`  | Mock identity & consent, symptom routing (no diagnosis), teleconsult booking, scripted doctor consult & e-Rx, pharmacy choice, pre-payment & refund policy, nearby hospitals                                                                                                                                  | `RegisterView`, `AssistantView`, `TeleconsultView`, `ConsultView`, `HospitalsView`                        | `assistant`, `appointment`, `refill`                                 |
| **I. AI, Trust & Safety**         | `I1`–`I10` | Missed-visit scoring, RAG citations, interaction severity tiers, brief faithfulness checks, human approval queue, reviewer trust labels, MCP permission matrix, photo confirmation report, AI call disclosure, 25-vector attack suite                                                                         | `BriefView`, `ApprovalsView`, `PermissionsView`, `FollowupView`, `PrescriptionsView`                      | `intake`, `assistant`, `admin`, `FeatureCompletenessAndSecurityTest` |
| **J. Data & Platform**            | `J1`–`J5`  | Synthetic demo data, notification center, isolated `CARE` vs `MARKETING` simulator, ABDM-ready FHIR R4 Bundle export, installable PWA + offline shell                                                                                                                                                         | `CareProvider`, `shell.tsx`, `RemindersView`, `PrivacyView`, `AuditView`, `manifest.webmanifest`, `sw.js` | `notification`, `admin`, `patient`                                   |

---

## Quick Start

### Prerequisites

- **Frontend**: [Node.js 20+](https://nodejs.org/) and `npm`
- **Backend** _(optional if running the standalone frontend demo)_: **Java 21** (Temurin / OpenJDK), **Maven 3.9+**, and **Docker Desktop** (for PostgreSQL 16 & Testcontainers)

### 1. Start the Frontend (`http://localhost:3000`)

From the repository root:

```bash
npm install
npm run dev
```

Open **`http://localhost:3000`** and switch freely between the five demo roles (**Patient**, **Doctor**, **Pharmacist**, **Admin / Reception**, **Walk-in User**) using the workspace switcher in the header.

### 2. Start the Backend & PostgreSQL (`http://localhost:8080`)

Ensure **Docker Desktop** is running first, then start PostgreSQL and Spring Boot with the `dev` profile:

<details>
<summary><strong>macOS / Linux</strong></summary>

```bash
cd backend
docker compose up -d
mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

</details>

<details>
<summary><strong>Windows PowerShell</strong></summary>

```powershell
cd backend
docker compose up -d
mvn spring-boot:run "-Dspring-boot.run.profiles=dev"
```

</details>

- **Interactive API Docs (Swagger UI)**: `http://localhost:8080/swagger-ui.html`
- **Postman Collection**: `backend/postman/CareLoop_API_Collection.json`

### 3. Production Configuration (`prod` profile)

When deploying with `SPRING_PROFILES_ACTIVE=prod`, supply secrets exclusively via environment variables:

| Variable                 | Description                                             | Example                                       |
| ------------------------ | ------------------------------------------------------- | --------------------------------------------- |
| `DB_URL`                 | PostgreSQL JDBC connection string                       | `jdbc:postgresql://db.internal:5432/careloop` |
| `DB_USER`                | Database username                                       | `careloop_app`                                |
| `DB_PASSWORD`            | Database password                                       | _(secret)_                                    |
| `JWT_SECRET`             | Minimum 256-bit signing key                             | _(secret)_                                    |
| `CARELOOP_UPLOAD_DIR`    | Directory outside the web root for intake PDF/JPG files | `/var/careloop/uploads`                       |
| `ALLOWED_ORIGINS`        | Frontend origin allowed for CORS & cookie CSRF checks   | `https://app.careloop.example`                |
| `CARELOOP_COOKIE_SECURE` | Enforce `Secure` flag on refresh cookies                | `true`                                        |

---

## Testing & Verification

### Frontend Unit, Routing, Lint & Build Checks

```bash
npm test          # Runs 93 Vitest tests across 5 suites in src/test/
npm run lint      # Runs ESLint across all TypeScript/React modules
npm run build     # Compiles the production Vite + TanStack Start bundle
```

### Backend Integration & Security Suite

Requires Docker running locally for Testcontainers PostgreSQL:

```bash
cd backend
mvn test          # Runs CareContinuityIntegrationTest & FeatureCompletenessAndSecurityTest
```

---

## Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/your-change`).
2. Keep frontend domain state browser-safe in `src/lib/careloop/core/data.ts`, maintain strict `/workspace/$view` role allowlists, and update `src/lib/careloop/core/translations.ts` for any new UI copy.
3. Add or update unit/integration tests (`src/test/` and `backend/src/test/...`) before opening a pull request.
4. Run `npm run format`, `npm test`, `npm run lint`, and `npm run build` before committing.

---

<div align="center">
  <sub>Built for safer, connected outpatient care · All demo identities and medical records are fictional.</sub>
</div>
