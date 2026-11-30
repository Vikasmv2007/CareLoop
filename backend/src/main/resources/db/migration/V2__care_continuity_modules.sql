-- CareLoop V2 Care Continuity Modules Migration

-- Ensure roles exist for seeding and registration
INSERT INTO roles (id, name) VALUES
    ('PATIENT', 'PATIENT'),
    ('DOCTOR', 'DOCTOR'),
    ('PHARMACIST', 'PHARMACIST'),
    ('ADMIN', 'ADMIN'),
    ('WALK_IN', 'WALK_IN')
ON CONFLICT (id) DO NOTHING;

-- Extend appointments for check-in, cancellation reason, and double-booking protection
ALTER TABLE appointments
    ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
    ADD COLUMN IF NOT EXISTS checked_in BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_appointments_active_slot
    ON appointments (doctor_id, appointment_date, slot)
    WHERE UPPER(status) IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED');

-- Queue tokens issued at reception or check-in
CREATE TABLE queue_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    appointment_id UUID NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    queue_date DATE NOT NULL,
    token_number INT NOT NULL,
    token_code VARCHAR(32) NOT NULL,
    position INT NOT NULL,
    estimated_wait_minutes INT NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'WAITING',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_queue_tokens_date ON queue_tokens(queue_date);
CREATE INDEX idx_queue_tokens_patient ON queue_tokens(patient_id);

-- Waitlist for cancelled slot reallocation
CREATE TABLE waitlist_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    preferred_date DATE NOT NULL,
    preferred_slot VARCHAR(50),
    status VARCHAR(50) NOT NULL DEFAULT 'WAITING',
    offered_appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_waitlist_doctor_date ON waitlist_entries(doctor_id, preferred_date);
CREATE INDEX idx_waitlist_patient ON waitlist_entries(patient_id);

-- Pre-visit intake forms
CREATE TABLE intake_forms (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
    chief_complaint TEXT NOT NULL,
    duration VARCHAR(255) NOT NULL,
    allergies TEXT,
    current_medicines TEXT,
    medical_history TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_intake_forms_patient ON intake_forms(patient_id);
CREATE INDEX idx_intake_forms_appointment ON intake_forms(appointment_id);

-- Uploaded medical reports stored outside web root
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    intake_form_id UUID REFERENCES intake_forms(id) ON DELETE SET NULL,
    original_filename VARCHAR(255) NOT NULL,
    stored_filename VARCHAR(255) NOT NULL UNIQUE,
    storage_path VARCHAR(500) NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_documents_patient ON documents(patient_id);
CREATE INDEX idx_documents_intake ON documents(intake_form_id);

-- Structured Doctor Briefs and line-by-line decisions
CREATE TABLE doctor_briefs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    appointment_id UUID NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    generator_type VARCHAR(50) NOT NULL DEFAULT 'RULE_BASED',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_doctor_briefs_patient ON doctor_briefs(patient_id);
CREATE INDEX idx_doctor_briefs_doctor ON doctor_briefs(doctor_id);

CREATE TABLE doctor_brief_lines (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    brief_id UUID NOT NULL REFERENCES doctor_briefs(id) ON DELETE CASCADE,
    line_order INT NOT NULL,
    category VARCHAR(100) NOT NULL,
    content TEXT NOT NULL,
    edited_content TEXT,
    source VARCHAR(255) NOT NULL,
    decision VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    decided_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_doctor_brief_lines_brief ON doctor_brief_lines(brief_id);

-- Prescriptions and items
CREATE TABLE prescriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
    system VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    valid_until DATE NOT NULL,
    followup_date DATE,
    followup_type VARCHAR(50),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_prescriptions_patient ON prescriptions(patient_id);
CREATE INDEX idx_prescriptions_doctor ON prescriptions(doctor_id);

CREATE TABLE prescription_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    prescription_id UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    drug_name VARCHAR(255) NOT NULL,
    dose VARCHAR(100) NOT NULL,
    frequency VARCHAR(100) NOT NULL,
    doses_per_day INT NOT NULL DEFAULT 1,
    duration_days INT NOT NULL,
    total_quantity INT NOT NULL,
    remaining_quantity INT NOT NULL,
    refill_allowed BOOLEAN NOT NULL DEFAULT FALSE,
    instructions TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_prescription_items_prescription ON prescription_items(prescription_id);

-- Drug interaction lookup table
CREATE TABLE drug_interactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    drug_a VARCHAR(255) NOT NULL,
    drug_b VARCHAR(255) NOT NULL,
    severity VARCHAR(50) NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_drug_interactions_pair ON drug_interactions(LOWER(drug_a), LOWER(drug_b));

-- Dose schedule and tracking logs
CREATE TABLE dose_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    prescription_item_id UUID NOT NULL REFERENCES prescription_items(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED',
    logged_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_dose_logs_item ON dose_logs(prescription_item_id);
CREATE INDEX idx_dose_logs_patient ON dose_logs(patient_id);

-- Follow-ups and post-visit check-ins
CREATE TABLE followups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
    prescription_id UUID REFERENCES prescriptions(id) ON DELETE SET NULL,
    due_date DATE NOT NULL,
    followup_type VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'SCHEDULED',
    missed_reason VARCHAR(50),
    reminder_48h_sent_at TIMESTAMP WITH TIME ZONE,
    week_after_checkin_sent_at TIMESTAMP WITH TIME ZONE,
    week_after_checkin_status VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_followups_patient ON followups(patient_id);
CREATE INDEX idx_followups_doctor ON followups(doctor_id);
CREATE INDEX idx_followups_due_date ON followups(due_date);

-- Extend refill_requests for prescription item linkage and pharmacist/doctor workflow
ALTER TABLE refill_requests
    ADD COLUMN IF NOT EXISTS prescription_item_id UUID REFERENCES prescription_items(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS doctor_reauth_required BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS doctor_reauthorized BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS interaction_warnings TEXT;

CREATE INDEX IF NOT EXISTS idx_refills_item ON refill_requests(prescription_item_id);

-- Extend tasks for assignment and traceability
ALTER TABLE tasks
    ADD COLUMN IF NOT EXISTS assigned_role VARCHAR(50),
    ADD COLUMN IF NOT EXISTS source_type VARCHAR(50),
    ADD COLUMN IF NOT EXISTS source_id UUID;

-- Extend notifications for consent-gated updates
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

-- Seed 20 sample drug interaction pairs for interaction checks
INSERT INTO drug_interactions (drug_a, drug_b, severity, description) VALUES
    ('Metformin', 'Contrast Dye', 'SEVERE', 'Risk of lactic acidosis when combined without temporary pause.'),
    ('Warfarin', 'Aspirin', 'SEVERE', 'Significantly increases risk of major gastrointestinal and systemic bleeding.'),
    ('Warfarin', 'Ibuprofen', 'SEVERE', 'NSAIDs potentiate anticoagulant bleeding risk.'),
    ('Sildenafil', 'Nitroglycerin', 'SEVERE', 'Life-threatening hypotension when nitrates are co-administered.'),
    ('Clarithromycin', 'Simvastatin', 'SEVERE', 'Markedly increases statin levels and risk of myopathy/rhabdomyolysis.'),
    ('Fluoxetine', 'Tramadol', 'SEVERE', 'Elevated risk of serotonin syndrome and lowered seizure threshold.'),
    ('Lithium', 'Ibuprofen', 'SEVERE', 'NSAIDs reduce renal lithium clearance leading to toxicity.'),
    ('Methotrexate', 'Trimethoprim', 'SEVERE', 'Additive folate antagonism causing bone marrow suppression.'),
    ('Amlodipine', 'Simvastatin', 'MODERATE', 'Increases simvastatin exposure; monitor dose limits.'),
    ('Metformin', 'Furosemide', 'MODERATE', 'May alter metformin plasma levels and renal clearance.'),
    ('Lisinopril', 'Spironolactone', 'MODERATE', 'Combined use increases risk of hyperkalemia.'),
    ('Lisinopril', 'Ibuprofen', 'MODERATE', 'NSAIDs may blunt antihypertensive effect and impair renal function.'),
    ('Atorvastatin', 'Diltiazem', 'MODERATE', 'Moderate CYP3A4 inhibition increases statin exposure.'),
    ('Ciprofloxacin', 'Calcium Carbonate', 'MODERATE', 'Divalent cations reduce fluoroquinolone gastrointestinal absorption.'),
    ('Levothyroxine', 'Calcium Carbonate', 'MODERATE', 'Calcium binds levothyroxine in the gut; separate doses by 4 hours.'),
    ('Omeprazole', 'Clopidogrel', 'MODERATE', 'May reduce antiplatelet activation of clopidogrel.'),
    ('Ashwagandha', 'Lorazepam', 'MODERATE', 'Additive central nervous system sedation.'),
    ('Turmeric', 'Warfarin', 'MODERATE', 'Curcumin may potentiate antiplatelet/anticoagulant bleeding risk.'),
    ('Paracetamol', 'Caffeine', 'MINOR', 'Mild enhancement of analgesic onset; monitor total caffeine intake.'),
    ('Vitamin D3', 'Magnesium', 'MINOR', 'Synergistic absorption; generally well tolerated at standard doses.');
