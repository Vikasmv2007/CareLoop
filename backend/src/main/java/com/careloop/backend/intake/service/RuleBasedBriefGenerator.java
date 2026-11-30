package com.careloop.backend.intake.service;

import com.careloop.backend.appointment.model.Appointment;
import com.careloop.backend.intake.model.Document;
import com.careloop.backend.intake.model.IntakeForm;
import com.careloop.backend.patient.model.Patient;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

@Component
public class RuleBasedBriefGenerator implements BriefGenerator {

    private static final Pattern EMERGENCY_WORDS = Pattern.compile(
            "chest pain|can't breathe|cannot breathe|breathless|unconscious|severe bleeding|stroke|suicid",
            Pattern.CASE_INSENSITIVE);

    @Override
    public String generatorType() {
        return "RULE_BASED";
    }

    @Override
    public List<GeneratedLine> generate(Patient patient, Appointment appointment, IntakeForm intakeForm, List<Document> reports) {
        List<GeneratedLine> lines = new ArrayList<>();

        lines.add(new GeneratedLine(
                "PATIENT_CONTEXT",
                String.format("Patient %s (Age %d) scheduled with %s on %s (%s).",
                        patient.getName(), patient.getAge(), appointment.getDoctor().getName(),
                        appointment.getAppointmentDate(), appointment.getSlot()),
                "Patient Profile & Appointment Record"
        ));

        if (patient.getAllergies() != null && !patient.getAllergies().isBlank()) {
            lines.add(new GeneratedLine(
                    "ALLERGIES",
                    "Recorded allergies: " + patient.getAllergies(),
                    "Patient Profile Allergy Registry"
            ));
        }

        if (patient.getConditions() != null && !patient.getConditions().isBlank()) {
            lines.add(new GeneratedLine(
                    "CONDITIONS",
                    "Known chronic conditions: " + patient.getConditions(),
                    "Patient Profile Medical History"
            ));
        }

        if (intakeForm != null) {
            lines.add(new GeneratedLine(
                    "CHIEF_COMPLAINT",
                    String.format("Reported symptom: %s (Duration: %s%s).",
                            intakeForm.getChiefComplaint(),
                            intakeForm.getDuration(),
                            intakeForm.getSeverity() != null && !intakeForm.getSeverity().isBlank()
                                    ? ", Severity: " + intakeForm.getSeverity() : ""),
                    "Patient Pre-Visit Intake Form"
            ));

            String redFlagText = EMERGENCY_WORDS.matcher(intakeForm.getChiefComplaint()).find()
                    ? "Urgent warning signs detected in patient intake complaint — immediate clinician review required."
                    : "No emergency red-flag keywords reported in intake; clinician must verify raw answers.";
            lines.add(new GeneratedLine(
                    "RED_FLAGS",
                    redFlagText,
                    "Patient Pre-Visit Intake Form"
            ));

            if (intakeForm.getCurrentMedicines() != null && !intakeForm.getCurrentMedicines().isBlank()) {
                lines.add(new GeneratedLine(
                        "CURRENT_MEDICINES",
                        "Patient-reported active medicines: " + intakeForm.getCurrentMedicines(),
                        "Patient Pre-Visit Intake Form"
                ));
            }

            if (intakeForm.getRecentChanges() != null && !intakeForm.getRecentChanges().isBlank()) {
                lines.add(new GeneratedLine(
                        "RECENT_CHANGES",
                        "Changes since last visit: " + intakeForm.getRecentChanges(),
                        "Patient Pre-Visit Intake Form"
                ));
            }

            if (intakeForm.getMedicalHistory() != null && !intakeForm.getMedicalHistory().isBlank()) {
                lines.add(new GeneratedLine(
                        "HISTORY",
                        "Additional history notes: " + intakeForm.getMedicalHistory(),
                        "Patient Pre-Visit Intake Form"
                ));
            }

            if ((intakeForm.getSleepPattern() != null && !intakeForm.getSleepPattern().isBlank())
                    || (intakeForm.getAppetite() != null && !intakeForm.getAppetite().isBlank())) {
                lines.add(new GeneratedLine(
                        "LIFESTYLE_NOTES",
                        String.format("Sleep: %s | Appetite: %s",
                                intakeForm.getSleepPattern() != null ? intakeForm.getSleepPattern() : "Not reported",
                                intakeForm.getAppetite() != null ? intakeForm.getAppetite() : "Not reported"),
                        "Patient Pre-Visit Intake Form"
                ));
            }

            if (intakeForm.getConcerns() != null && !intakeForm.getConcerns().isBlank()) {
                lines.add(new GeneratedLine(
                        "PATIENT_QUESTIONS",
                        "Questions for doctor: " + intakeForm.getConcerns(),
                        "Patient Pre-Visit Intake Form"
                ));
            }
        } else {
            lines.add(new GeneratedLine(
                    "INTAKE_STATUS",
                    "No pre-visit intake form submitted yet for this visit.",
                    "Intake Submission Check"
            ));
        }

        if (reports != null && !reports.isEmpty()) {
            String reportNames = reports.stream()
                    .map(Document::getOriginalFilename)
                    .reduce((a, b) -> a + ", " + b)
                    .orElse("");
            lines.add(new GeneratedLine(
                    "UPLOADED_REPORTS",
                    reports.size() + " uploaded report(s) attached for clinician review: " + reportNames,
                    "Patient Uploaded Reports"
            ));
        }

        return lines;
    }
}
