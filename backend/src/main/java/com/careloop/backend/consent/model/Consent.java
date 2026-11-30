package com.careloop.backend.consent.model;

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
@Table(name = "consents")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Consent {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @Column(nullable = false)
    @Builder.Default
    private boolean reminders = true;

    @Column(nullable = false)
    @Builder.Default
    private boolean recording = false;

    @Column(name = "care_team", nullable = false)
    @Builder.Default
    private boolean careTeam = true;

    @Column(nullable = false)
    @Builder.Default
    private boolean pharmacy = true;

    @Column(nullable = false)
    @Builder.Default
    private boolean family = false;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;
}
