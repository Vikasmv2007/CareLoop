package com.careloop.backend.prescription.model;

import com.careloop.backend.intake.model.Document;
import com.careloop.backend.patient.model.Patient;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "prescription_documents")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PrescriptionDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "document_id", nullable = false)
    private Document document;

    @Column(name = "ai_processing_consent", nullable = false)
    @Builder.Default
    private boolean aiProcessingConsent = false;

    @Column(name = "processing_status", nullable = false)
    @Builder.Default
    private String processingStatus = "UPLOADED";

    @Column(name = "needs_reupload", nullable = false)
    @Builder.Default
    private boolean needsReupload = false;

    @Column(name = "unreadable_reason")
    private String unreadableReason;

    @Column(name = "extracted_raw_text")
    private String extractedRawText;

    @Column(name = "extracted_items_json")
    private String extractedItemsJson;

    @Column(name = "uncertain_fields_json")
    private String uncertainFieldsJson;

    @Column(name = "safety_flags_json")
    private String safetyFlagsJson;

    @Column(name = "explanation_en")
    private String explanationEn;

    @Column(name = "explanation_kn")
    private String explanationKn;

    @Column(name = "explanation_hi")
    private String explanationHi;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;
}
