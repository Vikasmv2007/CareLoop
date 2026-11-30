package com.careloop.backend.refill.model;

import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.prescription.model.PrescriptionItem;
import com.careloop.backend.user.model.User;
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
@Table(name = "refill_requests")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RefillRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "prescription_item_id")
    private PrescriptionItem prescriptionItem;

    @Column(name = "medicine_name", nullable = false)
    private String medicineName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private RefillStatus status = RefillStatus.REQUESTED;

    private String reason;

    private String dispensing;

    @Column(nullable = false)
    @Builder.Default
    private int quantity = 0;

    @Column(nullable = false)
    @Builder.Default
    private boolean stock = true;

    @Column(name = "preferred_pharmacy")
    private String preferredPharmacy;

    @Column(name = "doctor_reauth_required", nullable = false)
    @Builder.Default
    private boolean doctorReauthRequired = false;

    @Column(name = "doctor_reauthorized", nullable = false)
    @Builder.Default
    private boolean doctorReauthorized = false;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by")
    private User reviewedBy;

    @Column(name = "interaction_warnings")
    private String interactionWarnings;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;
}
