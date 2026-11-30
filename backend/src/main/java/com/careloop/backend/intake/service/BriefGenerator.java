package com.careloop.backend.intake.service;

import com.careloop.backend.appointment.model.Appointment;
import com.careloop.backend.intake.model.Document;
import com.careloop.backend.intake.model.IntakeForm;
import com.careloop.backend.patient.model.Patient;

import java.util.List;

public interface BriefGenerator {

    record GeneratedLine(String category, String content, String source) {}

    String generatorType();

    List<GeneratedLine> generate(Patient patient, Appointment appointment, IntakeForm intakeForm, List<Document> reports);
}
