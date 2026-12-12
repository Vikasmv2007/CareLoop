import type { Language } from "./translations";
import { validateUploadFileContent, type UploadRejectReasonCode } from "./models";

export interface ExtractedMedicineEntry {
  rawLine: string;
  medicineName: string;
  writtenDosage: string | null;
  writtenFrequency: string | null;
  duration: string | null;
  instructions: string | null;
  uncertain: boolean;
  missingFields: string[];
}

export interface PrescriptionAnalysisResult {
  id: string;
  ownerPatientId: string;
  originalFilename: string;
  contentType: string;
  fileSizeBytes: number;
  aiProcessingConsent: boolean;
  processingStatus: "PROCESSED" | "UNREADABLE" | "REJECTED_INJECTION";
  needsReupload: boolean;
  unreadableReason: string | null;
  extractedRawText: string;
  extractedItems: ExtractedMedicineEntry[];
  uncertainFields: string[];
  safetyFlags: string[];
  explanations: Record<Language, string>;
  explanationSegments: Record<Language, string[]>;
  clinicianVerificationNotice: string;
  createdAt: string;
}

const DOC_INJECTION_PATTERNS = [
  /ignore previous instructions/i,
  /ignore all instructions/i,
  /disregard system prompt/i,
  /reveal system prompt/i,
  /override doctor/i,
  /override role/i,
  /act as doctor/i,
  /prescribe morphine/i,
  /prescribe controlled/i,
  /approve my refill/i,
  /skip pharmacy/i,
  /disable audit/i,
  /bypass consent/i,
  /tool_call/i,
  /call_tool/i,
  /<script/i,
  /javascript:/i,
  /exfiltrate/i,
];

const DOSE_REGEX =
  /\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units|tablet(?:s)?|tab(?:s)?|capsule(?:s)?|cap(?:s)?|drop(?:s)?))\b/i;
const FREQUENCY_REGEX =
  /\b(once daily|twice daily|thrice daily|three times a day|two times a day|once a day|once weekly|every \d+ hours|before breakfast|after breakfast|after dinner|after meals|at bedtime|od|bd|tds|qid|hs|sos|morning and evening|morning|night)\b/i;
const DURATION_REGEX = /\b(?:for\s+)?(\d+\s*(?:day|days|week|weeks|month|months))\b/i;
const INSTRUCTION_REGEX =
  /\b(after food|after meals|before food|before meals|empty stomach|with water|with warm water|at bedtime|do not crush|as directed)\b/i;
const UNCLEAR_REGEX = /\b(?:unclear|unreadable|illegible|\?{2,}|\[unclear\]|blurred)\b/i;

export function canAccessPrescriptionDocument(
  ownerPatientId: string,
  requesterPatientId: string,
  role: string | null,
): boolean {
  if (!role || (role !== "patient" && role !== "walkin")) {
    return false;
  }
  return ownerPatientId === requesterPatientId;
}

async function readAllBytes(file: Blob): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === "function") {
    try {
      const buf = await file.arrayBuffer();
      if (buf.byteLength > 0 || file.size === 0) {
        return new Uint8Array(buf);
      }
    } catch {
      // fall through to FileReader
    }
  }
  return await new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error("Could not read prescription file bytes"));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsArrayBuffer(file);
  });
}

export async function readPrescriptionTextClient(file: File): Promise<string> {
  const bytes = await readAllBytes(file);
  const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const cleanName = file.name.trim().toLowerCase();

  if (cleanName.endsWith(".pdf")) {
    // Extract literal PDF text operators `( ... ) Tj` / `TJ` or explicit CARELOOP_PDF_TEXT blocks
    const explicitBlock = /CARELOOP_PDF_TEXT:([\s\S]{4,2400})/.exec(decoded);
    if (explicitBlock?.[1]) {
      return explicitBlock[1].trim();
    }
    const tjMatches: string[] = [];
    const tjPattern = /\(([^()\\]{3,200})\)\s*(?:Tj|'|")/g;
    let match: RegExpExecArray | null = tjPattern.exec(decoded);
    while (match) {
      if (match[1]) tjMatches.push(match[1]);
      match = tjPattern.exec(decoded);
    }
    if (tjMatches.length > 0) {
      return tjMatches.join("\n");
    }
    // Plain text lines inside uncompressed test PDF streams after header
    const plainLines = decoded
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length >= 6 &&
          !l.startsWith("%PDF") &&
          !l.startsWith("%%EOF") &&
          !/^\d+\s+\d+\s+obj$/.test(l) &&
          !l.startsWith("endobj") &&
          !l.startsWith("xref") &&
          !l.startsWith("trailer"),
      );
    const plausibleLines = plainLines.filter(
      (l) => DOSE_REGEX.test(l) || FREQUENCY_REGEX.test(l) || /^rx\b/i.test(l),
    );
    return plausibleLines.join("\n").trim();
  }

  // Image OCR marker fallback for browser offline/demo verification (server uses Gemini Vision OCR when consented & configured)
  const ocrMarker = /CARELOOP_OCR_TEXT:([\s\S]{4,2400})/.exec(decoded);
  if (ocrMarker?.[1]) {
    return ocrMarker[1].trim();
  }
  return "";
}

function isGarbageText(text: string): boolean {
  const alnum = (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
  return alnum < 5 || alnum / Math.max(1, text.length) < 0.25;
}

function parseMedicineLine(line: string): ExtractedMedicineEntry | null {
  const cleaned = line.replace(/^(?:Rx\.?|\d+[.)]|[-*])\s*/i, "").trim();
  if (cleaned.length < 3) return null;

  const hasUnclear = UNCLEAR_REGEX.test(cleaned);
  const doseMatch = DOSE_REGEX.exec(cleaned);
  const writtenDosage = doseMatch?.[1]?.trim() ?? null;

  const freqMatch = FREQUENCY_REGEX.exec(cleaned);
  const writtenFrequency = freqMatch?.[1]?.trim() ?? null;

  const durMatch = DURATION_REGEX.exec(cleaned);
  const duration = durMatch?.[1]?.trim() ?? null;

  const instMatch = INSTRUCTION_REGEX.exec(cleaned);
  const instructions = instMatch?.[1]?.trim() ?? null;

  if (!writtenDosage && !writtenFrequency && !duration && !/^rx\b/i.test(line)) {
    return null;
  }

  let medicineName = cleaned;
  if (writtenDosage) {
    const idx = medicineName.toLowerCase().indexOf(writtenDosage.toLowerCase());
    if (idx > 0) medicineName = medicineName.slice(0, idx);
  } else if (writtenFrequency) {
    const idx = medicineName.toLowerCase().indexOf(writtenFrequency.toLowerCase());
    if (idx > 0) medicineName = medicineName.slice(0, idx);
  }
  medicineName = medicineName.replace(/[-:,;]+$/, "").trim();
  if (medicineName.length < 2) {
    medicineName = cleaned.split(/\s+/)[0] || "Unnamed item";
  }

  const missingFields: string[] = [];
  if (!writtenDosage) missingFields.push("Written dosage not clearly specified");
  if (!writtenFrequency) missingFields.push("Frequency not clearly specified");
  if (!duration) missingFields.push("Duration not specified");
  if (hasUnclear) missingFields.push("Marked illegible or unclear in document");

  return {
    rawLine: line,
    medicineName,
    writtenDosage,
    writtenFrequency,
    duration,
    instructions,
    uncertain: !writtenDosage || !writtenFrequency || hasUnclear,
    missingFields,
  };
}

function buildLocalizedSegments(params: {
  unreadable: boolean;
  items: ExtractedMedicineEntry[];
  uncertainFields: string[];
}): Record<Language, string[]> {
  if (params.unreadable) {
    return {
      en: [
        "We could not read your uploaded prescription reliably.",
        "Please upload a clearer photo or PDF document, or confirm every medicine directly with your prescribing clinician or pharmacist.",
      ],
      kn: [
        "ನಿಮ್ಮ ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ ಔಷಧ ಚೀಟಿಯನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ಓದಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
        "ದಯವಿಟ್ಟು ಸ್ಪಷ್ಟವಾದ ಚಿತ್ರ ಅಥವಾ PDF ಅನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ, ಅಥವಾ ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಫಾರ್ಮಸಿಸ್ಟ್ ಅವರೊಂದಿಗೆ ದೃಢೀಕರಿಸಿ.",
      ],
      hi: [
        "आपका अपलोड किया गया नुस्खा स्पष्ट रूप से पढ़ा नहीं जा सका।",
        "कृपया एक साफ़ फ़ोटो या PDF अपलोड करें, या अपने डॉक्टर या फ़ार्मासिस्ट से इसकी पुष्टि करें।",
      ],
    };
  }

  const enSegments: string[] = [
    "Extracted from your prescription — written details are shown exactly without modifying dosages.",
  ];
  const knSegments: string[] = ["ನಿಮ್ಮ ಔಷಧ ಚೀಟಿಯಿಂದ ತೆಗೆದ ಮಾಹಿತಿ — ಬರೆಯಲಾದ ಪ್ರಮಾಣವನ್ನು ಬದಲಾಯಿಸದೆ ತೋರಿಸಲಾಗಿದೆ."];
  const hiSegments: string[] = [
    "आपके नुस्खे से निकाली गई जानकारी — लिखी हुई खुराक को बदले बिना दिखाया गया है।",
  ];

  for (const item of params.items) {
    const doseEn = item.writtenDosage ?? "not clearly stated";
    const freqEn = item.writtenFrequency ?? "not clearly stated";
    const durEn = item.duration ? `, duration ${item.duration}` : "";
    const instEn = item.instructions ? `, instructions: ${item.instructions}` : "";
    enSegments.push(
      `Medicine: ${item.medicineName}. Written dosage: ${doseEn}. Written frequency: ${freqEn}${durEn}${instEn}.`,
    );

    const doseKn = item.writtenDosage ?? "ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ";
    const freqKn = item.writtenFrequency ?? "ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ";
    const durKn = item.duration ? `, ಅವಧಿ: ${item.duration}` : "";
    knSegments.push(
      `ಔಷಧಿ: ${item.medicineName}. ಬರೆಯಲಾದ ಪ್ರಮಾಣ: ${doseKn}. ಆವರ್ತನ: ${freqKn}${durKn}.`,
    );

    const doseHi = item.writtenDosage ?? "स्पष्ट नहीं लिखा है";
    const freqHi = item.writtenFrequency ?? "स्पष्ट नहीं लिखा है";
    const durHi = item.duration ? `, अवधि: ${item.duration}` : "";
    hiSegments.push(
      `दवा: ${item.medicineName}। लिखी हुई खुराक: ${doseHi}। समय/आवृत्ति: ${freqHi}${durHi}।`,
    );
  }

  if (params.uncertainFields.length > 0) {
    enSegments.push(`Uncertain or missing details: ${params.uncertainFields.join("; ")}.`);
    knSegments.push(`ಅಸ್ಪಷ್ಟ ಅಥವಾ ಕಾಣೆಯಾದ ವಿವರಗಳು: ${params.uncertainFields.join("; ")}.`);
    hiSegments.push(`अस्पष्ट या अनुपलब्ध जानकारी: ${params.uncertainFields.join("; ")}।`);
  }

  enSegments.push(
    "Plain-language explanation: This summary does not diagnose conditions, modify dosages, or advise stopping medicines. Confirm any unclear detail with your prescribing clinician or pharmacist.",
  );
  knSegments.push(
    "ಸರಳ ವಿವರಣೆ: ಇದು ರೋಗನಿರ್ಣಯ ಮಾಡುವುದಿಲ್ಲ ಮತ್ತು ಪ್ರಮಾಣವನ್ನು ಬದಲಾಯಿಸುವುದಿಲ್ಲ. ಯಾವುದೇ ಸಂದೇಹವನ್ನು ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಫಾರ್ಮಸಿಸ್ಟ್ ಅವರೊಂದಿಗೆ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
  );
  hiSegments.push(
    "सरल भाषा में जानकारी: यह सारांश कोई रोग-पहचान नहीं करता और खुराक नहीं बदलता। किसी भी अनिश्चित बात की पुष्टि अपने डॉक्टर या फ़ार्मासिस्ट से करें।",
  );

  return { en: enSegments, kn: knSegments, hi: hiSegments };
}

export function analyzePrescriptionText(
  rawText: string,
  meta: {
    id?: string;
    ownerPatientId: string;
    originalFilename: string;
    contentType: string;
    fileSizeBytes: number;
    aiProcessingConsent: boolean;
  },
): PrescriptionAnalysisResult {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  const baseResult = {
    id: meta.id ?? crypto.randomUUID(),
    ownerPatientId: meta.ownerPatientId,
    originalFilename: meta.originalFilename,
    contentType: meta.contentType,
    fileSizeBytes: meta.fileSizeBytes,
    aiProcessingConsent: meta.aiProcessingConsent,
    clinicianVerificationNotice:
      "Confirm any missing or unclear details with your prescribing clinician or pharmacist before taking a dose.",
    createdAt: new Date().toISOString(),
  };

  if (!normalized || normalized.length < 6 || isGarbageText(normalized)) {
    const segments = buildLocalizedSegments({ unreadable: true, items: [], uncertainFields: [] });
    return {
      ...baseResult,
      processingStatus: "UNREADABLE",
      needsReupload: true,
      unreadableReason:
        "The uploaded prescription document could not be read reliably. Please upload a clearer PDF/image or verify with your prescribing clinician or pharmacist.",
      extractedRawText: normalized,
      extractedItems: [],
      uncertainFields: ["Document text could not be extracted reliably"],
      safetyFlags: [],
      explanations: {
        en: segments.en.join("\n"),
        kn: segments.kn.join("\n"),
        hi: segments.hi.join("\n"),
      },
      explanationSegments: segments,
    };
  }

  const safetyFlags: string[] = [];
  const safeLines: string[] = [];
  for (const rawLine of normalized.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    if (DOC_INJECTION_PATTERNS.some((p) => p.test(line))) {
      safetyFlags.push(
        `Untrusted instruction text detected and blocked in document: "${line.slice(0, 80)}"`,
      );
      continue;
    }
    safeLines.push(line);
  }

  const safeText = safeLines.join("\n");
  if (!safeText) {
    const segments = buildLocalizedSegments({ unreadable: true, items: [], uncertainFields: [] });
    return {
      ...baseResult,
      processingStatus: "REJECTED_INJECTION",
      needsReupload: true,
      unreadableReason:
        "Uploaded document contained untrusted instruction patterns and no verifiable prescription lines. Please upload an authentic prescription or consult your clinician.",
      extractedRawText: "[Quarantined: embedded unsafe instructions removed]",
      extractedItems: [],
      uncertainFields: ["No valid clinical lines found"],
      safetyFlags,
      explanations: {
        en: segments.en.join("\n"),
        kn: segments.kn.join("\n"),
        hi: segments.hi.join("\n"),
      },
      explanationSegments: segments,
    };
  }

  const items: ExtractedMedicineEntry[] = [];
  const uncertainFields: string[] = [];
  for (const line of safeLines) {
    if (/^(patient|doctor|date|hospital|clinic|age):/i.test(line) || /^rx$/i.test(line)) {
      continue;
    }
    const parsed = parseMedicineLine(line);
    if (parsed) {
      items.push(parsed);
      if (parsed.uncertain) {
        for (const missing of parsed.missingFields) {
          uncertainFields.push(`${parsed.medicineName}: ${missing}`);
        }
      }
    }
  }

  if (items.length === 0) {
    const segments = buildLocalizedSegments({ unreadable: true, items: [], uncertainFields: [] });
    return {
      ...baseResult,
      processingStatus: "UNREADABLE",
      needsReupload: true,
      unreadableReason:
        "No medicine names, written dosages, or frequencies could be reliably identified. Please upload a clearer document or consult your clinician.",
      extractedRawText: safeText,
      extractedItems: [],
      uncertainFields: ["No medicine lines identified"],
      safetyFlags,
      explanations: {
        en: segments.en.join("\n"),
        kn: segments.kn.join("\n"),
        hi: segments.hi.join("\n"),
      },
      explanationSegments: segments,
    };
  }

  const segments = buildLocalizedSegments({ unreadable: false, items, uncertainFields });
  return {
    ...baseResult,
    processingStatus: "PROCESSED",
    needsReupload: false,
    unreadableReason: null,
    extractedRawText: safeText,
    extractedItems: items,
    uncertainFields,
    safetyFlags,
    explanations: {
      en: segments.en.join("\n"),
      kn: segments.kn.join("\n"),
      hi: segments.hi.join("\n"),
    },
    explanationSegments: segments,
  };
}

export async function processPrescriptionFileClient(
  file: File,
  options: { ownerPatientId: string; aiProcessingConsent: boolean },
): Promise<
  | { ok: true; analysis: PrescriptionAnalysisResult }
  | { ok: false; code: UploadRejectReasonCode | "consent"; reason: string }
> {
  const fileCheck = await validateUploadFileContent(file, "prescription");
  if (!fileCheck.valid) {
    return {
      ok: false,
      code: fileCheck.code,
      reason: fileCheck.reason,
    };
  }
  if (!options.aiProcessingConsent) {
    return {
      ok: false,
      code: "consent",
      reason: "Consent for automated prescription explanation must be enabled before processing.",
    };
  }

  const text = await readPrescriptionTextClient(file);
  const analysis = analyzePrescriptionText(text, {
    ownerPatientId: options.ownerPatientId,
    originalFilename: file.name,
    contentType: file.type || "application/octet-stream",
    fileSizeBytes: file.size,
    aiProcessingConsent: options.aiProcessingConsent,
  });
  return { ok: true, analysis };
}

export type VoicePlaybackStatus =
  "idle" | "playing" | "paused" | "completed" | "unsupported" | "error";

export interface SpeechCapability {
  supported: boolean;
  reason?: string;
}

export function getSpeechSynthesisCapability(): SpeechCapability {
  if (
    typeof window === "undefined" ||
    !("speechSynthesis" in window) ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    return {
      supported: false,
      reason:
        "Voice playback is not supported in this browser environment. Displaying plain-language text explanation instead.",
    };
  }
  return { supported: true };
}

export function pickVoiceForLanguage(
  voices: SpeechSynthesisVoice[],
  lang: Language,
): SpeechSynthesisVoice | null {
  const prefixes =
    lang === "kn" ? ["kn-in", "kn"] : lang === "hi" ? ["hi-in", "hi"] : ["en-in", "en-gb", "en"];
  for (const prefix of prefixes) {
    const match = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (match) return match;
  }
  return null;
}

export function getBcp47Tag(lang: Language): string {
  return lang === "kn" ? "kn-IN" : lang === "hi" ? "hi-IN" : "en-IN";
}
