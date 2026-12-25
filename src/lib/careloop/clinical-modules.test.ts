import assert from "node:assert/strict";
import test from "node:test";
import { AYURVEDA_LIBRARY_ARTICLES, filterAyurvedaLibrary } from "./ayurveda-library";
import { generateStructuredDoctorBrief, isRecordEmpty } from "./clinical-brief";
import {
  computePrescriptionSignature,
  createDoctorProfileFromAuth,
  createInitialPatientRecords,
  createTicketId,
  formatDoctorDisplayName,
  getInitials,
  validatePrescriptionDraft,
  validateSupportTicket,
  type PatientClinicalRecord,
  type PrescriptionMedicineItem,
} from "./clinical-records";

function makeMed(overrides: Partial<PrescriptionMedicineItem> = {}): PrescriptionMedicineItem {
  return {
    id: "m-1",
    medicineName: "Metformin",
    medicineType: "Tablet",
    strength: "500 mg",
    dosage: "1 tablet",
    frequency: "Twice daily",
    route: "Oral",
    duration: "30 days",
    quantity: "60 tablets",
    foodTiming: "After food",
    instructions: "Take with water",
    ...overrides,
  };
}

test("dynamic doctor identity helpers never fall back to hardcoded Dr. Meera", () => {
  assert.equal(formatDoctorDisplayName("Rahul Kumar", "doctor", true), "Dr. Rahul Kumar");
  assert.equal(formatDoctorDisplayName("Dr. Rahul Kumar", "doctor", true), "Dr. Rahul Kumar");
  assert.equal(
    formatDoctorDisplayName("Vaidya Ananya Iyer", "ayurveda", true),
    "Vaidya Ananya Iyer",
  );
  assert.equal(formatDoctorDisplayName("", "doctor", true), "Doctor");
  assert.equal(formatDoctorDisplayName("", "ayurveda", true), "Ayurvedic Practitioner");
  assert.equal(getInitials("Dr. Rahul Kumar"), "RK");
  assert.equal(getInitials("Vaidya Kavya"), "KA");

  const profileA = createDoctorProfileFromAuth({
    id: "doc-101",
    name: "Rahul Kumar",
    email: "rahul@hospital.org",
    role: "doctor",
    qualifications: "MBBS, MD",
    registrationNumber: "KMC-90001",
  });
  assert.equal(profileA.id, "doc-101");
  assert.equal(profileA.name, "Dr. Rahul Kumar");
  assert.equal(profileA.system, "Allopathy");
  assert.equal(profileA.initials, "RK");
  assert.equal(profileA.qualifications, "MBBS, MD");
  assert.equal(profileA.registrationNumber, "KMC-90001");
  assert.equal(profileA.isCustom, true);

  const profileB = createDoctorProfileFromAuth({
    name: "Meenakshi Rao",
    email: "meenakshi@ayush.org",
    role: "ayurveda",
  });
  assert.equal(profileB.id, "ayurveda-meenakshi-ayush-org");
  assert.equal(profileB.system, "Ayurveda");
  assert.equal(profileB.department, "Ayurveda OPD");
  assert.notEqual(profileA.id, profileB.id);
});

test("AI Doctor Brief populates structured sections, risk flags, and dynamic doctor identity", () => {
  const patients = createInitialPatientRecords("2026-12-25");
  const ananya = patients.find((p) => p.id === "pat-ananya")!;
  assert.ok(ananya);

  const brief = generateStructuredDoctorBrief({
    patient: ananya,
    doctorId: "doc-rahul",
    doctorName: "Dr. Rahul Kumar",
    intake: {
      complaint: "Persistent fatigue and mild shortness of breath on stairs",
      duration: "5 days",
      concerns: "Can we review my evening glucose readings?",
    },
    medicines: [
      {
        id: "med-1",
        name: "Metformin",
        dose: "500 mg",
        frequency: "Twice daily",
        timing: "After food",
        duration: "30 days",
        system: "Allopathy",
        active: true,
        refill: true,
        status: "missed",
        misses: 2,
      },
      {
        id: "med-2",
        name: "Guduchi",
        dose: "250 mg",
        frequency: "Once daily",
        timing: "After food",
        duration: "30 days",
        system: "Ayurveda",
        active: true,
        refill: true,
        status: "taken",
        misses: 0,
      },
    ],
    now: new Date("2026-12-25T10:00:00.000Z"),
  });

  assert.equal(brief.status, "completed");
  assert.equal(brief.generatedForDoctorId, "doc-rahul");
  assert.equal(brief.generatedForDoctorName, "Dr. Rahul Kumar");
  assert.equal(brief.generatedAt, "2026-12-25T10:00:00.000Z");
  assert.equal(brief.patientDemographics.name, "Ananya Sharma");
  assert.equal(brief.allergies, "Penicillin");
  assert.ok(brief.editableSummary.includes("Dr. Rahul Kumar"));
  assert.ok(!brief.editableSummary.includes("Dr. Meera"));
  assert.ok(brief.potentialRisks.some((r) => r.severity === "high" && /red-flag/i.test(r.title)));
  assert.ok(brief.potentialRisks.some((r) => r.severity === "high" && /Penicillin/i.test(r.title)));
  assert.ok(brief.potentialRisks.some((r) => /Concurrent modern & Ayurvedic/i.test(r.title)));
  assert.ok(brief.potentialRisks.some((r) => /Missed doses/i.test(r.title)));
  assert.match(brief.disclaimer, /does not diagnose, prescribe/i);
});

test("AI Doctor Brief honestly reports missing data without fabricating facts", () => {
  const emptyPatient: PatientClinicalRecord = {
    id: "pat-empty",
    name: "New Patient",
    age: 29,
    phone: "+91 90000 00000",
    allergies: "",
    conditions: "",
    medicalHistory: [],
    currentSymptoms: [],
    routine: "",
    assignedDoctorIds: ["doc-1"],
    vitals: [],
    reports: [],
    previousConsultations: [],
  };
  assert.equal(isRecordEmpty(emptyPatient), true);
  assert.equal(isRecordEmpty(emptyPatient, { complaint: "Headache" }), false);

  const brief = generateStructuredDoctorBrief({
    patient: emptyPatient,
    doctorId: "doc-1",
    doctorName: "Dr. Rahul Kumar",
  });
  assert.equal(brief.chiefComplaints.length, 0);
  assert.equal(brief.vitalSigns.length, 0);
  assert.equal(brief.existingMedications.length, 0);
  assert.ok(brief.missingDataNotes.length >= 5);
  assert.match(brief.allergies, /Not documented/i);
  assert.ok(brief.potentialRisks.some((r) => /unverified/i.test(r.title)));
});

test("prescription validation enforces required fields, Penicillin allergy safety, and future follow-up", () => {
  const valid = validatePrescriptionDraft({
    patientName: "Ananya Sharma",
    doctorName: "Dr. Rahul Kumar",
    diagnosis: "Type 2 diabetes review",
    items: [makeMed()],
    allergies: "Penicillin",
    followUpDate: "2027-01-05",
    todayIso: "2026-12-25",
  });
  assert.deepEqual(valid, { valid: true });

  const allergyBlocked = validatePrescriptionDraft({
    patientName: "Ananya Sharma",
    doctorName: "Dr. Rahul Kumar",
    diagnosis: "Acute sinusitis",
    items: [makeMed({ medicineName: "Amoxicillin" })],
    allergies: "Penicillin",
    todayIso: "2026-12-25",
  });
  assert.equal(allergyBlocked.valid, false);
  if (!allergyBlocked.valid) {
    assert.ok(allergyBlocked.errors.some((e) => /Penicillin allergy/i.test(e)));
  }

  const pastFollowUp = validatePrescriptionDraft({
    patientName: "Ananya Sharma",
    doctorName: "Dr. Rahul Kumar",
    diagnosis: "Follow-up",
    items: [makeMed()],
    followUpDate: "2026-12-20",
    todayIso: "2026-12-25",
  });
  assert.equal(pastFollowUp.valid, false);
  if (!pastFollowUp.valid) {
    assert.ok(pastFollowUp.errors.some((e) => /cannot be in the past/i.test(e)));
  }

  const sig1 = computePrescriptionSignature({
    patientId: "pat-1",
    doctorId: "doc-1",
    diagnosis: "Type 2 Diabetes",
    followUpDate: "2027-01-10",
    items: [makeMed()],
  });
  const sig2 = computePrescriptionSignature({
    patientId: "pat-1",
    doctorId: "doc-1",
    diagnosis: "  type 2 diabetes ",
    followUpDate: "2027-01-10",
    items: [makeMed({ medicineName: "metformin " })],
  });
  assert.equal(sig1, sig2);
});

test("Ayurvedic knowledge library exposes 11 evidence-aware topics with filtering", () => {
  assert.equal(AYURVEDA_LIBRARY_ARTICLES.length, 11);
  const interactionHits = filterAyurvedaLibrary("warfarin", "All");
  assert.equal(interactionHits.length, 1);
  assert.equal(interactionHits[0]?.id, "ayu-interactions");

  const safetyOnly = filterAyurvedaLibrary("", "Safety & Evidence");
  assert.ok(safetyOnly.length >= 3);
  assert.ok(safetyOnly.every((a) => a.category === "Safety & Evidence"));

  const none = filterAyurvedaLibrary("zzzz-no-such-term", "All");
  assert.equal(none.length, 0);
});

test("support ticket validation and ID generation", () => {
  const id = createTicketId(new Date("2026-12-25T08:00:00Z"));
  assert.match(id, /^CL-TKT-20261225-[A-Z0-9]{4}$/);

  const ok = validateSupportTicket({
    userName: "Dr. Rahul Kumar",
    contactEmail: "rahul@careloop.org",
    subject: "Calendar sync issue",
    description: "Follow-up slots are delayed after saving a prescription.",
  });
  assert.deepEqual(ok, { valid: true });

  const bad = validateSupportTicket({
    userName: "",
    contactEmail: "not-an-email",
    subject: "Hi",
    description: "Short",
  });
  assert.equal(bad.valid, false);
  if (!bad.valid) {
    assert.equal(bad.errors.length, 4);
  }
});
