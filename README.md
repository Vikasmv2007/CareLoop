<div align="center">

# CareLoop

**Care that stays with you — an end-to-end hospital care-continuity platform connecting visits, intake, prescriptions, adherence, refills, Ayurveda referrals, and consent across six roles.**

[![Java](https://img.shields.io/badge/Java-21-007396?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.2.5-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Tests](https://img.shields.io/badge/Tests-98%20Vitest%20%2B%2017%20Unit-6E9F18?style=flat-square&logo=vitest&logoColor=white)](#testing--verification)

[Features](#complete-75-feature-matrix-a1j5) · [Architecture](#architecture) · [Quick Start](#quick-start) · [Security & AI Safety](#security-privacy--ai-safety) · [API & Testing](#testing--verification)

</div>

---

## Why CareLoop?

Hospital care rarely fails inside the consultation room — it breaks down **between** visits: unreadable intake histories, missed medication doses, stalled pharmacy refills, unfollowed missed appointments, and fragmented consent.

**CareLoop** bridges the entire outpatient continuity loop for **Allopathy** and **Ayurveda** care teams with strict role boundaries, human-in-the-loop clinical controls, and multilingual accessibility (**English**, **Kannada**, **Hindi**, and **Hinglish**).

> **Clinical & Data Safety Notice:** All patient, clinician, and hospital records included in this repository are **100% synthetic demo data**. CareLoop never auto-diagnoses, never auto-prescribes, and keeps human clinicians in control of every medical decision.

---

## Key Capabilities

- **6 Role-Isolated Workspaces**: Tailored views and strict RBAC allowlists for **Patient**, **Doctor (Allopathy)**, **Ayurvedic Practitioner**, **Pharmacist**, **Admin / Reception**, and **Walk-in User**.
- **Pre-Visit Readiness**: Booking with double-booking prevention, past-date validation, waitlist auto-fill on cancellation, 10-question pre-visit intake, safe PDF/JPG report uploads, and QR-style queue token check-in.
- **Clinician Brief & Digital Prescribing**: Dynamic doctor profiles (qualifications & registration numbers), structured **AI Doctor Brief** (`clinical-brief.ts`) with risk flags and honest missing-data reporting, printable/downloadable HTML digital prescriptions (`prescription-document.tsx`), medical-system isolation (`Allopathy` vs `Ayurveda`), and deterministic drug interaction warnings (20 seeded pairs + `UNKNOWN` fallback).
- **Ayurvedic Care & Referral Workflow**: Dedicated **Ayurvedic Practitioner** portal with patients, consultations, Ayurvedic prescribing, an **11-topic evidence-aware Ayurveda Library** across 5 categories, and patient **Treatment Preference Requests** routed through doctor approval without replacing existing modern prescriptions.
- **Prescription Explainer & OCR Pipeline**: Upload PDF, JPG, or PNG prescriptions for plain-language explanations and audio playback (`/careloop-tts` proxying Google Translate TTS with browser speech fallback), backed by server-side **Gemini Vision OCR** (`/careloop-vision-ocr`, using `GEMINI_API_KEY`) with adaptive browser OCR fallback (`pdfjs-dist` + `tesseract.js`) that flags unreadable inputs instead of inventing dosages.
- **Adherence, Refills & Pharmacy Handoff**: Personalized daily dose schedules with Undo support, SMS/WhatsApp reminder previews, 2-missed-dose gentle staff/family escalation, active-only refill eligibility, pharmacist stock toggle, doctor re-authorization/dose editing, and partner pharmacy tracking (`Ready`, `Picked up`, `Out for delivery`).
- **Follow-Ups, Support & Coordinator Ops**: 48-hour reminders, missed-visit reason routing (`feeling fine`, `too far`, `cost`, `forgot`, `unwell`), 1-week check-ins (strictly non-promotional), integrated **Get Support** ticketing with searchable FAQs and Admin replies across all roles, attendance risk + overbooking math (`1 extra slot per 6 at-risk`), and fixed-tariff invoice auditing.
- **Live Trusted Health Research (Clinicians & Staff)**: Restricted in the frontend UI to **Doctor**, **Ayurvedic Practitioner**, **Admin / Reception**, and **Pharmacist** (not exposed in the Patient portal; note that the backend `/api/v1/research` `@PreAuthorize` rule currently also includes `PATIENT`), fetching live citations from **PubMed** (NCBI E-Utilities) and **NIH MedlinePlus** (`/careloop-research`) on the web server, with strict HTTPS allowlists, `robots.txt` checks, SSRF protection, staleness flags, and prompt-injection stripping in the Spring Boot crawler.
- **Walk-in Triage & Nearby Hospital Locator**: Rule-based multilingual symptom routing (`14` department rules across `EN`, `KN`, `HI`, and `Hinglish` emergency matching) with `112` emergency detection, prompt-injection defense, multi-turn follow-ups, and live **OpenStreetMap Nominatim** hospital/clinic lookup (`/careloop-nearby-hospitals`) sorted nearest-first with directions links.
- **Grounded Care Assistant & Interoperability**: Source-cited Q&A, `112` emergency triage, `25` prompt-injection attack vectors (`+ 15` unseen frontend vectors), **6-switch Consent Center** on frontend (`5` persisted columns in backend DB), DPDP JSON export & erasure, ABDM-ready FHIR R4 Bundle export, local account credential/sign-up persistence, and an installable PWA with an offline shell service worker.

---

## Architecture

CareLoop is structured as a full-stack monorepo containing a standalone interactive React/TanStack Start web app (with lightweight server/dev proxy handlers) and a Spring Boot 3 REST backend.

```mermaid
flowchart LR
    U[Browser / Mobile PWA<br/>EN · KN · HI] --> FE

    subgraph FE[Frontend · /src]
        Router[TanStack Router<br/>6-Role Allowlists] --> Store[CareProvider & Reducer<br/>Shared Cross-Role State]
        Store --> Views[6 Role Workspaces<br/>shadcn/ui + Tailwind CSS]
        PWA[manifest.webmanifest + sw.js]
    end

    FE --> Proxy[Server / Dev Handlers<br/>/careloop-vision-ocr · /careloop-tts<br/>/careloop-research · /careloop-nearby-hospitals]
    FE -.->|Optional REST /api/v1 + HttpOnly Refresh Cookie| BE

    subgraph BE[Backend · /backend · Java 21 + Spring Boot 3]
        Sec[Spring Security 6<br/>15m JWT · Rate Limiter · Headers] --> Ctrl[Feature Controllers<br/>OpenAPI / RFC 7807]
        Ctrl --> Svc[Service Layer<br/>Ownership · Consent · Brief · RAG]
        Svc --> Repo[Spring Data JPA]
    end

    Repo --> DB[(PostgreSQL 16<br/>Flyway V1–V4)]
    Svc --> StoreFiles[(Safe Upload Dir<br/>Outside Web Root)]
```

### Frontend vs. Backend Scope Parity

Because the standalone web prototype has evolved faster than the PostgreSQL migrations, keep the following verified differences in mind for technical reporting:

| Area                               | Frontend (`/src`)                                                                                                                                                                                                                            | Spring Boot Backend (`/backend`)                                                                                                                        |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Roles**                          | **6 roles** (`patient`, `doctor`, `ayurveda`, `pharmacist`, `admin`, `walkin`) in `src/lib/careloop/data.ts`                                                                                                                                 | **5 seeded roles** (`PATIENT`, `DOCTOR`, `PHARMACIST`, `ADMIN`, `WALK_IN`) in `V2__care_continuity_modules.sql` (`ayurveda` is currently frontend-only) |
| **Consent Switches**               | **6 switches** (`reminders`, `recording`, `careTeam`, `pharmacy`, `family`, `marketing`)                                                                                                                                                     | **5 DB columns** in `consents` (`V1__init_schema.sql`; no `marketing` column)                                                                           |
| **Trusted Health Research Access** | Restricted to `doctor`, `ayurveda`, `admin`, and `pharmacist` in `roleViews` (hidden from `patient`)                                                                                                                                         | `WebResearchController` (`/api/v1/research`) currently authorizes `DOCTOR`, `ADMIN`, `PHARMACIST`, and `PATIENT`                                        |
| **Persistence of New Modules**     | Browser `localStorage` (`src/lib/careloop/clinical-records.ts`) persists custom doctors, patient clinical records, printable/downloadable digital Rx, Ayurveda referrals & consultations, treatment preference requests, and support tickets | Not yet migrated into Flyway `V1`–`V4` tables                                                                                                           |
| **AI & TTS Model Targets**         | `/careloop-vision-ocr` hardcodes `gemini-helium`; `/careloop-tts` proxies Google Translate TTS (no `GEMINI_API_KEY` required); `/careloop-research` calls PubMed & MedlinePlus directly                                                      | Configurable via `CARELOOP_AI_MODEL` (default `gemini-2.5-flash`) and `CARELOOP_TTS_MODEL` (default `gemini-2.5-flash-preview-tts`)                     |

### Repository Layout

```text
careloop/
├── roadmap.md                  # Prototype delivery checklist
├── notebooks/
│   └── careloop_missed_appointment_model.ipynb  # Colab training notebook
├── src/
│   ├── server.ts               # SSR wrapper + /careloop-* API handlers
│   ├── assets/                 # Locally bundled images
│   ├── components/
│   │   ├── careloop/
│   │   │   ├── shell.tsx, login-screen.tsx, workspace.tsx, shared.tsx
│   │   │   ├── dashboard.tsx, staff-dashboard.tsx
│   │   │   ├── patient-views.tsx, clinical-views.tsx, admin-views.tsx
│   │   │   ├── ayurveda-views.tsx, treatment-requests-panel.tsx
│   │   │   ├── prescription-document.tsx, prescription-explainer-panel.tsx
│   │   │   ├── walkin-views.tsx, web-research-view.tsx, support-view.tsx
│   │   │   ├── evaluation-view.tsx, implementation-status-view.tsx
│   │   │   └── motion-ui/      # Hydration-safe motion primitives & controls
│   │   └── ui/                 # Accessible shadcn/ui primitives
│   ├── hooks/                  # Shared React hooks
│   ├── lib/
│   │   └── careloop/
│   │       ├── data.ts, store.tsx, theme.ts, download.ts, translations.ts
│   │       ├── clinical-records.ts, clinical-brief.ts, ayurveda-library.ts
│   │       ├── api.ts, evaluation.ts, models.ts
│   │       ├── browser-ocr.ts, prescription-explainer.ts, vision-ocr-handler.ts, tts-handler.ts
│   │       ├── web-research.ts, web-research-handler.ts
│   │       ├── walkin-symptom-triage.ts, nearby-hospitals.ts, nearby-hospitals-handler.ts
│   │       └── *.test.ts       # Unit tests (Vitest data.test.ts + Node test runner suites)
│   ├── routes/                 # TanStack Start routes (/, /workspace/$view, /privacy, /implementation-status)
│   └── test/                   # Vitest suites (routing, UI flows, follow-up, prescription & research)
├── public/
│   ├── fonts/                  # Self-hosted Anek fonts (Latin, Kannada, Devanagari)
│   ├── careloop-demo-prescription.pdf
│   ├── favicon.ico             # App favicon
│   ├── manifest.webmanifest    # Installable PWA manifest
│   ├── robots.txt & sitemap.xml
│   └── sw.js                   # Lightweight offline shell service worker
└── backend/
    ├── docker-compose.yml      # Local PostgreSQL 16-alpine container
    ├── pom.xml                 # Java 21, Spring Boot 3.2.5, jjwt 0.12.5, PDFBox 3.0.3, jsoup 1.18.3, Flyway, Testcontainers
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
        │   ├── followup/       # 48h scheduler, missed reasons, 1-week check-in, follow-up status
        │   ├── task/           # Escalation task queue for reception & nurses
        │   ├── breach/         # Incident log with 72-hour reporting countdown
        │   ├── consent/        # Consent center enforced in services
        │   ├── notification/   # Patient notification inbox
        │   ├── research/       # Controlled web research API & history
        │   ├── audit/          # Insert-only audit trail (actor, role, action, entity, IP, timestamp)
        │   ├── admin/          # KPIs, human approval queue, billing tariff check, health tips, live summary
        │   ├── assistant/      # Grounded RAG Q&A, emergency detection, walk-in triage, 25-vector guard
        │   └── common/         # RateLimitFilter, SecurityConfig, RFC 7807 GlobalExceptionHandler
        ├── main/resources/db/migration/
        │   ├── V1__init_schema.sql
        │   ├── V2__care_continuity_modules.sql
        │   ├── V3__missing_features.sql
        │   └── V4__prescription_explainer_and_web_research.sql
        └── test/               # JUnit 5 + Testcontainers integration & security test suites
```

---

## Security, Privacy & AI Safety

| Control                         | Implementation                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Authentication**              | Backend: `BCryptPasswordEncoder(12)`, 15-minute JWT access tokens (`jwt.expirationMs: 900000`), SHA-256 hashed rotating refresh tokens in `HttpOnly; SameSite=Strict` cookies (`Secure` via `CARELOOP_COOKIE_SECURE`) with reuse revocation (`AuthService`). Frontend local sign-in enforces 12–128 char strong passwords (with uppercase, lowercase, number, and symbol) and accepts Hospital IDs or staff emails. |
| **Brute-Force & Abuse Defense** | Account lockout after `5` consecutive failed logins (backend `AuthService`; frontend `login-screen.tsx` applies a 30-second client lockout via `LOCKOUT_DURATION_MS = 30_000`); sliding-window `RateLimitFilter` returning RFC 7807 `429 application/problem+json`.                                                                                                                                                 |
| **Anti-IDOR & RBAC**            | `@PreAuthorize` on backend endpoints plus service-layer ownership checks (`patient` reads only own records; doctors prescribe only in their own medical system). Frontend `roleViews` enforces strict workspace allowlists and hides `research` from `patient` (note: backend `/api/v1/research` `@PreAuthorize` still includes `PATIENT`).                                                                         |
| **Consent Center**              | Independent toggles enforced in services without ever gating basic medical care: **6 switches** on the frontend (`reminders`, `recording`, `careTeam`, `pharmacy`, `family`, `marketing`) and **5 persisted columns** in the backend `consents` table (no `marketing` column).                                                                                                                                      |
| **Immutable Audit Trail**       | Insert-only `audit_logs` recording every create, update, approval, rejection, file upload, export, and AI interaction with timestamp and client IP.                                                                                                                                                                                                                                                                 |
| **Hardened File Uploads**       | 5 MB limit, strict MIME + magic-byte inspection (`PDF`/`JPG` for intake reports; `PDF`/`JPG`/`PNG` for prescription explainer uploads), randomized UUID filenames stored outside the web root (`CARELOOP_UPLOAD_DIR`).                                                                                                                                                                                              |
| **Server-Side Proxy Endpoints** | `GEMINI_API_KEY` stays strictly server-side behind `/careloop-vision-ocr` (and optional paraphrasing notice in `/careloop-research`). `/careloop-tts` proxies Google Translate TTS without needing `GEMINI_API_KEY`, and `/careloop-nearby-hospitals` queries OpenStreetMap Nominatim.                                                                                                                              |
| **AI Trust & Guardrails**       | Zero autonomous diagnosis or prescribing; source citations on every brief/RAG/research response; honest low-confidence OCR fallback; human approval queue before outreach; `25` backend & frontend prompt-injection/tool-poisoning attack vectors (`+ 15` unseen frontend vectors).                                                                                                                                 |

---

## Complete 75-Feature Matrix (`A1`–`J5`)

Every requirement from the **CareLoop Prototype Feature List** (`43 P1 + 25 Next + 7 Later = 75 features`) plus subsequent clinical, Ayurveda, OCR, research, and support upgrades are implemented across the website and backend API:

| Section                              | IDs        | Capabilities Covered                                                                                                                                                                                                                                                                                                                                                | Frontend Views                                                                                                                       | Backend Modules                                                      |
| ------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| **A. Accounts, Roles & Security**    | `A1`–`A8`  | Auth & rotating refresh cookies, 6-role frontend RBAC (5 seeded backend DB roles), Allopathy/Ayurveda tags, immutable audit log, 6-switch consent center (5 DB columns), DPDP JSON export & deletion, breach log (72h deadline), EN/KN/HI UI, local account names & Sign out                                                                                        | `shell.tsx`, `login-screen.tsx`, `ConsentView`, `PrivacyView`, `AuditView`, `BreachesView`                                           | `auth`, `user`, `consent`, `patient`, `breach`, `audit`              |
| **B. Before the Visit**              | `B1`–`B8`  | Double-booking-safe appointments (past-date blocked), reschedule/cancel, editable profile + ABHA ID, queue token check-in + wait estimate, 10-question intake, PDF/JPG upload, waitlist auto-offer                                                                                                                                                                  | `AppointmentsView`, `IntakeView`, `ProfileView`, `CalendarView`                                                                      | `appointment`, `intake`, `patient`                                   |
| **C. Doctor & Ayurveda Tools**       | `C1`–`C8`  | Structured AI Doctor Brief with risk flags & source citations, accept/edit/reject + raw answers, system-locked digital Rx (printable/downloadable HTML), 20-pair + `UNKNOWN` interaction checker, refill review/edit/reject, patient timeline, consent-gated cross-system view, Ayurveda consultations/library/referrals (`localStorage`)                           | `PatientsView`, `BriefView`, `PrescribeView`, `RefillsView`, `CrossSystemView`, `ayurveda-views.tsx`, `DoctorTreatmentRequestsPanel` | `intake`, `prescription`, `patient`, `refill`, `doctor`              |
| **D. After the Visit (Patient)**     | `D1`–`D11` | Active & digital Rx list, Treatment Preference Requests (Ayurveda, `localStorage`), Vision AI + OCR prescription explainer & TTS, daily dose schedule + Undo + personalized SMS/WhatsApp preview, 2-miss escalation, 48h reminder, 5-reason missed-visit flow, 1-week check-in (never offers), refill request, family helper alerts, health tips (`HT-01`..`HT-04`) | `PrescriptionsView`, `PrescriptionExplainerPanel`, `MedicinesView`, `FollowupView`, `FamilyView`                                     | `prescription`, `followup`, `refill`, `patient`, `admin`             |
| **E. Pharmacy**                      | `E1`–`E5`  | Refill queue (validity, qty, warnings), `APPROVE`/`ASK_DOCTOR`/`REJECT` with reason, dispensing status (`READY`/`PICKED_UP`/`DELIVERY`), partner directory & choice, stock availability toggle                                                                                                                                                                      | `RefillsView`, `DispensingView`, `PartnersView`, `PrescriptionsView`                                                                 | `refill`                                                             |
| **F. Admin & Coordinator**           | `F1`–`F8`  | Calendar/walk-in tokens, overdue call list (`FC-01`), missed-visit risk + top reasons, overbooking (`1 per 6 at-risk`), staff tasks, continuity KPIs, live workspace summary, billing tariff check, **Support ticket queue & replies (`localStorage`)**                                                                                                             | `CalendarView`, `OverdueView`, `TasksView`, `StaffDashboard`, `BillingView`, `SupportView`                                           | `appointment`, `followup`, `task`, `admin`                           |
| **G. Grounded Assistant & Research** | `G1`–`G5`  | Hospital Q&A with enforced citations, safe refusal (`Please ask staff`), 112 emergency priority, plain-language Rx explainer, English/Hinglish/Kannada chat, **live PubMed & MedlinePlus Trusted Health Research** (hidden from Patient in frontend UI)                                                                                                             | `AssistantView`, `PrescriptionsView`, `WebResearchView`                                                                              | `assistant`, `prescription`, `research`                              |
| **H. Walk-in User**                  | `H1`–`H7`  | Mock identity & consent, multilingual rule-based symptom triage (no diagnosis, multi-turn follow-ups), teleconsult booking, scripted doctor consult & e-Rx, pharmacy choice, pre-payment & refund policy, **live OpenStreetMap nearby hospitals**                                                                                                                   | `RegisterView`, `WalkinSymptomChatView`, `TeleconsultView`, `ConsultView`, `HospitalsView`                                           | `assistant`, `appointment`, `refill`                                 |
| **I. AI, Trust & Safety**            | `I1`–`I10` | Missed-visit scoring, RAG citations, interaction severity tiers, brief faithfulness checks, human approval queue, reviewer trust labels, MCP permission matrix, photo confirmation report, 25-vector attack suite (`+ 15` unseen frontend vectors), evaluation metrics dashboard                                                                                    | `BriefView`, `ApprovalsView`, `PermissionsView`, `EvaluationView`, `PrescriptionsView`                                               | `intake`, `assistant`, `admin`, `FeatureCompletenessAndSecurityTest` |
| **J. Data & Platform**               | `J1`–`J5`  | Synthetic demo data + persisted `localStorage` clinical records, notification center, isolated `CARE` vs `MARKETING` simulator, ABDM-ready FHIR R4 Bundle export, **Get Support** FAQs & ticketing (`localStorage`), installable PWA + offline shell                                                                                                                | `CareProvider`, `shell.tsx`, `RemindersView`, `PrivacyView`, `AuditView`, `SupportView`, `manifest.webmanifest`, `sw.js`             | `notification`, `admin`, `patient`                                   |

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

Open **`http://localhost:3000`** and switch freely between the six demo roles (**Patient**, **Doctor**, **Ayurvedic Practitioner**, **Pharmacist**, **Admin / Reception**, **Walk-in User**) using the workspace switcher, or sign in with credentials / create a local account.

### 2. Server / Dev Proxy Endpoints

The TanStack Start server (`src/server.ts`) and Vite dev middleware (`vite.config.ts`) expose four built-in endpoints:

| Endpoint                     | Method | Purpose                                                                                                                                             |
| ---------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/careloop-vision-ocr`       | `POST` | Server-side Gemini Vision OCR (`gemini-helium`, requires `GEMINI_API_KEY`) for uploaded handwritten/printed Rx photos                               |
| `/careloop-tts`              | `POST` | Proxies Google Translate TTS (`translate.google.com/translate_tts`, no `GEMINI_API_KEY` required) with browser Web Speech API fallback              |
| `/careloop-research`         | `POST` | Queries live **PubMed** (NCBI E-Utilities) & **NIH MedlinePlus** XML APIs directly (`GEMINI_API_KEY` only checked for optional paraphrasing notice) |
| `/careloop-nearby-hospitals` | `GET`  | Live nearby hospital/clinic lookup via OpenStreetMap Nominatim (`lat`/`lng` or `q`)                                                                 |

### 3. Start the Backend & PostgreSQL (`http://localhost:8080`)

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

### 4. Environment Configuration

Copy `.env.example` and configure only the variables you need. For production (`SPRING_PROFILES_ACTIVE=prod`), supply secrets exclusively via environment variables:

| Variable                            | Description                                                                                                                | Example / Default                                                                                                                                                         |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY`                    | Server-side key for `/careloop-vision-ocr` (`gemini-helium`), backend AI services, and optional `/careloop-research` check | _(secret; not required by Node `/careloop-tts`)_                                                                                                                          |
| `CARELOOP_AI_ENABLED`               | Enable/disable backend server-side AI features                                                                             | `true` _(default)_                                                                                                                                                        |
| `CARELOOP_AI_MODEL`                 | Backend AI model override (Node `/careloop-vision-ocr` uses `gemini-helium`)                                               | `gemini-2.5-flash` _(default)_                                                                                                                                            |
| `CARELOOP_TTS_MODEL`                | Backend TTS model override (Node `/careloop-tts` proxies Google Translate TTS)                                             | `gemini-2.5-flash-preview-tts` _(default)_                                                                                                                                |
| `CARELOOP_RESEARCH_ALLOWED_DOMAINS` | Comma-separated HTTPS allowlist override for backend web research crawler                                                  | `who.int,www.who.int,cdc.gov,www.cdc.gov,nhs.uk,www.nhs.uk,nih.gov,medlineplus.gov,ncbi.nlm.nih.gov,mohfw.gov.in,www.mohfw.gov.in,icmr.gov.in,www.icmr.gov.in,nhp.gov.in` |
| `CARELOOP_RESEARCH_MAX_PAGES`       | Maximum pages fetched per backend research request                                                                         | `5` _(default)_                                                                                                                                                           |
| `CARELOOP_RESEARCH_MAX_DEPTH`       | Maximum crawl depth for backend research requests                                                                          | `1` _(default)_                                                                                                                                                           |
| `CARELOOP_RESEARCH_TIMEOUT_MS`      | Request timeout (ms) for upstream backend research fetches                                                                 | `6000` _(default)_                                                                                                                                                        |
| `VITE_API_BASE_URL`                 | Optional Spring Boot API base URL for the frontend                                                                         | `http://localhost:8080`                                                                                                                                                   |
| `VITE_API_TARGET`                   | Vite dev proxy target for `/api` and `/actuator`                                                                           | `http://localhost:8080`                                                                                                                                                   |
| `SPRING_PROFILES_ACTIVE`            | Active Spring Boot profile (`dev` or `prod`)                                                                               | `dev` / `prod`                                                                                                                                                            |
| `DB_URL`                            | PostgreSQL JDBC connection string                                                                                          | `jdbc:postgresql://db.internal:5432/careloop`                                                                                                                             |
| `DB_USER`                           | Database username                                                                                                          | `careloop_app`                                                                                                                                                            |
| `DB_PASSWORD`                       | Database password                                                                                                          | _(secret)_                                                                                                                                                                |
| `JWT_SECRET`                        | Minimum 256-bit signing key                                                                                                | _(secret)_                                                                                                                                                                |
| `CARELOOP_UPLOAD_DIR`               | Directory outside the web root for uploaded PDF/JPG/PNG files                                                              | `/var/lib/careloop/uploads` _(default; dev uses `${java.io.tmpdir}/careloop-dev-uploads`)_                                                                                |
| `CARELOOP_ALLOWED_ORIGINS`          | Comma-separated frontend origins allowed for CORS                                                                          | `http://localhost:3000,...` _(override in prod)_                                                                                                                          |
| `CARELOOP_COOKIE_SECURE`            | Enforce `Secure` flag on refresh cookies                                                                                   | `false` _(default; `true` in `prod`)_                                                                                                                                     |

---

## Testing & Verification

### Frontend Unit, Routing, Lint & Build Checks

```bash
npm test                                                                                                                     # Runs 98 Vitest tests across 5 suites
npx tsx --test src/lib/careloop/clinical-modules.test.ts src/lib/careloop/nearby-hospitals.test.ts src/lib/careloop/walkin-symptom-triage.test.ts  # Runs 17 Node unit tests
npm run lint                                                                                                                 # Runs ESLint across all TypeScript/React modules
npm run build                                                                                                                # Compiles the production Vite + TanStack Start bundle
```

### Backend Integration & Security Suite

Requires Docker running locally for Testcontainers PostgreSQL:

```bash
cd backend
mvn test          # Runs CareContinuityIntegrationTest, FeatureCompletenessAndSecurityTest & PrescriptionExplainerAndResearchIntegrationTest (shared base: AbstractIntegrationTest)
```

---

## Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/your-change`).
2. Keep frontend domain state browser-safe in `src/lib/careloop/data.ts`, maintain strict `/workspace/$view` role allowlists, and update `src/lib/careloop/translations.ts` for any new UI copy (`en`, `kn`, `hi`).
3. Keep all server-side secrets (such as `GEMINI_API_KEY`) out of browser code and behind `/careloop-*` handlers or the Spring Boot API.
4. Add or update unit/integration tests (`src/test/`, `src/lib/careloop/*.test.ts`, and `backend/src/test/...`) before opening a pull request.
5. Run `npm run format`, `npm test`, `npm run lint`, and `npm run build` before committing.

---

<div align="center">
  <sub>Built for safer, connected outpatient care · All demo identities and medical records are fictional.</sub>
</div>
