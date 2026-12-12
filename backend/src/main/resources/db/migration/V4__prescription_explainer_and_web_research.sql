-- CareLoop V4 Prescription Explainer & Web Research Agent Migration

-- Uploaded prescription documents linked to private documents table & patient isolation
CREATE TABLE prescription_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    ai_processing_consent BOOLEAN NOT NULL DEFAULT FALSE,
    processing_status VARCHAR(40) NOT NULL DEFAULT 'UPLOADED',
    needs_reupload BOOLEAN NOT NULL DEFAULT FALSE,
    unreadable_reason TEXT,
    extracted_raw_text TEXT,
    extracted_items_json TEXT,
    uncertain_fields_json TEXT,
    safety_flags_json TEXT,
    explanation_en TEXT,
    explanation_kn TEXT,
    explanation_hi TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_prescription_documents_patient ON prescription_documents(patient_id);
CREATE INDEX idx_prescription_documents_document ON prescription_documents(document_id);

-- Controlled Web Research Agent query logs (no patient PII stored)
CREATE TABLE web_research_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    actor_role VARCHAR(50) NOT NULL,
    query_text TEXT NOT NULL,
    status VARCHAR(40) NOT NULL,
    findings_json TEXT,
    citations_json TEXT,
    warnings_json TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_web_research_logs_user ON web_research_logs(user_id);
CREATE INDEX idx_web_research_logs_created ON web_research_logs(created_at);
