package com.careloop.backend.intake.model;

import com.careloop.backend.appointment.model.Appointment;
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
@Table(name = "intake_forms")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class IntakeForm {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "appointment_id")
    private Appointment appointment;

    @Column(name = "chief_complaint", nullable = false)
    private String chiefComplaint;

    @Column(nullable = false)
    private String duration;

    private String severity;

    private String allergies;

    @Column(name = "current_medicines")
    private String currentMedicines;

    @Column(name = "medical_history")
    private String medicalHistory;

    @Column(name = "recent_changes")
    private String recentChanges;

    @Column(name = "sleep_pattern")
    private String sleepPattern;

    private String appetite;

    private String concerns;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;
}
