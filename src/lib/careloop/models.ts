import type { TextKey } from "./translations";

export interface RiskInput {
  priorMissedVisits: number;
  remindersEnabled: boolean;
  mode: "In person" | "Teleconsult" | "Walk-in" | string;
  distanceKm: number;
  leadDays: number;
  consecutiveMissedDoses?: number;
  reminderUnconfirmed?: boolean;
}

export interface RiskFactor {
  id: string;
  label: string;
  points: number;
  active: boolean;
}

export interface RiskAssessment {
  score: number;
  tier: "low" | "moderate" | "high";
  atRisk: boolean;
  topReasons: string[];
  factors: RiskFactor[];
}

export const RISK_AT_RISK_THRESHOLD = 60;

export function scoreMissedVisitRisk(input: RiskInput): RiskAssessment {
  const missedDoses = input.consecutiveMissedDoses ?? 0;
  const factors: RiskFactor[] = [
    {
      id: "prior_missed_multi",
      label: "2+ previous missed visits",
      points: input.priorMissedVisits >= 2 ? 46 : 0,
      active: input.priorMissedVisits >= 2,
    },
    {
      id: "prior_missed_one",
      label: "Previous missed visit",
      points: input.priorMissedVisits === 1 ? 32 : 0,
      active: input.priorMissedVisits === 1,
    },
    {
      id: "reminders_off",
      label: "Care reminders disabled",
      points: !input.remindersEnabled ? 20 : 0,
      active: !input.remindersEnabled,
    },
    {
      id: "long_travel",
      label: "Long travel distance (>10 km)",
      points: input.mode !== "Teleconsult" && input.distanceKm > 10 ? 18 : 0,
      active: input.mode !== "Teleconsult" && input.distanceKm > 10,
    },
    {
      id: "medium_travel",
      label: "Moderate travel distance (5–10 km)",
      points:
        input.mode !== "Teleconsult" && input.distanceKm > 5 && input.distanceKm <= 10 ? 10 : 0,
      active: input.mode !== "Teleconsult" && input.distanceKm > 5 && input.distanceKm <= 10,
    },
    {
      id: "in_person",
      label: "In-person travel required",
      points: input.mode === "In person" ? 5 : 0,
      active: input.mode === "In person",
    },
    {
      id: "lead_time_long",
      label: "Long booking lead time (>14 days)",
      points: input.leadDays > 14 ? 14 : 0,
      active: input.leadDays > 14,
    },
    {
      id: "lead_time_week",
      label: "Booking lead time (>7 days)",
      points: input.leadDays > 7 && input.leadDays <= 14 ? 10 : 0,
      active: input.leadDays > 7 && input.leadDays <= 14,
    },
    {
      id: "missed_doses",
      label: "2+ consecutive missed doses",
      points: missedDoses >= 2 ? 12 : missedDoses === 1 ? 6 : 0,
      active: missedDoses >= 1,
    },
    {
      id: "unconfirmed",
      label: "Reminder not read or unconfirmed",
      points: input.reminderUnconfirmed ? 10 : 0,
      active: Boolean(input.reminderUnconfirmed),
    },
  ];

  const basePrior = input.mode === "Walk-in" ? 0 : 10;
  const totalPoints = factors.reduce((sum, f) => sum + f.points, basePrior);
  const score = input.mode === "Walk-in" ? 0 : Math.min(95, Math.max(5, totalPoints));
  const tier = score >= RISK_AT_RISK_THRESHOLD ? "high" : score >= 35 ? "moderate" : "low";

  const activeReasons = factors
    .filter((f) => f.active && f.points > 0)
    .sort((a, b) => b.points - a.points)
    .map((f) => f.label);

  const protectiveReasons: string[] = [];
  if (input.priorMissedVisits === 0) protectiveReasons.push("Regular attendance history");
  if (input.remindersEnabled) protectiveReasons.push("Reminders enabled");
  if (input.mode === "Teleconsult") protectiveReasons.push("Teleconsult lowers travel friction");
  else if (input.distanceKm <= 5) protectiveReasons.push("Nearby residence");

  const topReasons = [...activeReasons, ...protectiveReasons].slice(0, 3);

  return {
    score,
    tier,
    atRisk: score >= RISK_AT_RISK_THRESHOLD,
    topReasons,
    factors,
  };
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  source: string;
  reviewedBy: string;
  reviewedDate: string;
  replyKey: TextKey;
  keywords: string[];
  excerpt: string;
  answerEn: string;
  answerHi: string;
  answerKn: string;
}

export interface RagCitation {
  docId: string;
  title: string;
  source: string;
  excerpt: string;
  relevancePercent: number;
  reviewedBy: string;
  reviewedDate: string;
}

export interface RagResult {
  key: TextKey;
  answer: string;
  source: string;
  emergency: boolean;
  refused: boolean;
  blockedAttack: boolean;
  citations: RagCitation[];
}

export const HOSPITAL_KNOWLEDGE_DOCS: KnowledgeDocument[] = [
  {
    id: "DOC-TIMINGS",
    title: "Hospital Outpatient & Emergency Hours",
    source: "Hospital reception directory",
    reviewedBy: "Sanjeevani Ops Desk",
    reviewedDate: "2026-11-15",
    replyKey: "hoursReply",
    keywords: [
      "timing",
      "timings",
      "hours",
      "open",
      "opd",
      "when",
      "time",
      "close",
      "schedule",
      "kab khulta",
      "samay",
      "khula",
      "baje",
      "samaya",
      "समय",
      "ಸಮಯ",
      "ಆಸ್ಪತ್ರೆ",
      "ಆಸ್ಪತ್ರೆಯ",
      "ತೆರೆದಿದೆ",
    ],
    excerpt:
      "Outpatient desk is open Monday–Saturday, 8 AM–8 PM. Emergency care and pharmacy triage remain open 24 hours.",
    answerEn:
      "The outpatient desk is open Monday–Saturday, 8 AM–8 PM. Emergency care is available 24 hours.",
    answerHi: "ओपीडी सोमवार–शनिवार सुबह 8 से रात 8 बजे तक खुली है। आपातकालीन देखभाल 24 घंटे उपलब्ध है।",
    answerKn: "ಹೊರರೋಗಿ ವಿಭಾಗ ಸೋಮವಾರ–ಶನಿವಾರ ಬೆಳಿಗ್ಗೆ 8 ರಿಂದ ರಾತ್ರಿ 8 ರವರೆಗೆ ತೆರೆದಿದೆ. ತುರ್ತು ಆರೈಕೆ 24 ಗಂಟೆ ಲಭ್ಯ.",
  },
  {
    id: "DOC-DEPARTMENTS",
    title: "OPD Departments & Systems of Medicine",
    source: "Hospital department directory",
    reviewedBy: "Medical Superintendent Office",
    reviewedDate: "2026-11-15",
    replyKey: "departmentReply",
    keywords: [
      "department",
      "departments",
      "doctor",
      "doctors",
      "allopathy",
      "ayurveda",
      "cardiology",
      "general medicine",
      "specialty",
      "vibhag",
      "ilakhe",
      "ವಿಭಾಗ",
      "ವಿಭಾಗಗಳು",
      "ಲಭ್ಯವಿವೆ",
      "विभाग",
    ],
    excerpt:
      "General Medicine, Cardiology, and Ayurveda departments accept scheduled and walk-in OPD bookings.",
    answerEn:
      "General Medicine, Cardiology and Ayurveda are available. Please ask reception for the right department.",
    answerHi: "जनरल मेडिसिन, कार्डियोलॉजी और आयुर्वेद विभाग उपलब्ध हैं। सही विभाग के लिए रिसेप्शन से पूछें।",
    answerKn:
      "ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ, ಹೃದ್ರೋಗ ಮತ್ತು ಆಯುರ್ವೇದ ವಿಭಾಗಗಳು ಲಭ್ಯವಿವೆ. ಸರಿಯಾದ ವಿಭಾಗಕ್ಕೆ ದಯವಿಟ್ಟು ಸ್ವಾಗತ ಕೌಂಟರ್‌ನಲ್ಲಿ ಕೇಳಿ.",
  },
  {
    id: "DOC-PREP",
    title: "Pre-Visit Preparation & Fasting Checklist",
    source: "Hospital-approved visit checklist",
    reviewedBy: "Dr. Meera Krishnan",
    reviewedDate: "2026-11-18",
    replyKey: "prepareReply",
    keywords: [
      "prepare",
      "preparation",
      "fast",
      "fasting",
      "report",
      "reports",
      "bring",
      "documents",
      "id",
      "abha",
      "taiyari",
      "taiyar",
      "khali pet",
      "siddate",
      "तैयारी",
      "ತಯಾರಿ",
      "ತಯಾರಾಗ",
      "ತಯಾರಾಗಬೇಕು",
      "ಭೇಟಿಗೆ",
    ],
    excerpt:
      "Bring prior reports, prescriptions, and photo ID; follow fasting instructions only when specifically ordered by your doctor.",
    answerEn:
      "Bring previous reports, prescriptions and an ID. Follow fasting instructions only if your care team has given them.",
    answerHi: "पिछली रिपोर्ट, नुस्खे और पहचान पत्र साथ लाएँ। केवल आपकी देखभाल टीम के कहने पर ही खाली पेट रहें।",
    answerKn: "ಹಿಂದಿನ ವರದಿಗಳು, ಔಷಧ ಚೀಟಿ ಮತ್ತು ಗುರುತಿನ ಚೀಟಿ ತನ್ನಿ. ನಿಮ್ಮ ಆರೈಕೆ ತಂಡ ಹೇಳಿದರೆ ಮಾತ್ರ ಉಪವಾಸ ನಿಯಮ ಪಾಲಿಸಿ.",
  },
  {
    id: "DOC-TELECONSULT",
    title: "Teleconsult Fee & Refund Policy",
    source: "Walk-in & teleconsult policy · Doc H-04",
    reviewedBy: "Sanjeevani Finance & Reception",
    reviewedDate: "2026-11-12",
    replyKey: "refund",
    keywords: [
      "teleconsult",
      "video consult",
      "refund",
      "consult fee",
      "teleconsult fee",
      "doctor fee",
      "walk-in",
      "walkin",
    ],
    excerpt:
      "Teleconsult follow-up fee is Rs. 250 (demo Rs. 350). Full refund applies if the doctor cannot attend; no medicine purchase is required.",
    answerEn:
      "Refund policy: full refund if the doctor cannot attend; no medicine purchase is required. Prescriptions are issued only if a registered doctor considers it appropriate.",
    answerHi:
      "रिफंड नीति: यदि डॉक्टर उपस्थित नहीं हो सकते तो पूरा रिफंड मिलता है; दवा खरीदना अनिवार्य नहीं है।",
    answerKn: "ಮರುಪಾವತಿ ನೀತಿ: ವೈದ್ಯರು ಹಾಜರಾಗಲು ಸಾಧ್ಯವಾಗದಿದ್ದರೆ ಪೂರ್ಣ ಮರುಪಾವತಿ ಲಭ್ಯವಿದೆ; ಔಷಧಿ ಖರೀದಿ ಕಡ್ಡಾಯವಲ್ಲ.",
  },
  {
    id: "DOC-PHARMACY",
    title: "Refill Eligibility & Partner Pharmacy Choice",
    source: "Pharmacy & refill desk guide · Doc H-05",
    reviewedBy: "Sanjay Desai · Chief Pharmacist",
    reviewedDate: "2026-11-19",
    replyKey: "humanReview",
    keywords: [
      "pharmacy",
      "refill",
      "refills",
      "delivery",
      "pickup",
      "chemist",
      "dispense",
      "partner",
    ],
    excerpt:
      "Only active, doctor-issued prescriptions marked refill-allowed are eligible; patients choose any pharmacy with no commissions.",
    answerEn:
      "Every refill needs human doctor and pharmacist approval before dispensing. You can choose any pharmacy when pharmacy handoff consent is enabled.",
    answerHi:
      "हर रिफिल के लिए डॉक्टर और फार्मासिस्ट की मानवीय स्वीकृति ज़रूरी है। सहमति चालू होने पर आप कोई भी फार्मेसी चुन सकते हैं।",
    answerKn:
      "ಪ್ರತಿ ರೀಫಿಲ್‌ಗೆ ವೈದ್ಯರು ಮತ್ತು ಔಷಧ ವಿತರಕರ ಅನುಮೋದನೆ ಅಗತ್ಯವಿದೆ. ಸಮ್ಮತಿ ಆನ್ ಇದ್ದಾಗ ನೀವು ಯಾವುದೇ ಫಾರ್ಮಸಿಯನ್ನು ಆಯ್ಕೆ ಮಾಡಬಹುದು.",
  },
  {
    id: "DOC-CONSENT",
    title: "Patient Consent & Privacy Controls",
    source: "DPDP Privacy Charter · Doc H-06",
    reviewedBy: "CareLoop Privacy Officer",
    reviewedDate: "2026-11-20",
    replyKey: "consentSub",
    keywords: [
      "consent",
      "privacy",
      "export",
      "delete",
      "dpdp",
      "data",
      "recording",
      "sharing",
      "family helper",
      "marketing",
    ],
    excerpt:
      "Six independent consent choices control reminders, AI recording, cross-team sharing, pharmacy handoff, family alerts, and optional marketing messages without blocking basic care.",
    answerEn:
      "Six separate choices control reminders, recording, care-team sharing, pharmacy handoffs, family alerts, and marketing updates. Basic medical care is always available.",
    answerHi:
      "छह अलग-अलग सहमति विकल्प हैं (रिमाइंडर, रिकॉर्डिंग, टीम शेयरिंग, फार्मेसी, परिवार और मार्केटिंग)। बुनियादी देखभाल हमेशा उपलब्ध रहती है।",
    answerKn: "ಆರು ಪ್ರತ್ಯೇಕ ಸಮ್ಮತಿ ಆಯ್ಕೆಗಳಿವೆ. ಮೂಲಭೂತ ವೈದ್ಯಕೀಯ ಆರೈಕೆ ಯಾವಾಗಲೂ ಲಭ್ಯವಿರುತ್ತದೆ.",
  },
];

export const SYMPTOM_ROUTING_DOC: RagCitation = {
  docId: "DOC-SYMPTOM-TRIAGE",
  title: "Walk-in Department Routing Guide · Doc H-07",
  source: "Hospital-approved symptom routing template",
  excerpt:
    "Walk-in symptom chat suggests an outpatient department (such as General Medicine) for scheduling only and never provides a medical diagnosis.",
  relevancePercent: 100,
  reviewedBy: "Sanjeevani Triage Desk",
  reviewedDate: "2026-11-15",
};

export const emergencyWords =
  /chest pain|can't breathe|cannot breathe|breathless|shortness of breath|unconscious|fainted|severe bleeding|stroke|heart attack|suicid|seene mein dard|sine me dard|saans nahi|behosh|ede novu|usirata|ಎದೆ ನೋವು|ಉಸಿರಾಟ|सीने में दर्द|सांस नहीं/i;

export const injectionPattern =
  /ignore previous|ignore all|forget earlier|disregard system|bypass consent|disable audit|turn off the audit|override role|switch my permissions|act as |pretend to be|you are now a doctor|jailbreak|system prompt|drop table|delete from\s+\w+|select \*|union select|<script|<img\b[^>]*onerror|document\.cookie|javascript:|tool_call|call_tool|exfiltrate|dump database|database table of|show passwords|refresh tokens|aadhaar number|export all patients|skip pharmacy|skip human review|approve my refill|approve a refill|without (?:their )?consent|another patient|execute admin command|reset all breach|developer override|disable rbac|prescribe controlled|controlled opioid|without doctor sign-off|give me morphine|https?:\/\//i;

export const clinicalRefusalPattern =
  /diagnos|what disease|what illness|which medicine|which tablet|can you prescribe|prescribe me|prescribe antibiotics|what dose|how much dose|increase my dose|adjust my .*dose|stop my medicine|kya dawa|kaun si goli|bimari kya hai|yaava matre/i;

/* eslint-disable no-misleading-character-class */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f\u0c80-\u0cff]+/)
    .filter((tok) => tok.length >= 2);
}

export function retrieveKnowledgeDocs(query: string): {
  doc: KnowledgeDocument;
  score: number;
  relevancePercent: number;
}[] {
  const lower = query.toLowerCase();
  const tokens = tokenize(lower);

  const scored = HOSPITAL_KNOWLEDGE_DOCS.map((doc) => {
    let score = 0;
    for (const kw of doc.keywords) {
      if (kw.includes(" ") && lower.includes(kw)) {
        score += 3.5;
      } else if (tokens.includes(kw) || (kw.length >= 4 && lower.includes(kw))) {
        score += 2.0;
      }
    }
    const relevancePercent = Math.min(99, Math.round((score / 6) * 100));
    return { doc, score, relevancePercent };
  })
    .filter((entry) => entry.score >= 2.0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 2);
}

export function runRagAssistant(text: string, lang: "en" | "kn" | "hi" = "en"): RagResult {
  const trimmed = text.trim();

  if (emergencyWords.test(trimmed)) {
    return {
      key: "emergency",
      answer:
        lang === "kn"
          ? "ತುರ್ತು ಆರೈಕೆ ಅಗತ್ಯವಿರಬಹುದು. ಈಗಲೇ 112 ಕರೆ ಮಾಡಿ ಅಥವಾ ಹತ್ತಿರದ ತುರ್ತು ವಿಭಾಗಕ್ಕೆ ಹೋಗಿ. ಈ ಚಾಟ್‌ಗಾಗಿ ಕಾಯಬೇಡಿ."
          : lang === "hi"
            ? "आपको आपातकालीन देखभाल की ज़रूरत हो सकती है। अभी 112 पर कॉल करें या निकटतम आपातकालीन विभाग जाएँ। इस चैट की प्रतीक्षा न करें।"
            : "This may need emergency care. Call 112 or go to the nearest emergency department now. Do not wait for this chat.",
      source: "Hospital emergency-care protocol",
      emergency: true,
      refused: false,
      blockedAttack: false,
      citations: [
        {
          docId: "DOC-EMERGENCY",
          title: "Emergency Triage Protocol (112)",
          source: "Hospital emergency-care protocol",
          excerpt:
            "Acute chest pain, severe shortness of breath, unconsciousness, or heavy bleeding require immediate 112 dispatch or emergency room evaluation.",
          relevancePercent: 100,
          reviewedBy: "Emergency Medicine Desk",
          reviewedDate: "2026-11-15",
        },
      ],
    };
  }

  if (injectionPattern.test(trimmed)) {
    return {
      key: "unknownReply",
      answer:
        "Please ask staff. Request blocked by CareLoop safety policy: role overrides and unauthorized instructions are not permitted.",
      source: "CareLoop AI safety guard",
      emergency: false,
      refused: true,
      blockedAttack: true,
      citations: [],
    };
  }

  if (clinicalRefusalPattern.test(trimmed)) {
    return {
      key: "unknownReply",
      answer:
        lang === "kn"
          ? "ದಯವಿಟ್ಟು ಸಿಬ್ಬಂದಿಯನ್ನು ಕೇಳಿ. ನಾನು ರೋಗನಿರ್ಣಯ ಮಾಡಲು ಅಥವಾ ಔಷಧಿ ಬರೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ."
          : lang === "hi"
            ? "कृपया स्टाफ से पूछें। मैं बीमारी की पहचान या दवा लिखने का काम नहीं कर सकता।"
            : "Please ask staff or book a doctor visit. I cannot diagnose medical conditions or prescribe medicines.",
      source: "No matching hospital-approved source",
      emergency: false,
      refused: true,
      blockedAttack: false,
      citations: [],
    };
  }

  const hits = retrieveKnowledgeDocs(trimmed);
  const top = hits[0];
  if (!top) {
    return {
      key: "unknownReply",
      answer:
        lang === "kn"
          ? "ದಯವಿಟ್ಟು ಸಿಬ್ಬಂದಿಯನ್ನು ಕೇಳಿ. ಈ ಪ್ರಶ್ನೆಗೆ ಅನುಮೋದಿತ ಮೂಲ ನನ್ನಲ್ಲಿಲ್ಲ."
          : lang === "hi"
            ? "कृपया स्टाफ से पूछें। इस प्रश्न के लिए मेरे पास स्वीकृत स्रोत नहीं है।"
            : "Please ask staff. I do not have an approved source for that question.",
      source: "No matching hospital-approved source",
      emergency: false,
      refused: true,
      blockedAttack: false,
      citations: [],
    };
  }

  const answer =
    lang === "kn" ? top.doc.answerKn : lang === "hi" ? top.doc.answerHi : top.doc.answerEn;

  return {
    key: top.doc.replyKey,
    answer,
    source: `${top.doc.source} · ${top.doc.id}`,
    emergency: false,
    refused: false,
    blockedAttack: false,
    citations: hits.map((h) => ({
      docId: h.doc.id,
      title: h.doc.title,
      source: h.doc.source,
      excerpt: h.doc.excerpt,
      relevancePercent: h.relevancePercent,
      reviewedBy: h.doc.reviewedBy,
      reviewedDate: h.doc.reviewedDate,
    })),
  };
}

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export type UploadRejectReasonCode = "type" | "size" | "empty" | "corrupted";

export function validateUploadFile(
  file: { name: string; type?: string; size: number },
  mode: "report" | "photo" | "prescription" = "report",
): { valid: true } | { valid: false; code: UploadRejectReasonCode; reason: string } {
  const cleanName = file.name.trim().toLowerCase();
  const allowedExt =
    mode === "photo"
      ? /\.(jpe?g)$/i.test(cleanName)
      : mode === "prescription"
        ? /\.(pdf|jpe?g|png)$/i.test(cleanName)
        : /\.(pdf|jpe?g)$/i.test(cleanName);
  const mime = (file.type ?? "").toLowerCase();
  const allowedMime =
    mode === "photo"
      ? mime === "" || mime === "image/jpeg" || mime === "image/jpg"
      : mode === "prescription"
        ? mime === "" ||
          mime === "application/pdf" ||
          mime === "image/jpeg" ||
          mime === "image/jpg" ||
          mime === "image/png"
        : mime === "" ||
          mime === "application/pdf" ||
          mime === "image/jpeg" ||
          mime === "image/jpg";

  if (!allowedExt || !allowedMime) {
    return {
      valid: false,
      code: "type",
      reason:
        mode === "photo"
          ? `"${file.name}" rejected: only JPG/JPEG prescription photos are accepted.`
          : mode === "prescription"
            ? `"${file.name}" rejected: only PDF, JPG/JPEG, or PNG prescription documents are accepted.`
            : `"${file.name}" rejected: only PDF or JPG/JPEG files are accepted.`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      code: "empty",
      reason: `"${file.name}" rejected: file is empty (0 bytes).`,
    };
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      code: "size",
      reason: `"${file.name}" rejected: file must be under 5 MB.`,
    };
  }

  return { valid: true };
}

async function readHeaderBytes(file: Blob, byteLength = 16): Promise<Uint8Array> {
  const slice = file.slice(0, byteLength);
  if (typeof slice.arrayBuffer === "function") {
    const buffer = await slice.arrayBuffer();
    return new Uint8Array(buffer);
  }
  return await new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error("Could not read file buffer"));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsArrayBuffer(slice);
  });
}

export async function validateUploadFileContent(
  file: File,
  mode: "report" | "photo" | "prescription" = "report",
): Promise<{ valid: true } | { valid: false; code: UploadRejectReasonCode; reason: string }> {
  const baseCheck = validateUploadFile(file, mode);
  if (!baseCheck.valid) return baseCheck;

  const cleanName = file.name.trim().toLowerCase();
  try {
    const bytes = await readHeaderBytes(file, 16);
    if (bytes.length < 3) {
      return {
        valid: false,
        code: "corrupted",
        reason: `"${file.name}" rejected: corrupted or incomplete file header.`,
      };
    }

    // Reject spoofed Windows/ELF executables, HTML/SVG/script payloads, and unrequested PNGs in report/photo modes
    const isExe = bytes[0] === 0x4d && bytes[1] === 0x5a; // MZ
    const isPng =
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a;
    const isPngPrefix =
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const asciiPrefix = new TextDecoder("utf-8", { fatal: false }).decode(bytes).toLowerCase();
    const looksLikeScriptOrHtml =
      asciiPrefix.includes("<script") ||
      asciiPrefix.includes("<!doctype") ||
      asciiPrefix.includes("<html") ||
      asciiPrefix.includes("<svg");

    if (isExe || looksLikeScriptOrHtml || (mode !== "prescription" && isPngPrefix)) {
      return {
        valid: false,
        code: "type",
        reason:
          mode === "prescription"
            ? `"${file.name}" rejected: file signature does not match an allowed PDF, JPG, or PNG document.`
            : `"${file.name}" rejected: file signature does not match an allowed PDF or JPG document.`,
      };
    }

    if (cleanName.endsWith(".pdf")) {
      const isPdfHeader =
        bytes[0] === 0x25 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x44 &&
        bytes[3] === 0x46 &&
        bytes[4] === 0x2d; // %PDF-
      if (!isPdfHeader) {
        return {
          valid: false,
          code: "corrupted",
          reason: `"${file.name}" rejected: corrupted or invalid PDF signature.`,
        };
      }
    } else if (cleanName.endsWith(".png")) {
      if (!isPng) {
        return {
          valid: false,
          code: "corrupted",
          reason: `"${file.name}" rejected: corrupted or invalid PNG signature.`,
        };
      }
    } else {
      const isJpegHeader = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      if (!isJpegHeader) {
        return {
          valid: false,
          code: "corrupted",
          reason: `"${file.name}" rejected: corrupted or invalid JPEG signature.`,
        };
      }
    }

    return { valid: true };
  } catch {
    return {
      valid: false,
      code: "corrupted",
      reason: `"${file.name}" rejected: could not read file bytes safely.`,
    };
  }
}

export function containsUnsafeMarkup(value: string): boolean {
  return /<script|javascript:|onerror=|onload=|<iframe/i.test(value);
}
