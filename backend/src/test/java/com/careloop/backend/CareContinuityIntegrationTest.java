package com.careloop.backend;

import com.careloop.backend.doctor.model.Doctor;
import com.careloop.backend.doctor.model.MedicalSystem;
import com.careloop.backend.doctor.repository.DoctorRepository;
import com.careloop.backend.followup.model.Followup;
import com.careloop.backend.followup.model.FollowupStatus;
import com.careloop.backend.followup.repository.FollowupRepository;
import com.careloop.backend.followup.service.FollowupService;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class CareContinuityIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PatientRepository patientRepository;

    @Autowired
    private DoctorRepository doctorRepository;

    @Autowired
    private FollowupRepository followupRepository;

    @Autowired
    private FollowupService followupService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private String patientAToken;
    private String patientBToken;
    private String allopathyDocToken;
    private String ayurvedaDocToken;
    private String pharmacistToken;
    private String adminToken;

    private UUID patientAId;
    private UUID allopathyDocId;
    private UUID ayurvedaDocId;

    @BeforeEach
    void setUp() throws Exception {
        patientAToken = registerOrLogin("ananya.test@careloop.local", "Password123!", "PATIENT", "Ananya Test");
        patientBToken = registerOrLogin("ramesh.test@careloop.local", "Password123!", "PATIENT", "Ramesh Test");
        pharmacistToken = registerOrLogin("pharma.test@careloop.local", "Password123!", "PHARMACIST", "Pharma Test");
        adminToken = registerOrLogin("admin.test@careloop.local", "Password123!", "ADMIN", "Admin Test");

        User patientAUser = userRepository.findByEmail("ananya.test@careloop.local").orElseThrow();
        patientAId = patientRepository.findByUser(patientAUser).orElseThrow().getId();

        allopathyDocId = ensureDoctor("meera.test@careloop.local", "Dr. Meera Test", MedicalSystem.ALLOPATHY);
        ayurvedaDocId = ensureDoctor("kavya.test@careloop.local", "Dr. Kavya Test", MedicalSystem.AYURVEDA);

        allopathyDocToken = login("meera.test@careloop.local", "Password123!");
        ayurvedaDocToken = login("kavya.test@careloop.local", "Password123!");
    }

    @Test
    void doubleBookingIsPreventedAndWaitlistOfferedOnCancel() throws Exception {
        LocalDate visitDate = LocalDate.now().plusDays(1);
        String bookPayload = """
                {
                  "doctorId": "%s",
                  "appointmentDate": "%s",
                  "slot": "10:30 AM",
                  "mode": "IN_PERSON"
                }
                """.formatted(allopathyDocId, visitDate);

        MvcResult first = mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andReturn();

        String apptId = objectMapper.readTree(first.getResponse().getContentAsString()).get("id").asText();

        // Patient B tries to double-book the exact same slot -> 409 Conflict (RFC 7807)
        mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + patientBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookPayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Conflict"));

        // Patient B cannot cancel Patient A's appointment -> 403 Forbidden (IDOR prevention)
        mockMvc.perform(post("/api/v1/appointments/" + apptId + "/cancel")
                        .header("Authorization", "Bearer " + patientBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\": \"Unauthorized\"}"))
                .andExpect(status().isForbidden());

        // Patient B joins waitlist
        String waitlistPayload = """
                {
                  "doctorId": "%s",
                  "preferredDate": "%s",
                  "preferredSlot": "10:30 AM"
                }
                """.formatted(allopathyDocId, visitDate);

        MvcResult waitlistRes = mockMvc.perform(post("/api/v1/appointments/waitlist")
                        .header("Authorization", "Bearer " + patientBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(waitlistPayload))
                .andExpect(status().isOk())
                .andReturn();

        String waitlistId = objectMapper.readTree(waitlistRes.getResponse().getContentAsString()).get("id").asText();

        // Patient A cancels -> slot is offered to Patient B
        mockMvc.perform(post("/api/v1/appointments/" + apptId + "/cancel")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\": \"Cannot travel\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.offeredWaitlistPatientId").isNotEmpty());

        // Patient B accepts waitlist offer and checks in
        MvcResult accepted = mockMvc.perform(post("/api/v1/appointments/waitlist/" + waitlistId + "/accept")
                        .header("Authorization", "Bearer " + patientBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andReturn();

        String newApptId = objectMapper.readTree(accepted.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(post("/api/v1/checkin")
                        .header("Authorization", "Bearer " + patientBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"appointmentId\": \"" + newApptId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.queueToken").isNotEmpty())
                .andExpect(jsonPath("$.position").isNumber())
                .andExpect(jsonPath("$.estimatedWaitMinutes").isNumber());
    }

    @Test
    void ownershipRoleAccessSystemRestrictionAndIntakeBriefFlow() throws Exception {
        // Unassigned Ayurveda doctor cannot read Patient A -> 403 Forbidden
        mockMvc.perform(get("/api/v1/patients/" + patientAId)
                        .header("Authorization", "Bearer " + ayurvedaDocToken))
                .andExpect(status().isForbidden());

        // Patient A cannot read ADMIN overdue followups or audit logs -> 403 Forbidden
        mockMvc.perform(get("/api/v1/followups/overdue")
                        .header("Authorization", "Bearer " + patientAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/audits")
                        .header("Authorization", "Bearer " + patientAToken))
                .andExpect(status().isForbidden());

        // Patient A books with Dr. Meera (Allopathy)
        LocalDate visitDate = LocalDate.now().plusDays(2);
        MvcResult apptRes = mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "doctorId": "%s",
                                  "appointmentDate": "%s",
                                  "slot": "11:00 AM"
                                }
                                """.formatted(allopathyDocId, visitDate)))
                .andExpect(status().isOk())
                .andReturn();
        String apptId = objectMapper.readTree(apptRes.getResponse().getContentAsString()).get("id").asText();

        // Patient A submits intake & uploads valid PDF, while invalid file type is rejected
        mockMvc.perform(post("/api/v1/intake")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "appointmentId": "%s",
                                  "complaint": "Morning dizziness",
                                  "duration": "3 days",
                                  "allergies": "Penicillin",
                                  "medicines": "Metformin",
                                  "history": "Type 2 diabetes"
                                }
                                """.formatted(apptId)))
                .andExpect(status().isOk());

        MockMultipartFile badFile = new MockMultipartFile(
                "file", "malware.exe", "application/octet-stream", "MZbad".getBytes());
        mockMvc.perform(multipart("/api/v1/intake/reports")
                        .file(badFile)
                        .header("Authorization", "Bearer " + patientAToken))
                .andExpect(status().isBadRequest());

        MockMultipartFile validPdf = new MockMultipartFile(
                "file", "lab_report.pdf", "application/pdf", "%PDF-1.4\n%TestLabReport".getBytes());
        mockMvc.perform(multipart("/api/v1/intake/reports")
                        .file(validPdf)
                        .header("Authorization", "Bearer " + patientAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.originalFilename").value("lab_report.pdf"));

        // Doctor fetches structured brief with source attribution & edits line 1
        MvcResult briefRes = mockMvc.perform(get("/api/v1/briefs/appointments/" + apptId)
                        .header("Authorization", "Bearer " + allopathyDocToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lines[0].source").isNotEmpty())
                .andReturn();
        String lineId = objectMapper.readTree(briefRes.getResponse().getContentAsString())
                .get("lines").get(0).get("id").asText();

        mockMvc.perform(patch("/api/v1/briefs/lines/" + lineId)
                        .header("Authorization", "Bearer " + allopathyDocToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\": \"ACCEPTED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.decision").value("ACCEPTED"));

        // Allopathy doctor trying to prescribe in AYURVEDA system -> 400 BusinessRuleViolation
        mockMvc.perform(post("/api/v1/prescriptions")
                        .header("Authorization", "Bearer " + allopathyDocToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "patientId": "%s",
                                  "appointmentId": "%s",
                                  "system": "AYURVEDA",
                                  "items": [
                                    {
                                      "drug": "Ashwagandha",
                                      "dose": "250 mg",
                                      "frequency": "Once daily",
                                      "dosesPerDay": 1,
                                      "durationDays": 7,
                                      "refillAllowed": false
                                    }
                                  ]
                                }
                                """.formatted(patientAId, apptId)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void refillRulesDoseEscalationWithConsentAndFollowups() throws Exception {
        // Assign Dr. Meera to Patient A
        LocalDate visitDate = LocalDate.now().plusDays(3);
        MvcResult apptRes = mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "doctorId": "%s",
                                  "appointmentDate": "%s",
                                  "slot": "12:00 PM"
                                }
                                """.formatted(allopathyDocId, visitDate)))
                .andExpect(status().isOk())
                .andReturn();
        String apptId = objectMapper.readTree(apptRes.getResponse().getContentAsString()).get("id").asText();

        // Create prescription with Metformin (refillAllowed=true), Furosemide (refillAllowed=false), plus follow-up
        LocalDate followupDate = LocalDate.now().plusDays(1);
        MvcResult rxRes = mockMvc.perform(post("/api/v1/prescriptions")
                        .header("Authorization", "Bearer " + allopathyDocToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "patientId": "%s",
                                  "appointmentId": "%s",
                                  "system": "ALLOPATHY",
                                  "followupDate": "%s",
                                  "followupType": "IN_PERSON",
                                  "items": [
                                    {
                                      "drug": "Metformin",
                                      "dose": "500 mg",
                                      "frequency": "Twice daily",
                                      "dosesPerDay": 2,
                                      "durationDays": 2,
                                      "refillAllowed": true,
                                      "instructions": "After meals"
                                    },
                                    {
                                      "drug": "Furosemide",
                                      "dose": "20 mg",
                                      "frequency": "Once daily",
                                      "dosesPerDay": 1,
                                      "durationDays": 2,
                                      "refillAllowed": false,
                                      "instructions": "Morning"
                                    }
                                  ]
                                }
                                """.formatted(patientAId, apptId, followupDate)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.warnings[0].severity").value("MODERATE"))
                .andReturn();

        JsonNode rxNode = objectMapper.readTree(rxRes.getResponse().getContentAsString());
        String metforminItemId = rxNode.get("items").get(0).get("id").asText();
        String furosemideItemId = rxNode.get("items").get(1).get("id").asText();

        // Refill disallowed when refillAllowed=false -> 400
        mockMvc.perform(post("/api/v1/refills")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"prescriptionItemId\": \"" + furosemideItemId + "\", \"quantity\": 10}"))
                .andExpect(status().isBadRequest());

        // Refill allowed when refillAllowed=true -> Pharmacist ASK_DOCTOR -> Doctor re-authorizes -> Dispense READY -> PICKED_UP
        MvcResult refillRes = mockMvc.perform(post("/api/v1/refills")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"prescriptionItemId\": \"" + metforminItemId + "\", \"quantity\": 2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REQUESTED"))
                .andReturn();
        String refillId = objectMapper.readTree(refillRes.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(post("/api/v1/refills/" + refillId + "/review")
                        .header("Authorization", "Bearer " + pharmacistToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\": \"ASK_DOCTOR\", \"reason\": \"Confirm renal check\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ASK_DOCTOR"));

        mockMvc.perform(post("/api/v1/refills/" + refillId + "/doctor-reauthorize")
                        .header("Authorization", "Bearer " + allopathyDocToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"approved\": true, \"reason\": \"Labs stable\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        mockMvc.perform(patch("/api/v1/refills/" + refillId + "/dispense")
                        .header("Authorization", "Bearer " + pharmacistToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"READY\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("READY"));

        mockMvc.perform(patch("/api/v1/refills/" + refillId + "/dispense")
                        .header("Authorization", "Bearer " + pharmacistToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"PICKED_UP\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PICKED_UP"));

        // Dose logging: 2 consecutive MISSED doses trigger escalation when reminder consent is true
        MvcResult dosesRes = mockMvc.perform(get("/api/v1/doses/my")
                        .header("Authorization", "Bearer " + patientAToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode doses = objectMapper.readTree(dosesRes.getResponse().getContentAsString());
        String dose1Id = doses.get(0).get("id").asText();
        String dose2Id = doses.get(1).get("id").asText();
        String dose3Id = doses.get(2).get("id").asText();
        String dose4Id = doses.get(3).get("id").asText();

        mockMvc.perform(post("/api/v1/doses/" + dose1Id + "/log")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"MISSED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.escalationTriggered").value(false));

        mockMvc.perform(post("/api/v1/doses/" + dose2Id + "/log")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"MISSED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.escalationTriggered").value(true));

        // Disable reminder consent -> next 2 missed doses do NOT trigger escalation
        mockMvc.perform(put("/api/v1/consents")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "reminders": false,
                                  "recording": false,
                                  "careTeam": true,
                                  "pharmacy": true,
                                  "family": false
                                }
                                """))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/doses/" + dose3Id + "/log")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"MISSED\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/doses/" + dose4Id + "/log")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"MISSED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.escalationTriggered").value(false));

        // Follow-up maintenance marks 48h reminder, overdue, and missed reason creates task
        followupService.runFollowupMaintenance(LocalDate.now());
        Followup fu = followupRepository.findByPatientIdOrderByDueDateAsc(patientAId).get(0);
        assertThat(fu.getStatus()).isEqualTo(FollowupStatus.REMINDED_48H);

        followupService.runFollowupMaintenance(LocalDate.now().plusDays(3));
        mockMvc.perform(get("/api/v1/followups/overdue")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("OVERDUE"));

        mockMvc.perform(post("/api/v1/followups/" + fu.getId() + "/missed-reason")
                        .header("Authorization", "Bearer " + patientAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\": \"TOO_FAR\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.missedReason").value("TOO_FAR"));

        mockMvc.perform(get("/api/v1/tasks")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").isNotEmpty());
    }

    private String registerOrLogin(String email, String password, String role, String name) throws Exception {
        if (!userRepository.existsByEmail(email)) {
            MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "email": "%s",
                                      "password": "%s",
                                      "role": "%s",
                                      "name": "%s"
                                    }
                                    """.formatted(email, password, role, name)))
                    .andExpect(status().isOk())
                    .andReturn();
            return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
        }
        return login(email, password);
    }

    private String login(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "%s",
                                  "password": "%s"
                                }
                                """.formatted(email, password)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private UUID ensureDoctor(String email, String name, MedicalSystem system) {
        return doctorRepository.findByUserEmail(email)
                .map(Doctor::getId)
                .orElseGet(() -> {
                    User user = userRepository.save(User.builder()
                            .email(email)
                            .passwordHash(passwordEncoder.encode("Password123!"))
                            .roleId("DOCTOR")
                            .build());
                    Doctor doc = doctorRepository.save(Doctor.builder()
                            .user(user)
                            .name(name)
                            .department(system.name())
                            .system(system)
                            .initials(name.substring(0, 2).toUpperCase())
                            .build());
                    return doc.getId();
                });
    }
}
