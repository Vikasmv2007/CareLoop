package com.careloop.backend.consent.service;

import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.consent.dto.ConsentDto;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ConsentService {

    private final ConsentRepository consentRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    public ConsentDto getConsent(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new IllegalArgumentException("Patient not found"));

        Consent consent = consentRepository.findByPatient(patient)
                .orElseGet(() -> {
                    Consent newConsent = Consent.builder().patient(patient).build();
                    return consentRepository.save(newConsent);
                });

        return mapToDto(consent);
    }

    @Transactional
    public ConsentDto updateConsent(String email, ConsentDto dto, String ipAddress) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new IllegalArgumentException("Patient not found"));

        Consent consent = consentRepository.findByPatient(patient)
                .orElseGet(() -> Consent.builder().patient(patient).build());

        consent.setReminders(dto.isReminders());
        consent.setRecording(dto.isRecording());
        consent.setCareTeam(dto.isCareTeam());
        consent.setPharmacy(dto.isPharmacy());
        consent.setFamily(dto.isFamily());

        consentRepository.save(consent);
        auditService.log(email, user.getRoleId(), "UPDATE_CONSENT", "Consent", ipAddress);

        return mapToDto(consent);
    }

    private ConsentDto mapToDto(Consent consent) {
        return ConsentDto.builder()
                .reminders(consent.isReminders())
                .recording(consent.isRecording())
                .careTeam(consent.isCareTeam())
                .pharmacy(consent.isPharmacy())
                .family(consent.isFamily())
                .build();
    }
}
