package com.careloop.backend.followup.model;

import com.careloop.backend.appointment.model.Appointment;
import com.careloop.backend.doctor.model.Doctor;
import com.careloop.backend.patient.model.Patient;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "followups")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Followup {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "doctor_id", nullable = false)
    private Doctor doctor;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "appointment_id")
    private Appointment appointment;

    @Column(name = "prescription_id")
    private UUID prescriptionId;

    @Column(name = "due_date", nullable = false)
    private LocalDate dueDate;

    @Column(name = "followup_type", nullable = false)
    @Builder.Default
    private String followupType = "IN_PERSON";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private FollowupStatus status = FollowupStatus.SCHEDULED;

    @Enumerated(EnumType.STRING)
    @Column(name = "missed_reason")
    private MissedVisitReason missedReason;

    @Column(name = "reminder_48h_sent_at")
    private OffsetDateTime reminder48hSentAt;

    @Column(name = "week_after_checkin_sent_at")
    private OffsetDateTime weekAfterCheckinSentAt;

    @Column(name = "week_after_checkin_status")
    private String weekAfterCheckinStatus;

    @Column(name = "called_at")
    private OffsetDateTime calledAt;

    @Column(name = "called_by")
    private String calledBy;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;
}
