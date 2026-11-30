package com.careloop.backend.appointment.repository;

import com.careloop.backend.appointment.model.Appointment;
import com.careloop.backend.appointment.model.AppointmentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface AppointmentRepository extends JpaRepository<Appointment, UUID> {
    boolean existsByDoctorIdAndAppointmentDateAndSlotAndStatusIn(
            UUID doctorId, LocalDate appointmentDate, String slot, Collection<AppointmentStatus> statuses);

    boolean existsByDoctorIdAndAppointmentDateAndSlotAndStatusInAndIdNot(
            UUID doctorId, LocalDate appointmentDate, String slot, Collection<AppointmentStatus> statuses, UUID id);

    boolean existsByDoctorIdAndPatientId(UUID doctorId, UUID patientId);

    boolean existsByDoctorUserEmailAndPatientId(String doctorEmail, UUID patientId);

    List<Appointment> findByPatientIdOrderByAppointmentDateDescSlotAsc(UUID patientId);

    List<Appointment> findByDoctorIdOrderByAppointmentDateAscSlotAsc(UUID doctorId);

    List<Appointment> findByAppointmentDateOrderBySlotAsc(LocalDate date);
}
