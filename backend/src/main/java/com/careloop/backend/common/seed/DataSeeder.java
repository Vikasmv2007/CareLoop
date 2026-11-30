package com.careloop.backend.common.seed;

import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.doctor.model.Doctor;
import com.careloop.backend.doctor.model.MedicalSystem;
import com.careloop.backend.doctor.repository.DoctorRepository;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("dev")
@RequiredArgsConstructor
@Slf4j
public class DataSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final ConsentRepository consentRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepository.count() > 0) {
            log.info("Database already seeded. Skipping seeding.");
            return;
        }

        log.info("Seeding CareLoop dev database with initial users, doctors, and patient records...");

        User patientUser = userRepository.save(User.builder()
                .email("patient@careloop.local")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .roleId("PATIENT")
                .build());

        Patient patient = patientRepository.save(Patient.builder()
                .user(patientUser)
                .name("Sample Patient")
                .age(34)
                .phone("+91 98765 43210")
                .allergies("Penicillin")
                .conditions("Type 2 diabetes")
                .routine("Breakfast at 8 AM · Lunch at 1 PM · Dinner at 8 PM")
                .abhaId("12-3456-7890-1234")
                .helperName("Sample Helper")
                .build());

        consentRepository.save(Consent.builder()
                .patient(patient)
                .reminders(true)
                .recording(false)
                .careTeam(true)
                .pharmacy(true)
                .family(false)
                .build());

        User allopathyDocUser = userRepository.save(User.builder()
                .email("doctor@careloop.local")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .roleId("DOCTOR")
                .build());

        doctorRepository.save(Doctor.builder()
                .user(allopathyDocUser)
                .name("Dr. Meera Krishnan")
                .department("General Medicine")
                .system(MedicalSystem.ALLOPATHY)
                .initials("MK")
                .build());

        User ayurvedaDocUser = userRepository.save(User.builder()
                .email("ayurveda.doctor@careloop.local")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .roleId("DOCTOR")
                .build());

        doctorRepository.save(Doctor.builder()
                .user(ayurvedaDocUser)
                .name("Dr. Kavya Hegde")
                .department("Ayurveda")
                .system(MedicalSystem.AYURVEDA)
                .initials("KH")
                .build());

        userRepository.save(User.builder()
                .email("pharmacist@careloop.local")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .roleId("PHARMACIST")
                .build());

        userRepository.save(User.builder()
                .email("admin@careloop.local")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .roleId("ADMIN")
                .build());

        log.info("CareLoop database seeding completed successfully.");
    }
}
