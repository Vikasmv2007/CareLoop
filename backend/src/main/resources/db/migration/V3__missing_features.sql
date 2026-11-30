-- CareLoop V3 Missing Features & Security Enhancements Migration

-- 1. Rotating Refresh Tokens (stored hashed)
CREATE TABLE refresh_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    replaced_by_hash VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_hash ON refresh_tokens(token_hash);

-- 2. Breach Log with 72-hour Reporting Deadline (A7)
CREATE TABLE breaches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    detected_at TIMESTAMP WITH TIME ZONE NOT NULL,
    reporting_deadline TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'INVESTIGATING',
    reported_at TIMESTAMP WITH TIME ZONE,
    reported_by VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_breaches_status ON breaches(status);

-- 3. Family Helpers (D9)
CREATE TABLE family_helpers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID NOT NULL UNIQUE REFERENCES patients(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    relationship VARCHAR(100) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_family_helpers_patient ON family_helpers(patient_id);

-- 4. Hospital-Approved Health Tips (D10)
CREATE TABLE health_tips (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    template_code VARCHAR(32) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    category VARCHAR(100) NOT NULL,
    condition_tag VARCHAR(100),
    approved_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO health_tips (template_code, title, body, category, condition_tag, approved_by) VALUES
    ('HT-01', 'Balanced meal spacing for blood sugar stability', 'Pair whole grains or millets with protein and vegetables, and avoid skipping prescribed meal-time doses.', 'DIET', 'Type 2 diabetes', 'Dr. Meera Krishnan · Sanjeevani Hospital'),
    ('HT-02', 'Gentle post-meal walking routine', 'A relaxed 10 to 15 minute walk after breakfast or dinner supports healthy digestion and energy levels.', 'LIFESTYLE', 'Type 2 diabetes', 'Dr. Meera Krishnan · Sanjeevani Hospital'),
    ('HT-03', 'Small steps for daily medicine adherence', 'Keep a fixed glass of water and link your morning dose to breakfast so your daily schedule stays predictable.', 'ADHERENCE', 'General', 'Sanjeevani Hospital Care Committee'),
    ('HT-04', 'Low-sodium home cooking habits', 'Season meals with herbs, lemon, and spices instead of extra table salt to support healthy blood pressure.', 'DIET', 'Hypertension', 'Dr. Arjun Rao · Sanjeevani Hospital'),
    ('HT-05', 'Warm water & consistent sleep timing', 'Aim for a regular bedtime and consult your Ayurveda or Allopathy doctor before adding over-the-counter herbs.', 'LIFESTYLE', 'General', 'Dr. Kavya Hegde · Sanjeevani Hospital')
ON CONFLICT (template_code) DO NOTHING;

-- 5. Human Approval Queue for AI Proposals (I5)
CREATE TABLE ai_approvals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    proposed_action TEXT NOT NULL,
    patient_id UUID REFERENCES patients(id) ON DELETE SET NULL,
    patient_name VARCHAR(255) NOT NULL,
    source_template VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    edited_action TEXT,
    reviewed_by VARCHAR(255),
    reviewed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO ai_approvals (title, proposed_action, patient_name, source_template, status) VALUES
    ('Suggested follow-up call for Lakshmi Nair', 'Proposed action: ask reception to call about an overdue follow-up using hospital script FC-01. No automatic contact occurs.', 'Lakshmi Nair', 'Hospital-approved follow-up call template · FC-01', 'PENDING');

-- 6. Fixed Hospital Billing Tariff Rules (F8)
CREATE TABLE billing_tariffs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    service_code VARCHAR(50) NOT NULL UNIQUE,
    service_name VARCHAR(255) NOT NULL,
    standard_amount NUMERIC(10, 2) NOT NULL,
    category VARCHAR(100) NOT NULL
);

INSERT INTO billing_tariffs (service_code, service_name, standard_amount, category) VALUES
    ('CONS-GEN', 'General Medicine Consultation', 350.00, 'CONSULTATION'),
    ('CONS-CARD', 'Cardiology Consultation', 600.00, 'CONSULTATION'),
    ('CONS-AYU', 'Ayurveda Consultation', 400.00, 'CONSULTATION'),
    ('TELE-FU', 'Teleconsult Follow-up', 250.00, 'TELECONSULT'),
    ('LAB-HBA1C', 'HbA1c Blood Test', 450.00, 'LAB'),
    ('LAB-CBC', 'Complete Blood Count (CBC)', 300.00, 'LAB'),
    ('DIAG-ECG', '12-Lead ECG', 250.00, 'DIAGNOSTIC')
ON CONFLICT (service_code) DO NOTHING;

-- 7. Extend Existing Tables for Full 10-Question Intake, Risk Reasons, Pharmacy Choice, Brief Trust, Follow-up Call Tracking
ALTER TABLE intake_forms
    ADD COLUMN IF NOT EXISTS severity VARCHAR(100),
    ADD COLUMN IF NOT EXISTS recent_changes TEXT,
    ADD COLUMN IF NOT EXISTS sleep_pattern VARCHAR(255),
    ADD COLUMN IF NOT EXISTS appetite VARCHAR(255),
    ADD COLUMN IF NOT EXISTS concerns TEXT;

ALTER TABLE appointments
    ADD COLUMN IF NOT EXISTS risk_reasons TEXT;

ALTER TABLE refill_requests
    ADD COLUMN IF NOT EXISTS preferred_pharmacy VARCHAR(255);

ALTER TABLE followups
    ADD COLUMN IF NOT EXISTS called_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS called_by VARCHAR(255);

ALTER TABLE doctor_brief_lines
    ADD COLUMN IF NOT EXISTS reviewed_by VARCHAR(255);
