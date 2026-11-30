package com.careloop.backend.common.seed;

import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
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
    private final ConsentRepository consentRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepository.count() > 0) {
            log.info("Database already seeded. Skipping seeding.");
            return;
        }

        log.info("Seeding CareLoop dev database with initial users and records...");

        User patientUser = User.builder()
                .email("patient@careloop.local")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .roleId("PATIENT")
                .build();
        userRepository.save(patientUser);

        Patient patient = Patient.builder()
                .user(patientUser)
                .name("Sample Patient")
                .age(30)
                .phone("+1 555-0100")
                .allergies("None")
                .conditions("None")
                .routine("Standard Daily Routine")
                .abhaId("12-3456-7890-1234")
                .helperName("Sample Helper")
                .build();
        patientRepository.save(patient);

        Consent consent = Consent.builder()
                .patient(patient)
                .reminders(true)
                .recording(false)
                .careTeam(true)
                .pharmacy(true)
                .family(false)
                .build();
        consentRepository.save(consent);

        User doctorUser = User.builder()
                .email("doctor@careloop.local")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .roleId("DOCTOR")
                .build();
        userRepository.save(doctorUser);

        User pharmaUser = User.builder()
                .email("pharmacist@careloop.local")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .roleId("PHARMACIST")
                .build();
        userRepository.save(pharmaUser);

        User adminUser = User.builder()
                .email("admin@careloop.local")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .roleId("ADMIN")
                .build();
        userRepository.save(adminUser);

        log.info("CareLoop database seeding completed successfully.");
    }
}
