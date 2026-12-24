# CareLoop Backend — Spring Boot 3

Production-quality Spring Boot 3 backend for the CareLoop hospital care-continuity platform (`ALLOPATHY` & `AYURVEDA` continuity across Patient, Doctor, Pharmacist, Admin/Reception, and Walk-in roles).

## Tech Stack

- Java 21, Maven
- Spring Web, Spring Security 6 (15m JWT + rotating SHA-256 `HttpOnly` `SameSite=Strict` refresh cookie + BCrypt strength 12 + sliding-window rate limiter + security headers), Spring Data JPA
- PostgreSQL 16 & Flyway (`V1__init_schema.sql`, `V2__care_continuity_modules.sql`, `V3__missing_features.sql`)
- Jakarta Validation & RFC 7807 `application/problem+json` Global Exception Handler
- SpringDoc OpenAPI / Swagger UI (`/swagger-ui.html`)
- JUnit 5 & Testcontainers (`CareContinuityIntegrationTest`, `FeatureCompletenessAndSecurityTest` incl. 25-vector Prompt Injection Attack Suite)

## Feature Modules

- `auth` & `user`: Register, login, rotating refresh cookie (`/refresh`), logout (`/logout`), 5-attempt lockout, rate limiting, `/api/v1/users/me`
- `patient` & `consent`: Editable profile (`ABHA ID`), 5 consent toggles (`reminders`, `recording`, `careTeam`, `pharmacy`, `family`), family helper alerts, consolidated patient timeline, DPDP JSON export, patient data deletion/anonymization, and ABDM FHIR R4 Bundle export
- `breach`: Admin incident tracking with live 72-hour reporting deadline countdown
- `doctor`: Doctor directory (`ALLOPATHY`, `AYURVEDA`) with system isolation
- `appointment`: Double-booking prevention, reschedule, cancel + waitlist auto-offer, deterministic missed-visit risk + reasons, overbooking suggestions (`1 extra slot per 6 at-risk`), reception calendar/queue, `POST /api/v1/checkin`
- `intake`: Full 10-question pre-visit intake forms, PDF/JPG report uploads (max 5 MB, magic-byte validation, UUID filenames outside web root), `BriefGenerator` (`RuleBasedBriefGenerator`) with raw patient answers, faithfulness checks, and doctor `ACCEPTED`/`EDITED`/`REJECTED` review audit
- `prescription`: Assigned-doctor & medical-system enforcement, 20 seeded drug interaction pairs (+ `UNKNOWN` fallback), plain-language prescription explainer, consent-gated cross-system medicine view, `DoseLog` schedule generation, 2-missed-dose escalation (with reminder & family helper consent checks)
- `refill`: Active + `refillAllowed=true` check, partner pharmacy directory, pharmacist stock availability toggle, `APPROVE`/`ASK_DOCTOR`/`REJECT`, doctor re-authorization with optional dose edit, dispensing (`READY`, `PICKED_UP`, `DELIVERY`)
- `followup`, `task`, `notification`, `audit`: Scheduled 48h reminders, overdue list with `FC-01` script + `mark-called` / `reschedule`, missed-visit reason routing, week-after check-in (never promotional), Kannada/Hinglish voice check-in with explicit AI disclosure, and immutable `audit_logs`
- `admin`: Hospital KPI dashboard, human AI-approval queue (`APPROVE`/`EDIT`/`REJECT`), read-only MCP permission matrix, isolated `CARE` vs `MARKETING` reminder simulator, fixed billing tariff check (`CONS-*`, `LAB-*`, `DIAG-*`, `TELE-FU`), health tips, and live workspace snapshot (`/api/v1/events/summary`)
- `assistant`: Grounded hospital RAG Q&A (`EN`/`Hinglish`/`Kannada`) with enforced source citations, emergency screening, safe clinical refusal, 25-pattern prompt-injection/tool-poisoning guard, and walk-in symptom triage + nearby hospitals

## Running Locally via Windows PowerShell

1. **Verify prerequisites**:

   ```powershell
   java -version
   mvn -version
   docker --version
   ```

2. **Start PostgreSQL database**:

   ```powershell
   docker compose up -d
   ```

3. **Verify Flyway migrations & compile backend**:

   ```powershell
   mvn clean compile
   ```

4. **Run automated JUnit tests**:

   ```powershell
   mvn test
   ```

5. **Start Spring Boot backend (Dev Profile)**:

   ```powershell
   mvn spring-boot:run -Dspring-boot.run.profiles=dev
   ```

6. **Test health and authentication endpoints**:
   - Actuator Health: `Invoke-RestMethod -Uri "http://localhost:8080/actuator/health"`
   - Register patient: `Invoke-RestMethod -Method Post -Uri "http://localhost:8080/api/v1/auth/register" -ContentType "application/json" -Body '{"email":"patient@careloop.local","password":"Password123!","name":"Ananya Sharma","role":"PATIENT"}'`
   - Login: `Invoke-RestMethod -Method Post -Uri "http://localhost:8080/api/v1/auth/login" -ContentType "application/json" -Body '{"email":"patient@careloop.local","password":"Password123!"}'`

7. **Stop database container**:

   ```powershell
   docker compose down
   ```

8. Swagger UI: `http://localhost:8080/swagger-ui.html`
9. Postman Collection: `backend/postman/CareLoop_API_Collection.json`

## Environment Variables (`prod` profile)

- `SPRING_PROFILES_ACTIVE=prod`
- `DB_URL`
- `DB_USER`
- `DB_PASSWORD`
- `JWT_SECRET`
- `CARELOOP_UPLOAD_DIR`
- `ALLOWED_ORIGINS` (defaults to `http://localhost:3000`)
- `CARELOOP_COOKIE_SECURE` (defaults to `true` in `prod`)
