import type { Language } from "./translations";
import { validateUploadFileContent, type UploadRejectReasonCode } from "./models";
import type { OcrProgressUpdate } from "./browser-ocr";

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
  documentKind?: "prescription" | "summary" | "unreadable";
  documentSummaryPoints?: string[];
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

const STRENGTH_DOSE_REGEX = /\b(\d+(?:\.\d+)?\s*(?:mg|mcg|ml|iu|units))\b|\b(\d+(?:\.\d+)?\s+g)\b/i;
const DOSE_REGEX =
  /\b(\d+(?:\.\d+)?\s*(?:mg|mcg|ml|iu|units|tablet(?:s)?|tab(?:s)?|capsule(?:s)?|cap(?:s)?|drop(?:s)?))\b|\b(\d+(?:\.\d+)?\s+g)\b/i;
const MEDICINE_FORM_REGEX =
  /\b(?:tablet|tab|capsule|cap|syrup|syp|syr|drops|ointment|cream|inhaler|injection|inj|powder|churna|kwath|vati|kashayam|rx)\b/i;
const FREQUENCY_REGEX =
  /\b(once daily|twice daily|thrice daily|three times a day|two times a day|once a day|once weekly|every \d+ hours|before breakfast|after breakfast|after dinner|after meals|at bedtime|at night|every morning|every night|morning and evening|morning and night|od|bd|bid|tds|tid|qid|hs|sos|prn|stat|q\d+h)\b|(?:^|\s)((?:\d+(?:\/\d+)?)\s*-\s*(?:\d+(?:\/\d+)?)\s*-\s*(?:\d+(?:\/\d+)?)(?:\s*-\s*\d+)?)(?=\s|$|[.,;])/i;
const SIMPLE_TIMING_REGEX = /\b(morning|evening|night)\b/i;
const DURATION_REGEX =
  /\b(?:for|x|×|\/)\s*(\d+\s*(?:day|days|week|weeks|month|months))\b|\b(\d+\s*(?:day|days|week|weeks|month|months))\b|\b(?:for|x|×)\s*(\d+\s*(?:d|w|m))\b/i;
const INSTRUCTION_REGEX =
  /\b(after food|after meals|before food|before meals|empty stomach|with water|with warm water|at bedtime|do not crush|as directed|af|bf|pc|ac|bbf|ad)\b/i;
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

function hasBinaryOrCorruptedChars(text: string): boolean {
  if (!text) return true;
  if (text.includes("\uFFFD")) return true;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) {
      return true;
    }
  }
  return false;
}

function isReadableHumanLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 3 || hasBinaryOrCorruptedChars(trimmed)) return false;
  // Require mostly standard human-readable text, Indic ZWNJ/ZWJ, and common typographic punctuation rather than binary symbols
  const validBaseChars =
    trimmed.match(
      /[\p{L}\p{N}\s\u00A0.,:;!?'"()[\]/+\-&₹$%@#*\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u00B7\u00B0\u00D7]/gu,
    ) ?? [];
  const validCombiningMarks = trimmed.match(/\p{M}/gu) ?? [];
  const validIndicJoiners = Array.from(trimmed).filter(
    (ch) => ch === "\u200C" || ch === "\u200D",
  ).length;
  return (
    (validBaseChars.length + validCombiningMarks.length + validIndicJoiners) / trimmed.length >=
    0.85
  );
}

async function runPdfJsExtraction(
  pdfjsLib: typeof import("pdfjs-dist/legacy/build/pdf.mjs"),
  bytes: Uint8Array,
): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    verbosity: 0,
    isEvalSupported: false,
    useSystemFonts: true,
  });
  try {
    const pdf = await loadingTask.promise;
    const maxPages = Math.min(pdf.numPages, 15);
    const pageTexts: string[] = [];

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = "";
      let lastY: number | null = null;

      for (const rawItem of textContent.items) {
        if (!("str" in rawItem)) continue;
        const str = rawItem.str ?? "";
        const itemY =
          Array.isArray(rawItem.transform) && typeof rawItem.transform[5] === "number"
            ? rawItem.transform[5]
            : null;

        if (lastY !== null && itemY !== null && Math.abs(itemY - lastY) > 2.5) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = str;
        } else if (str) {
          const needsSpace =
            currentLine.length > 0 && !/\s$/.test(currentLine) && !/^[\s,.;:!?)]/.test(str);
          currentLine += (needsSpace ? " " : "") + str;
        }

        if (rawItem.hasEOL) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = "";
          lastY = null;
        } else if (itemY !== null) {
          lastY = itemY;
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      if (typeof page.cleanup === "function") {
        page.cleanup();
      }

      const cleanedPage = lines.filter(isReadableHumanLine).join("\n");
      if (cleanedPage) pageTexts.push(cleanedPage);
    }

    return pageTexts.join("\n").trim();
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

async function extractPdfTextWithPdfJs(bytes: Uint8Array): Promise<string> {
  try {
    const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const hasWorker = typeof window !== "undefined" && typeof Worker !== "undefined";

    if (hasWorker) {
      try {
        if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
          const workerMod = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
          pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
        }
        return await runPdfJsExtraction(pdfjsLib, bytes);
      } catch {
        // Fallback to in-process PDF.js worker if browser CSP/iframe blocks Web Worker spawning
      }
    }

    if (!(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker) {
      (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker =
        await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
    }
    return await runPdfJsExtraction(pdfjsLib, bytes);
  } catch {
    return "";
  }
}

export async function readPrescriptionTextClient(
  file: File,
  onOcrProgress?: (update: OcrProgressUpdate) => void,
): Promise<string> {
  const bytes = await readAllBytes(file);
  const cleanName = file.name.trim().toLowerCase();

  if (cleanName.endsWith(".pdf")) {
    // Check prefix ASCII for explicit test fixture marker without decoding compressed binary streams as UTF-8
    const headChunk = new TextDecoder("ascii", { fatal: false }).decode(bytes.slice(0, 4096));
    const explicitMarker = /CARELOOP_PDF_TEXT:([^\r\n]+(?:\r?\n[^\r\n]+)*)/.exec(headChunk);
    if (explicitMarker?.[1]) {
      return explicitMarker[1]
        .replace(/%%EOF[\s\S]*$/i, "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && isReadableHumanLine(l))
        .join("\n")
        .trim();
    }

    // Real PDF parser (handles compressed FlateDecode PDFs, tables, receipts, and multi-page documents cleanly)
    const pdfText = await extractPdfTextWithPdfJs(bytes);
    if (pdfText && !isGarbageText(pdfText)) {
      return pdfText;
    }

    // Scanned image-only PDF fallback: render pages to canvas and run private in-browser OCR
    if (typeof window !== "undefined" && typeof Worker !== "undefined") {
      try {
        const { runBrowserOcrOnPdfPages } = await import("./browser-ocr");
        const ocrText = await runBrowserOcrOnPdfPages(bytes, onOcrProgress);
        if (ocrText) return ocrText;
      } catch {
        // graceful fallback to unreadable prompt
      }
    }
    return pdfText;
  }

  // Check explicit test fixture marker before running full browser OCR
  const asciiProbe = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const ocrMarker = /CARELOOP_OCR_TEXT:([\s\S]{4,2400})/.exec(asciiProbe);
  if (ocrMarker?.[1]) {
    return ocrMarker[1]
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && isReadableHumanLine(l))
      .join("\n")
      .trim();
  }

  // Real private in-browser OCR for JPG/JPEG/PNG prescription photos
  if (typeof window !== "undefined" && typeof Worker !== "undefined") {
    try {
      const { runBrowserOcrOnImage } = await import("./browser-ocr");
      return await runBrowserOcrOnImage(file, onOcrProgress);
    } catch {
      return "";
    }
  }
  return "";
}

function isGarbageText(text: string): boolean {
  if (hasBinaryOrCorruptedChars(text)) return true;
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return true;
  const readableLines = lines.filter(isReadableHumanLine);
  if (readableLines.length === 0) return true;

  const words = text.match(/(?:\p{L}\p{M}*){2,}/gu) ?? [];
  const alnum = (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
  return words.length < 1 || alnum < 5 || alnum / Math.max(1, text.length) < 0.25;
}

function parseMedicineLine(line: string): ExtractedMedicineEntry | null {
  if (!isReadableHumanLine(line)) return null;
  const cleaned = line
    .replace(
      /^(?:Rx\.?|\d+[.)]|\d{1,2}\s+(?=(?:tab|cap|syp|syr|inj)\.?\s+\p{L}{2,})|\d{1,2}\s+(?!(?:mg|mcg|ml|g|iu|units?|tabs?|tablets?|caps?|capsules?|drops?)\b)(?=\p{L}{3,})|[-*])\s*/iu,
      "",
    )
    .trim();
  if (cleaned.length < 3) return null;

  const hasUnclear = UNCLEAR_REGEX.test(cleaned);
  const strengthMatch = STRENGTH_DOSE_REGEX.exec(cleaned);
  const doseMatch = strengthMatch ?? DOSE_REGEX.exec(cleaned);
  const writtenDosage = (doseMatch?.[1] ?? doseMatch?.[2])?.trim() ?? null;

  const freqMatch = FREQUENCY_REGEX.exec(cleaned);
  const simpleTimingMatch = writtenDosage ? SIMPLE_TIMING_REGEX.exec(cleaned) : null;
  const rawFreq = (freqMatch?.[1] ?? freqMatch?.[2] ?? simpleTimingMatch?.[1])?.trim() ?? null;
  const writtenFrequency = rawFreq ? rawFreq.replace(/\s*-\s*/g, "-") : null;

  const durMatch = DURATION_REGEX.exec(cleaned);
  const rawDur = (durMatch?.[1] ?? durMatch?.[2] ?? durMatch?.[3])?.trim() ?? null;
  const duration = rawDur
    ? rawDur
        .replace(/\b(\d+)\s*d\b/i, "$1 days")
        .replace(/\b(\d+)\s*w\b/i, "$1 weeks")
        .replace(/\b(\d+)\s*m\b/i, "$1 months")
    : null;

  const instMatch = INSTRUCTION_REGEX.exec(cleaned);
  const instructions = instMatch?.[1]?.trim() ?? null;

  const hasMedicineCue =
    Boolean(writtenDosage) ||
    Boolean(writtenFrequency) ||
    /^rx\b/i.test(line) ||
    MEDICINE_FORM_REGEX.test(cleaned);

  if (!hasMedicineCue) {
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
  medicineName = medicineName
    .replace(/^(?:tab(?:let)?|cap(?:sule)?|syp|syr(?:up)?|inj(?:ection)?|drop(?:s)?)\.?\s+/i, "")
    .replace(/[-:,;]+$/, "")
    .trim();
  if (medicineName.length < 2) {
    medicineName = cleaned.split(/\s+/)[0] || "Unnamed item";
  }

  if (!writtenDosage && !writtenFrequency && !duration) {
    // Reject noisy OCR fragments like "(>) Tab Ah J" that carry no real medicine word or schedule
    if (/^[([<>{}~`^|\\/>]+/.test(cleaned)) {
      return null;
    }
    const afterForm = medicineName
      .replace(/^(?:tab(?:let)?|cap(?:sule)?|syp|syr(?:up)?|inj(?:ection)?|drop(?:s)?)\.?\s*/i, "")
      .trim();
    const realWords = afterForm.match(/(?:\p{L}\p{M}*){4,}/gu) ?? [];
    if (realWords.length === 0) {
      return null;
    }
  }

  // Medicine name must look like a real word/name, never binary symbols or prose paragraphs
  if (!/(?:\p{L}\p{M}*){2,}/u.test(medicineName)) {
    return null;
  }
  if (!writtenDosage && medicineName.split(/\s+/).length > 5) {
    return null;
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

function localizeFrequency(raw: string, lang: Language): string {
  const key = raw.trim().toLowerCase();
  if (lang === "en") return raw;

  const everyHours = /^every\s+(\d+)\s+hours?$/i.exec(key);
  if (everyHours) {
    const h = everyHours[1];
    return lang === "kn" ? `ಪ್ರತಿ ${h} ಗಂಟೆಗಳಿಗೊಮ್ಮೆ` : `हर ${h} घंटे में`;
  }

  const knMap: Record<string, string> = {
    "once daily": "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "once a day": "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ",
    od: "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "1-0-0": "ಬೆಳಗ್ಗೆ ಒಂದು ಬಾರಿ (1-0-0)",
    "0-1-0": "ಮಧ್ಯಾಹ್ನ ಒಂದು ಬಾರಿ (0-1-0)",
    "0-0-1": "ರಾತ್ರಿ ಒಂದು ಬಾರಿ (0-0-1)",
    "1-0-1": "ಬೆಳಗ್ಗೆ ಮತ್ತು ರಾತ್ರಿ (1-0-1)",
    "1-1-0": "ಬೆಳಗ್ಗೆ ಮತ್ತು ಮಧ್ಯಾಹ್ನ (1-1-0)",
    "0-1-1": "ಮಧ್ಯಾಹ್ನ ಮತ್ತು ರಾತ್ರಿ (0-1-1)",
    "1-1-1": "ಬೆಳಗ್ಗೆ, ಮಧ್ಯಾಹ್ನ ಮತ್ತು ರಾತ್ರಿ (1-1-1)",
    "twice daily": "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "two times a day": "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    bd: "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    bid: "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "thrice daily": "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    "three times a day": "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    tds: "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    tid: "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    qid: "ದಿನಕ್ಕೆ ನಾಲ್ಕು ಬಾರಿ",
    "once weekly": "ವಾರಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "before breakfast": "ತಿಂಡಿಗೆ ಮೊದಲು",
    "after breakfast": "ತಿಂಡಿಯ ನಂತರ",
    "after dinner": "ರಾತ್ರಿ ಊಟದ ನಂತರ",
    "after meals": "ಊಟದ ನಂತರ",
    "at bedtime": "ಮಲಗುವ ಸಮಯದಲ್ಲಿ",
    hs: "ಮಲಗುವ ಸಮಯದಲ್ಲಿ",
    "at night": "ರಾತ್ರಿ",
    "every morning": "ಪ್ರತಿದಿನ ಬೆಳಗ್ಗೆ",
    "every night": "ಪ್ರತಿದಿನ ರಾತ್ರಿ",
    "morning and evening": "ಬೆಳಗ್ಗೆ ಮತ್ತು ಸಂಜೆ",
    "morning and night": "ಬೆಳಗ್ಗೆ ಮತ್ತು ರಾತ್ರಿ",
    morning: "ಬೆಳಗ್ಗೆ",
    evening: "ಸಂಜೆ",
    night: "ರಾತ್ರಿ",
    sos: "ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ",
    prn: "ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ",
    stat: "ತಕ್ಷಣವೇ ಒಂದು ಬಾರಿ",
  };
  const hiMap: Record<string, string> = {
    "once daily": "दिन में एक बार",
    "once a day": "दिन में एक बार",
    od: "दिन में एक बार",
    "1-0-0": "सुबह एक बार (1-0-0)",
    "0-1-0": "दोपहर एक बार (0-1-0)",
    "0-0-1": "रात एक बार (0-0-1)",
    "1-0-1": "सुबह और रात (1-0-1)",
    "1-1-0": "सुबह और दोपहर (1-1-0)",
    "0-1-1": "दोपहर और रात (0-1-1)",
    "1-1-1": "सुबह, दोपहर और रात (1-1-1)",
    "twice daily": "दिन में दो बार",
    "two times a day": "दिन में दो बार",
    bd: "दिन में दो बार",
    bid: "दिन में दो बार",
    "thrice daily": "दिन में तीन बार",
    "three times a day": "दिन में तीन बार",
    tds: "दिन में तीन बार",
    tid: "दिन में तीन बार",
    qid: "दिन में चार बार",
    "once weekly": "सप्ताह में एक बार",
    "before breakfast": "नाश्ते से पहले",
    "after breakfast": "नाश्ते के बाद",
    "after dinner": "रात के खाने के बाद",
    "after meals": "खाने के बाद",
    "at bedtime": "सोने के समय",
    hs: "सोने के समय",
    "at night": "रात में",
    "every morning": "रोज़ सुबह",
    "every night": "रोज़ रात",
    "morning and evening": "सुबह और शाम",
    "morning and night": "सुबह और रात",
    morning: "सुबह",
    evening: "शाम",
    night: "रात",
    sos: "ज़रूरत पड़ने पर",
    prn: "ज़रूरत पड़ने पर",
    stat: "तुरंत एक बार",
  };
  const table = lang === "kn" ? knMap : hiMap;
  return table[key] ?? raw;
}

function localizeDuration(raw: string, lang: Language): string {
  if (lang === "en") return raw;
  const match = /^(\d+)\s*(day|days|week|weeks|month|months)$/i.exec(raw.trim());
  if (!match) return raw;
  const count = match[1];
  const unit = (match[2] ?? "").toLowerCase();
  if (lang === "kn") {
    if (unit.startsWith("day")) return `${count} ದಿನಗಳು`;
    if (unit.startsWith("week")) return `${count} ವಾರಗಳು`;
    if (unit.startsWith("month")) return `${count} ತಿಂಗಳು`;
  } else {
    if (unit.startsWith("day")) return `${count} दिन`;
    if (unit.startsWith("week")) return `${count} सप्ताह`;
    if (unit.startsWith("month")) return Number(count) === 1 ? "1 महीना" : `${count} महीने`;
  }
  return raw;
}

function localizeInstruction(raw: string, lang: Language): string {
  if (lang === "en") return raw;
  const key = raw.trim().toLowerCase();
  const knMap: Record<string, string> = {
    "after food": "ಊಟದ ನಂತರ",
    "after meals": "ಊಟದ ನಂತರ",
    af: "ಊಟದ ನಂತರ (AF)",
    pc: "ಊಟದ ನಂತರ (PC)",
    "before food": "ಊಟದ ಮೊದಲು",
    "before meals": "ಊಟದ ಮೊದಲು",
    bf: "ಊಟದ ಮೊದಲು (BF)",
    ac: "ಊಟದ ಮೊದಲು (AC)",
    bbf: "ತಿಂಡಿಗೆ ಮೊದಲು (BBF)",
    "empty stomach": "ಖಾಲಿ ಹೊಟ್ಟೆಯಲ್ಲಿ",
    "with water": "ನೀರಿನೊಂದಿಗೆ",
    "with warm water": "ಬೆಚ್ಚಗಿನ ನೀರಿನೊಂದಿಗೆ",
    "at bedtime": "ಮಲಗುವ ಸಮಯದಲ್ಲಿ",
    "do not crush": "ಪುಡಿ ಮಾಡಬೇಡಿ",
    "as directed": "ವೈದ್ಯರ ಸೂಚನೆಯಂತೆ",
    ad: "ವೈದ್ಯರ ಸೂಚನೆಯಂತೆ (AD)",
  };
  const hiMap: Record<string, string> = {
    "after food": "खाने के बाद",
    "after meals": "खाने के बाद",
    af: "खाने के बाद (AF)",
    pc: "खाने के बाद (PC)",
    "before food": "खाने से पहले",
    "before meals": "खाने से पहले",
    bf: "खाने से पहले (BF)",
    ac: "खाने से पहले (AC)",
    bbf: "नाश्ते से पहले (BBF)",
    "empty stomach": "खाली पेट",
    "with water": "पानी के साथ",
    "with warm water": "गुनगुने पानी के साथ",
    "at bedtime": "सोने के समय",
    "do not crush": "इसे न कुचलें",
    "as directed": "डॉक्टर के निर्देशानुसार",
    ad: "डॉक्टर के निर्देशानुसार (AD)",
  };
  const table = lang === "kn" ? knMap : hiMap;
  return table[key] ?? raw;
}

function localizeUncertainField(entry: string, lang: Language): string {
  if (lang === "en") return entry;
  const replacements: Array<[string, string, string]> = [
    [
      "Written dosage not clearly specified",
      "ಬರೆಯಲಾದ ಪ್ರಮಾಣ ಸ್ಪಷ್ಟವಾಗಿ ನಮೂದಾಗಿಲ್ಲ",
      "लिखी हुई खुराक स्पष्ट नहीं है",
    ],
    ["Frequency not clearly specified", "ಆವರ್ತನ ಸ್ಪಷ್ಟವಾಗಿ ನಮೂದಾಗಿಲ್ಲ", "लेने का समय या आवृत्ति स्पष्ट नहीं है"],
    ["Duration not specified", "ಅವಧಿ ನಮೂದಾಗಿಲ್ಲ", "अवधि नहीं लिखी है"],
    ["Marked illegible or unclear in document", "ದಾಖಲೆಯಲ್ಲಿ ಅಸ್ಪಷ್ಟವಾಗಿದೆ", "दस्तावेज़ में अस्पष्ट है"],
  ];
  let out = entry;
  for (const [en, kn, hi] of replacements) {
    out = out.replace(en, lang === "kn" ? kn : hi);
  }
  return out;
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
    const freqKn = item.writtenFrequency
      ? localizeFrequency(item.writtenFrequency, "kn")
      : "ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ";
    const durKn = item.duration ? `, ಅವಧಿ: ${localizeDuration(item.duration, "kn")}` : "";
    const instKn = item.instructions
      ? `, ಸೂಚನೆ: ${localizeInstruction(item.instructions, "kn")}`
      : "";
    knSegments.push(
      `ಔಷಧಿ: ${item.medicineName}. ಬರೆಯಲಾದ ಪ್ರಮಾಣ: ${doseKn}. ಆವರ್ತನ: ${freqKn}${durKn}${instKn}.`,
    );

    const doseHi = item.writtenDosage ?? "स्पष्ट नहीं लिखा है";
    const freqHi = item.writtenFrequency
      ? localizeFrequency(item.writtenFrequency, "hi")
      : "स्पष्ट नहीं लिखा है";
    const durHi = item.duration ? `, अवधि: ${localizeDuration(item.duration, "hi")}` : "";
    const instHi = item.instructions
      ? `, निर्देश: ${localizeInstruction(item.instructions, "hi")}`
      : "";
    hiSegments.push(
      `दवा: ${item.medicineName}। लिखी हुई खुराक: ${doseHi}। समय/आवृत्ति: ${freqHi}${durHi}${instHi}।`,
    );
  }

  if (params.uncertainFields.length > 0) {
    enSegments.push(`Uncertain or missing details: ${params.uncertainFields.join("; ")}.`);
    knSegments.push(
      `ಅಸ್ಪಷ್ಟ ಅಥವಾ ಕಾಣೆಯಾದ ವಿವರಗಳು: ${params.uncertainFields.map((f) => localizeUncertainField(f, "kn")).join("; ")}.`,
    );
    hiSegments.push(
      `अस्पष्ट या अनुपलब्ध जानकारी: ${params.uncertainFields.map((f) => localizeUncertainField(f, "hi")).join("; ")}।`,
    );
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

function buildDocumentSummarySegments(summaryPoints: string[]): Record<Language, string[]> {
  const preview = summaryPoints.slice(0, 5);
  return {
    en: [
      "Document text extracted cleanly. No explicit medicine dosage or frequency instructions were detected in this file.",
      ...preview.map((line, i) => `Point ${i + 1}: ${line}`),
      "If this is a hospital receipt, bill, or general report, confirm your exact medicine schedule with your prescribing clinician or pharmacist.",
    ],
    kn: [
      "ದಾಖಲೆಯ ಪಠ್ಯವನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ಪಡೆಯಲಾಗಿದೆ. ಈ ಫೈಲ್‌ನಲ್ಲಿ ಔಷಧಿ ಪ್ರಮಾಣ ಅಥವಾ ಸಮಯದ ಸೂಚನೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ.",
      ...preview.map((line, i) => `ಅಂಶ ${i + 1}: ${line}`),
      "ಇದು ರಸೀದಿ ಅಥವಾ ಸಾಮಾನ್ಯ ವರದಿಯಾಗಿದ್ದರೆ, ನಿಮ್ಮ ಔಷಧಿಗಳ ವಿವರವನ್ನು ವೈದ್ಯರು ಅಥವಾ ಫಾರ್ಮಸಿಸ್ಟ್ ಅವರೊಂದಿಗೆ ದೃಢೀಕರಿಸಿ.",
    ],
    hi: [
      "दस्तावेज़ का पाठ साफ़ रूप से निकाला गया। इस फ़ाइल में दवा की खुराक या समय के स्पष्ट निर्देश नहीं मिले।",
      ...preview.map((line, i) => `बिंदु ${i + 1}: ${line}`),
      "यदि यह रसीद, बिल या सामान्य रिपोर्ट है, तो अपनी सटीक दवा खुराक के लिए डॉक्टर या फ़ार्मासिस्ट से पुष्टि करें।",
    ],
  };
}

export function extractReadableSummaryPoints(lines: string[]): string[] {
  const points: string[] = [];
  for (const line of lines) {
    const clean = line.replace(/\s+/g, " ").trim();
    if (clean.length < 5 || !isReadableHumanLine(clean)) continue;
    if (!/(?:\p{L}\p{M}*){2,}/u.test(clean)) continue;
    if (!points.includes(clean)) {
      points.push(clean.length > 220 ? `${clean.slice(0, 220)}...` : clean);
    }
    if (points.length >= 8) break;
  }
  return points;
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
      documentKind: "unreadable",
      needsReupload: true,
      unreadableReason:
        "We ran text extraction & browser OCR, but no reliable text could be read (the photo may be blurry, rotated, very low light, or cursive handwriting). Try a sharper, flat photo under bright light, or confirm every medicine with your prescribing clinician or pharmacist.",
      extractedRawText: "",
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
    if (!line || !isReadableHumanLine(line)) continue;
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
      documentKind: "unreadable",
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
    const summaryPoints = extractReadableSummaryPoints(safeLines);
    const wordCount = (safeText.match(/(?:\p{L}\p{M}*){3,}/gu) ?? []).length;
    if (summaryPoints.length > 0 && wordCount >= 3) {
      const summarySegments = buildDocumentSummarySegments(summaryPoints);
      return {
        ...baseResult,
        processingStatus: "PROCESSED",
        documentKind: "summary",
        documentSummaryPoints: summaryPoints,
        needsReupload: false,
        unreadableReason: null,
        extractedRawText: safeText,
        extractedItems: [],
        uncertainFields: [
          "No explicit prescription dosage/frequency lines detected — review extracted receipt/document summary and confirm medicines with your clinician or pharmacist.",
        ],
        safetyFlags,
        explanations: {
          en: summarySegments.en.join("\n"),
          kn: summarySegments.kn.join("\n"),
          hi: summarySegments.hi.join("\n"),
        },
        explanationSegments: summarySegments,
      };
    }

    const segments = buildLocalizedSegments({ unreadable: true, items: [], uncertainFields: [] });
    return {
      ...baseResult,
      processingStatus: "UNREADABLE",
      documentKind: "unreadable",
      needsReupload: true,
      unreadableReason:
        "No medicine names, written dosages, or readable sentences could be reliably identified. Please upload a clearer document or consult your clinician.",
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
    documentKind: "prescription",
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

export interface VisionOcrPayload {
  extractedRawText: string;
  extractedItems: ExtractedMedicineEntry[];
  generalAdvice: string[];
  uncertainFields: string[];
  unreadableReason: string | null;
}

export function buildAnalysisFromVisionPayload(
  payload: VisionOcrPayload,
  meta: {
    ownerPatientId: string;
    originalFilename: string;
    contentType: string;
    fileSizeBytes: number;
    aiProcessingConsent: boolean;
  },
): PrescriptionAnalysisResult {
  const safetyFlags: string[] = [];
  const isSafeLine = (line: string) => {
    if (DOC_INJECTION_PATTERNS.some((p) => p.test(line))) {
      safetyFlags.push(
        `Untrusted instruction text detected and blocked in document: "${line.slice(0, 80)}"`,
      );
      return false;
    }
    return true;
  };

  const safeItems = payload.extractedItems.filter(
    (item) => isSafeLine(item.rawLine) && isSafeLine(item.medicineName),
  );
  const safeAdvice = payload.generalAdvice.filter(isSafeLine);
  const safeUncertain = payload.uncertainFields.filter(isSafeLine);

  const baseResult: Omit<
    PrescriptionAnalysisResult,
    | "processingStatus"
    | "needsReupload"
    | "unreadableReason"
    | "extractedRawText"
    | "extractedItems"
    | "uncertainFields"
    | "safetyFlags"
    | "explanations"
    | "explanationSegments"
  > = {
    id: `rx-vision-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ownerPatientId: meta.ownerPatientId,
    originalFilename: meta.originalFilename,
    contentType: meta.contentType,
    fileSizeBytes: meta.fileSizeBytes,
    aiProcessingConsent: meta.aiProcessingConsent,
    clinicianVerificationNotice:
      "Extracted by Vision AI — written details may still contain handwriting ambiguities. Confirm every medicine, dose, schedule, and duration with your prescribing clinician or pharmacist.",
    createdAt: new Date().toISOString(),
  };

  if (safeItems.length === 0 && safeAdvice.length === 0) {
    const segments = buildLocalizedSegments({ unreadable: true, items: [], uncertainFields: [] });
    return {
      ...baseResult,
      processingStatus: "UNREADABLE",
      documentKind: "unreadable",
      needsReupload: true,
      unreadableReason:
        payload.unreadableReason ||
        "The handwritten prescription could not be read reliably. Try a sharper, flat photo under bright light, or confirm with your prescribing clinician or pharmacist.",
      extractedRawText: "",
      extractedItems: [],
      uncertainFields: safeUncertain.length > 0 ? safeUncertain : ["No medicine lines identified"],
      safetyFlags,
      explanations: {
        en: segments.en.join("\n"),
        kn: segments.kn.join("\n"),
        hi: segments.hi.join("\n"),
      },
      explanationSegments: segments,
    };
  }

  if (safeItems.length === 0 && safeAdvice.length > 0) {
    const summarySegments = buildDocumentSummarySegments(safeAdvice);
    return {
      ...baseResult,
      processingStatus: "PROCESSED",
      documentKind: "summary",
      documentSummaryPoints: safeAdvice,
      needsReupload: false,
      unreadableReason: null,
      extractedRawText: safeAdvice.join("\n"),
      extractedItems: [],
      uncertainFields: safeUncertain,
      safetyFlags,
      explanations: {
        en: summarySegments.en.join("\n"),
        kn: summarySegments.kn.join("\n"),
        hi: summarySegments.hi.join("\n"),
      },
      explanationSegments: summarySegments,
    };
  }

  const segments = buildLocalizedSegments({
    unreadable: false,
    items: safeItems,
    uncertainFields: safeUncertain,
  });
  if (safeAdvice.length > 0) {
    segments.en.push(`Written advice: ${safeAdvice.join("; ")}.`);
    segments.kn.push(`ಬರೆಯಲಾದ ಸಲಹೆ: ${safeAdvice.join("; ")}.`);
    segments.hi.push(`लिखी हुई सलाह: ${safeAdvice.join("; ")}।`);
  }

  return {
    ...baseResult,
    processingStatus: "PROCESSED",
    documentKind: "prescription",
    needsReupload: false,
    unreadableReason: null,
    extractedRawText: [
      ...safeItems.map((i) => i.rawLine),
      ...safeAdvice.map((a) => `Advice: ${a}`),
    ].join("\n"),
    extractedItems: safeItems,
    uncertainFields: safeUncertain,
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
  options: {
    ownerPatientId: string;
    aiProcessingConsent: boolean;
    onOcrProgress?: (update: OcrProgressUpdate) => void;
  },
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

  const text = await readPrescriptionTextClient(file, options.onOcrProgress);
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
    const match = voices.find((v) => v.lang.toLowerCase().replaceAll("_", "-").startsWith(prefix));
    if (match) return match;
  }
  const nameHint = lang === "kn" ? "kannada" : lang === "hi" ? "hindi" : "english";
  return voices.find((v) => v.name.toLowerCase().includes(nameHint)) ?? null;
}

export async function loadSpeechVoices(
  synth: SpeechSynthesis,
  timeoutMs = 500,
): Promise<SpeechSynthesisVoice[]> {
  if (typeof synth.getVoices !== "function") return [];
  const immediate = synth.getVoices();
  if (immediate.length > 0) return immediate;

  if (typeof synth.addEventListener !== "function") {
    return immediate;
  }

  return await new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      synth.removeEventListener("voiceschanged", onChange);
      resolve(synth.getVoices());
    };
    const onChange = () => finish();
    const timer = window.setTimeout(finish, timeoutMs);
    synth.addEventListener("voiceschanged", onChange);
  });
}

export function getBcp47Tag(lang: Language): string {
  return lang === "kn" ? "kn-IN" : lang === "hi" ? "hi-IN" : "en-IN";
}
