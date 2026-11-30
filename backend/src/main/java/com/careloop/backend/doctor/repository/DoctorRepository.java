package com.careloop.backend.doctor.repository;

import com.careloop.backend.doctor.model.Doctor;
import com.careloop.backend.user.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface DoctorRepository extends JpaRepository<Doctor, UUID> {
    Optional<Doctor> findByUser(User user);
    Optional<Doctor> findByUserEmail(String email);
}
