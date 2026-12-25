import type { Language } from "./translations";
import { validateUploadFileContent, type UploadRejectReasonCode } from "./models";
import type { BrowserOcrResult, OcrProgressUpdate } from "./browser-ocr";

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

const STRENGTH_DOSE_REGEX =
  /\b(\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?\s*(?:mg|mcg|ml|g|iu|units)?)\b|\b(\d+(?:\.\d+)?\s*(?:mg|mcg|ml|iu|units|g|%))\b/i;
const DOSE_REGEX =
  /\b(\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?\s*(?:mg|mcg|ml|g|iu|units)?)\b|\b(\d+(?:\.\d+)?\s*(?:mg|mcg|ml|iu|units|g|%|tablet(?:s)?|tab(?:s)?|capsule(?:s)?|cap(?:s)?|drop(?:s)?))\b/i;
const MEDICINE_FORM_REGEX =
  /\b(?:tablet|tab|capsule|cap|syrup|syp|syr|drops|ointment|cream|inhaler|injection|inj|powder|churna|kwath|vati|kashayam|rx)\b/i;
const STRICT_FREQUENCY_REGEX =
  /\b(once daily|twice daily|thrice daily|twice a day|thrice a day|three times a day|two times a day|four times a day|four times daily|three times daily|two times daily|once a day|once in a day|twice in a day|1 time a day|2 times a day|3 times a day|1 time daily|2 times daily|3 times daily|once weekly|twice weekly|once a week|twice a week|every alternate day|alternate days|every day|every week|every \d+\s*(?:hours?|hrs?)|before breakfast|after breakfast|after lunch|before lunch|after dinner|before dinner|after meals|before meals|at bedtime|before bed|before sleep|at night|at noon|in the morning|in the evening|every morning|every night|morning and evening|morning and night|morning and afternoon|afternoon and night|o\.d\.|b\.d\.|b\.i\.d\.|t\.d\.s\.|t\.i\.d\.|q\.i\.d\.|h\.s\.|s\.o\.s\.|p\.r\.n\.|od|bd|bid|tds|tid|qid|hs|sos|prn|stat|q\d+h)\b|(?:^|[\s|,;:(])((?:\d+(?:\/\d+)?)\s*[-+]\s*(?:\d+(?:\/\d+)?)\s*[-+]\s*(?:\d+(?:\/\d+)?)(?:\s*[-+]\s*\d+)?)(?=\s|$|[.,;:|)])/i;
const DOSAGE_CONTEXT_FREQUENCY_REGEX =
  /\b(morning|evening|night|daily|weekly|monthly|as needed|when needed|when required)\b/i;
const DURATION_REGEX =
  /\b(?:for|x|×|\/)\s*(\d+(?:\s*-\s*\d+)?\s*(?:day|days|week|weeks|month|months|wk|wks|mth|mths|mo|mos))\b|\b(\d+(?:\s*-\s*\d+)?\s*(?:day|days|week|weeks|month|months|wk|wks|mth|mths))\b|\b(?:for|x|×)\s*(\d+\s*(?:d|w|m))\b/i;
const INSTRUCTION_REGEX_GLOBAL =
  /\b(after food|after meals?|after eating|before food|before meals?|before eating|after breakfast|before breakfast|after lunch|before lunch|after dinner|before dinner|with food|with meals?|with water|with warm water|with milk|on an empty stomach|empty stomach|at bedtime|before bed|before sleep|do not crush|swallow whole|chewable|dissolve in water|for external use|apply locally|as directed|as advised|as needed|when needed|when required|if fever|if pain|af|bf|pc|ac|bbf|ad)\b/gi;
const UNCLEAR_REGEX = /\b(?:unclear|unreadable|illegible|\?{2,}|\[unclear\]|blurred)\b/i;
const METADATA_SKIP_REGEX =
  /^(?:patient(?:\s+name|\s+id)?|doctor|prescribing clinician|department|date|visit|hospital|clinic|age(?:\s*\/\s*sex)?|sex|known allergies|allergies|reg(?:istration)?\s*no\.?|tel|phone|address|follow[- ]?up|general advice|prescribed medicines|rx(?:\s+(?:prescribed\s+medicines?|medications?|medicines?|orders?|list|treatment|plan|advice|details?|prescription))?|sr\.?\s*no\.?|s\.?\s*no\.?)\s*:?$/i;
const METADATA_PREFIX_REGEX =
  /^(?:patient(?:\s+name|\s+id)?|doctor|department|date|visit|hospital|clinic|age(?:\s*\/\s*sex)?|sex|known allergies|allergies|reg(?:istration)?\s*no\.?|tel|phone|address|note|diagnosis|dx|complaints?|vitals?|bp|pulse|temp|weight|height|spo2)\s*:/i;
const TABLE_HEADER_REGEX =
  /^(?:sr\.?\s*no\.?|s\.?\s*no\.?|#)?\s*(?:medicine|drug|medication)(?:\s+name)?\s+(?:dose|dosage|strength)\b/i;
const LABELED_MEDICINE_REGEX = /^(?:medicine|drug|medication|rx\s*item)\s*:\s*(.+)$/i;
const LABELED_DOSE_REGEX = /^(?:dose|dosage|strength)\s*:\s*(.+)$/i;
const LABELED_FREQ_REGEX = /^(?:frequency|freq|schedule|timing|sig)\s*:\s*(.+)$/i;
const LABELED_DUR_REGEX = /^(?:duration|course|for)\s*:\s*(.+)$/i;
const LABELED_INST_REGEX = /^(?:instructions?|directions?|advice|remarks?)\s*:\s*(.+)$/i;

function extractInstructions(text: string): string | null {
  const seen = new Set<string>();
  const matches: string[] = [];
  for (const m of text.matchAll(INSTRUCTION_REGEX_GLOBAL)) {
    const val = m[1]?.trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      matches.push(val);
    }
  }
  return matches.length > 0 ? matches.join(", ") : null;
}

function normalizeDurationToken(rawDur: string): string {
  return rawDur
    .replace(/\s+/g, " ")
    .replace(/\b(\d+)\s*d\b/i, "$1 days")
    .replace(/\b(\d+)\s*wks?\b/i, (_, n: string) => `${n} ${Number(n) === 1 ? "week" : "weeks"}`)
    .replace(/\b(\d+)\s*w\b/i, "$1 weeks")
    .replace(
      /\b(\d+)\s*(?:mths?|mos?)\b/i,
      (_, n: string) => `${n} ${Number(n) === 1 ? "month" : "months"}`,
    )
    .replace(/\b(\d+)\s*m\b/i, "$1 months")
    .trim();
}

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
      // Cluster text items spatially by visual row (Y desc) and sort left-to-right (X asc)
      // so multi-column PDF tables and out-of-order streams reconstruct complete prescription rows.
      interface PositionedTextItem {
        str: string;
        x: number;
        y: number;
        width: number;
        height: number;
        hasPosition: boolean;
      }
      const positioned: PositionedTextItem[] = [];
      for (const rawItem of textContent.items) {
        if (!("str" in rawItem)) continue;
        const str = rawItem.str ?? "";
        if (!str.trim()) continue;
        const hasPosition =
          Array.isArray(rawItem.transform) &&
          typeof rawItem.transform[4] === "number" &&
          typeof rawItem.transform[5] === "number";
        positioned.push({
          str,
          x: hasPosition ? rawItem.transform[4] : 0,
          y: hasPosition ? rawItem.transform[5] : 0,
          width: typeof rawItem.width === "number" ? rawItem.width : 0,
          height: typeof rawItem.height === "number" && rawItem.height > 0 ? rawItem.height : 10,
          hasPosition,
        });
      }

      const lines: string[] = [];
      if (positioned.length > 0 && positioned.every((it) => it.hasPosition)) {
        positioned.sort((a, b) => (Math.abs(b.y - a.y) > 0.5 ? b.y - a.y : a.x - b.x));
        const rows: Array<{ y: number; height: number; items: PositionedTextItem[] }> = [];
        for (const item of positioned) {
          const existingRow = rows.find(
            (r) => Math.abs(item.y - r.y) <= Math.max(3, Math.min(r.height, item.height) * 0.45),
          );
          if (existingRow) {
            existingRow.items.push(item);
          } else {
            rows.push({ y: item.y, height: item.height, items: [item] });
          }
        }
        rows.sort((a, b) => b.y - a.y);
        for (const row of rows) {
          row.items.sort((a, b) => a.x - b.x);
          let lineText = "";
          let prevEndX: number | null = null;
          for (const item of row.items) {
            const trimmed = item.str.trim();
            if (!trimmed) continue;
            if (!lineText) {
              lineText = trimmed;
            } else {
              const gap = prevEndX !== null ? item.x - prevEndX : 4;
              const needsSpace =
                gap > 1.2 && !/\s$/.test(lineText) && !/^[\s,.;:!?)]/.test(trimmed);
              lineText += (needsSpace ? " " : "") + trimmed;
            }
            prevEndX = item.x + item.width;
          }
          if (lineText.trim()) lines.push(lineText.trim());
        }
      } else {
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
      }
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

export interface PrescriptionReadResult {
  text: string;
  ocrConfidence?: number;
  sourceKind: "pdf_text" | "pdf_ocr" | "image_ocr" | "fixture";
}

export async function readPrescriptionClientWithMeta(
  file: File,
  onOcrProgress?: (update: OcrProgressUpdate) => void,
): Promise<PrescriptionReadResult> {
  const bytes = await readAllBytes(file);
  const cleanName = file.name.trim().toLowerCase();

  if (cleanName.endsWith(".pdf")) {
    // Check prefix ASCII for explicit test fixture marker without decoding compressed binary streams as UTF-8
    const headChunk = new TextDecoder("ascii", { fatal: false }).decode(bytes.slice(0, 4096));
    const explicitMarker = /CARELOOP_PDF_TEXT:([^\r\n]+(?:\r?\n[^\r\n]+)*)/.exec(headChunk);
    if (explicitMarker?.[1]) {
      return {
        text: explicitMarker[1]
          .replace(/%%EOF[\s\S]*$/i, "")
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.length > 0 && isReadableHumanLine(l))
          .join("\n")
          .trim(),
        sourceKind: "fixture",
      };
    }

    // Real PDF parser (handles compressed FlateDecode PDFs, tables, receipts, and multi-page documents cleanly)
    const pdfText = await extractPdfTextWithPdfJs(bytes);
    if (pdfText && !isGarbageText(pdfText)) {
      return { text: pdfText, sourceKind: "pdf_text" };
    }

    // Scanned image-only PDF fallback: render pages to canvas and run private in-browser OCR
    if (typeof window !== "undefined" && typeof Worker !== "undefined") {
      try {
        const { runBrowserOcrOnPdfPages } = await import("./browser-ocr");
        const ocrText = await runBrowserOcrOnPdfPages(bytes, onOcrProgress);
        if (ocrText) return { text: ocrText, sourceKind: "pdf_ocr" };
      } catch {
        // graceful fallback to unreadable prompt
      }
    }
    return { text: pdfText, sourceKind: "pdf_text" };
  }

  // Check explicit test fixture marker before running full browser OCR
  const asciiProbe = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const ocrMarker = /CARELOOP_OCR_TEXT:([\s\S]{4,2400})/.exec(asciiProbe);
  if (ocrMarker?.[1]) {
    return {
      text: ocrMarker[1]
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && isReadableHumanLine(l))
        .join("\n")
        .trim(),
      sourceKind: "fixture",
    };
  }

  // Real private in-browser OCR for JPG/JPEG/PNG prescription photos
  if (typeof window !== "undefined" && typeof Worker !== "undefined") {
    try {
      const { runBrowserOcrOnImageWithMeta } = await import("./browser-ocr");
      const ocrRes: BrowserOcrResult = await runBrowserOcrOnImageWithMeta(file, onOcrProgress);
      return {
        text: ocrRes.text,
        ocrConfidence: ocrRes.confidence,
        sourceKind: "image_ocr",
      };
    } catch {
      return { text: "", sourceKind: "image_ocr" };
    }
  }
  return { text: "", sourceKind: "image_ocr" };
}

export async function readPrescriptionTextClient(
  file: File,
  onOcrProgress?: (update: OcrProgressUpdate) => void,
): Promise<string> {
  const res = await readPrescriptionClientWithMeta(file, onOcrProgress);
  return res.text;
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

function extractFieldsFromLine(text: string): {
  writtenDosage: string | null;
  writtenFrequency: string | null;
  duration: string | null;
  instructions: string | null;
  hasUnclear: boolean;
} {
  const hasUnclear = UNCLEAR_REGEX.test(text);
  const strengthMatch = STRENGTH_DOSE_REGEX.exec(text);
  const doseMatch = strengthMatch ?? DOSE_REGEX.exec(text);
  const writtenDosage = (doseMatch?.[1] ?? doseMatch?.[2])?.trim() ?? null;

  const freqMatch = STRICT_FREQUENCY_REGEX.exec(text);
  const contextFreqMatch = writtenDosage ? DOSAGE_CONTEXT_FREQUENCY_REGEX.exec(text) : null;
  const rawFreq = (freqMatch?.[1] ?? freqMatch?.[2] ?? contextFreqMatch?.[1])?.trim() ?? null;
  const writtenFrequency = rawFreq ? rawFreq.replace(/\s*([-+])\s*/g, "$1") : null;

  const durMatch = DURATION_REGEX.exec(text);
  const rawDur = (durMatch?.[1] ?? durMatch?.[2] ?? durMatch?.[3])?.trim() ?? null;
  const duration = rawDur ? normalizeDurationToken(rawDur) : null;

  const instructions = extractInstructions(text);
  return { writtenDosage, writtenFrequency, duration, instructions, hasUnclear };
}

function finalizeEntryFields(entry: ExtractedMedicineEntry): ExtractedMedicineEntry {
  const hasUnclear = UNCLEAR_REGEX.test(entry.rawLine);
  const missingFields: string[] = [];
  if (!entry.writtenDosage) missingFields.push("Written dosage not clearly specified");
  if (!entry.writtenFrequency) missingFields.push("Frequency not clearly specified");
  if (!entry.duration) missingFields.push("Duration not specified");
  if (hasUnclear) missingFields.push("Marked illegible or unclear in document");
  return {
    ...entry,
    uncertain: !entry.writtenDosage || !entry.writtenFrequency || hasUnclear,
    missingFields,
  };
}

function mergeContinuationOntoEntry(
  entry: ExtractedMedicineEntry,
  line: string,
): ExtractedMedicineEntry | null {
  const labeledDose = LABELED_DOSE_REGEX.exec(line);
  if (labeledDose?.[1]) {
    const val = labeledDose[1].trim();
    const { writtenDosage } = extractFieldsFromLine(val);
    return finalizeEntryFields({
      ...entry,
      rawLine: `${entry.rawLine} | ${line}`,
      writtenDosage: entry.writtenDosage ?? writtenDosage ?? val,
    });
  }
  const labeledFreq = LABELED_FREQ_REGEX.exec(line);
  if (labeledFreq?.[1]) {
    const val = labeledFreq[1].trim();
    const { writtenFrequency, duration, instructions } = extractFieldsFromLine(val);
    return finalizeEntryFields({
      ...entry,
      rawLine: `${entry.rawLine} | ${line}`,
      writtenFrequency: entry.writtenFrequency ?? writtenFrequency ?? val,
      duration: entry.duration ?? duration,
      instructions: entry.instructions ?? instructions,
    });
  }
  const labeledDur = LABELED_DUR_REGEX.exec(line);
  if (labeledDur?.[1]) {
    const val = labeledDur[1].trim();
    const { duration } = extractFieldsFromLine(val);
    return finalizeEntryFields({
      ...entry,
      rawLine: `${entry.rawLine} | ${line}`,
      duration: entry.duration ?? duration ?? val,
    });
  }
  const labeledInst = LABELED_INST_REGEX.exec(line);
  if (labeledInst?.[1]) {
    const val = labeledInst[1].trim();
    const combinedInst = entry.instructions
      ? entry.instructions.toLowerCase().includes(val.toLowerCase())
        ? entry.instructions
        : `${entry.instructions}, ${val}`
      : val;
    return finalizeEntryFields({
      ...entry,
      rawLine: `${entry.rawLine} | ${line}`,
      instructions: combinedInst,
    });
  }

  // Plain continuation line directly below a medicine (e.g. "Twice daily for 5 days after food" or "1-0-1 x 5 days")
  const cleaned = line
    .replace(/^[•·\-*–—|]+\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 100) return null;

  const doseMatch = STRENGTH_DOSE_REGEX.exec(cleaned);
  if (doseMatch) return null; // Looks like a new medicine row with its own strength

  const freqMatch = STRICT_FREQUENCY_REGEX.exec(cleaned);
  const contextFreqMatch = DOSAGE_CONTEXT_FREQUENCY_REGEX.exec(cleaned);
  const durMatch = DURATION_REGEX.exec(cleaned);
  const inst = extractInstructions(cleaned);
  const rawFreq = (freqMatch?.[1] ?? freqMatch?.[2] ?? contextFreqMatch?.[1])?.trim() ?? null;
  const rawDur = (durMatch?.[1] ?? durMatch?.[2] ?? durMatch?.[3])?.trim() ?? null;

  // Only merge if the line actually starts with a schedule/duration/instruction cue
  // so prose advice or headings never get glued onto a medicine.
  const startsWithCue =
    (rawFreq && cleaned.toLowerCase().indexOf(rawFreq.toLowerCase()) <= 2) ||
    (rawDur &&
      cleaned.toLowerCase().indexOf(rawDur.toLowerCase()) <= 6 &&
      /^(?:for|x|×|\d)/i.test(cleaned)) ||
    (inst && cleaned.toLowerCase().indexOf(inst.split(",")[0]!.toLowerCase()) <= 2) ||
    /^take\b/i.test(cleaned);

  if (!startsWithCue || (!rawFreq && !rawDur && !inst)) {
    return null;
  }

  const nextFreq = rawFreq ? rawFreq.replace(/\s*([-+])\s*/g, "$1") : null;
  const nextDur = rawDur ? normalizeDurationToken(rawDur) : null;
  const combinedInst = inst
    ? entry.instructions
      ? Array.from(
          new Set(
            [...entry.instructions.split(","), ...inst.split(",")]
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ).join(", ")
      : inst
    : entry.instructions;

  return finalizeEntryFields({
    ...entry,
    rawLine: `${entry.rawLine} | ${cleaned}`,
    writtenFrequency: entry.writtenFrequency ?? nextFreq,
    duration: entry.duration ?? nextDur,
    instructions: combinedInst,
  });
}

function parseMedicineLine(line: string): ExtractedMedicineEntry | null {
  if (!isReadableHumanLine(line)) return null;
  const hasLeadingNoiseQuote = /^["'`~^*_\\/<>{}[\]=+]/.test(line.trim());
  const cleaned = line
    .replace(
      /^(?:Rx\.?|\(\d{1,2}\)|\d+[.)]|\d{1,2}\s+(?=(?:tab|cap|syp|syr|inj)\.?\s+\p{L}{2,})|\d{1,2}\s+(?!(?:mg|mcg|ml|g|iu|units?|tabs?|tablets?|caps?|capsules?|drops?)\b)(?=\p{L}{3,})|[-*•·"'`~^_\\/<>{}[\]=+|])+\s*/iu,
      "",
    )
    .replace(/\t+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (cleaned.length < 3) return null;

  const { writtenDosage, writtenFrequency, duration, instructions, hasUnclear } =
    extractFieldsFromLine(cleaned);

  const hasMedicineForm = MEDICINE_FORM_REGEX.test(cleaned);
  const hasMedicineCue =
    Boolean(writtenDosage) || Boolean(writtenFrequency) || /^rx\b/i.test(line) || hasMedicineForm;

  if (!hasMedicineCue) {
    return null;
  }

  // Reject isolated short OCR artifacts (like `"dest Bowe OD`) that carry no dosage, no duration,
  // and no medicine form token (`Tab`/`Cap`/`Syp`/`Rx`), and rely only on a 2-letter token (`OD`/`BD`).
  if (!writtenDosage && !duration && !hasMedicineForm) {
    const freqIsShortAbbrev =
      Boolean(writtenFrequency) && writtenFrequency!.replace(/\./g, "").trim().length <= 3;
    if (freqIsShortAbbrev || hasLeadingNoiseQuote) {
      return null;
    }
  }

  // If the line has NO dosage and starts right at the frequency phrase (e.g. "Twice daily for 5 days"),
  // it is a schedule continuation line, not a standalone medicine name.
  if (!writtenDosage && writtenFrequency) {
    const freqIdx = cleaned.toLowerCase().indexOf(writtenFrequency.toLowerCase());
    if (freqIdx >= 0 && freqIdx <= 2 && !MEDICINE_FORM_REGEX.test(cleaned.slice(0, freqIdx))) {
      return null;
    }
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
    .replace(/^["'`~^*_\\/<>{}[\]=+|.,:;\s-]+/, "")
    .replace(/["'`~^*_\\/<>{}[\]=+|.,:;\s(-]+$/, "")
    .trim();
  if (medicineName.length < 2) {
    medicineName = cleaned.split(/[\s|]+/)[0] || "Unnamed item";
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
  if (!/(?:\p{L}\p{M}*){3,}/u.test(medicineName)) {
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
  const key = raw.trim().toLowerCase().replace(/\./g, "").replace(/\+/g, "-");
  if (lang === "en") return raw;

  const everyHours = /^every\s+(\d+)\s+(?:hours?|hrs?)$/i.exec(key);
  if (everyHours) {
    const h = everyHours[1];
    return lang === "kn" ? `ಪ್ರತಿ ${h} ಗಂಟೆಗಳಿಗೊಮ್ಮೆ` : `हर ${h} घंटे में`;
  }

  const knMap: Record<string, string> = {
    "once daily": "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "once a day": "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "once in a day": "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "1 time a day": "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "1 time daily": "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "every day": "ಪ್ರತಿದಿನ",
    daily: "ಪ್ರತಿದಿನ",
    od: "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "1-0-0": "ಬೆಳಗ್ಗೆ ಒಂದು ಬಾರಿ (1-0-0)",
    "0-1-0": "ಮಧ್ಯಾಹ್ನ ಒಂದು ಬಾರಿ (0-1-0)",
    "0-0-1": "ರಾತ್ರಿ ಒಂದು ಬಾರಿ (0-0-1)",
    "1-0-1": "ಬೆಳಗ್ಗೆ ಮತ್ತು ರಾತ್ರಿ (1-0-1)",
    "1-1-0": "ಬೆಳಗ್ಗೆ ಮತ್ತು ಮಧ್ಯಾಹ್ನ (1-1-0)",
    "0-1-1": "ಮಧ್ಯಾಹ್ನ ಮತ್ತು ರಾತ್ರಿ (0-1-1)",
    "1-1-1": "ಬೆಳಗ್ಗೆ, ಮಧ್ಯಾಹ್ನ ಮತ್ತು ರಾತ್ರಿ (1-1-1)",
    "twice daily": "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "twice a day": "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "twice in a day": "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "two times a day": "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "two times daily": "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "2 times a day": "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "2 times daily": "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    bd: "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    bid: "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "thrice daily": "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    "thrice a day": "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    "three times a day": "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    "three times daily": "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    "3 times a day": "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    "3 times daily": "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    tds: "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    tid: "ದಿನಕ್ಕೆ ಮೂರು ಬಾರಿ",
    "four times a day": "ದಿನಕ್ಕೆ ನಾಲ್ಕು ಬಾರಿ",
    "four times daily": "ದಿನಕ್ಕೆ ನಾಲ್ಕು ಬಾರಿ",
    qid: "ದಿನಕ್ಕೆ ನಾಲ್ಕು ಬಾರಿ",
    "once weekly": "ವಾರಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "once a week": "ವಾರಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "every week": "ಪ್ರತಿ ವಾರ",
    weekly: "ವಾರಕ್ಕೆ ಒಂದು ಬಾರಿ",
    "twice weekly": "ವಾರಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "twice a week": "ವಾರಕ್ಕೆ ಎರಡು ಬಾರಿ",
    "every alternate day": "ದಿನ ಬಿಟ್ಟು ದಿನ",
    "alternate days": "ದಿನ ಬಿಟ್ಟು ದಿನ",
    "before breakfast": "ತಿಂಡಿಗೆ ಮೊದಲು",
    "after breakfast": "ತಿಂಡಿಯ ನಂತರ",
    "after lunch": "ಮಧ್ಯಾಹ್ನ ಊಟದ ನಂತರ",
    "before lunch": "ಮಧ್ಯಾಹ್ನ ಊಟದ ಮೊದಲು",
    "after dinner": "ರಾತ್ರಿ ಊಟದ ನಂತರ",
    "before dinner": "ರಾತ್ರಿ ಊಟದ ಮೊದಲು",
    "after meals": "ಊಟದ ನಂತರ",
    "before meals": "ಊಟದ ಮೊದಲು",
    "at bedtime": "ಮಲಗುವ ಸಮಯದಲ್ಲಿ",
    "before bed": "ಮಲಗುವ ಮೊದಲು",
    "before sleep": "ಮಲಗುವ ಮೊದಲು",
    hs: "ಮಲಗುವ ಸಮಯದಲ್ಲಿ",
    "at night": "ರಾತ್ರಿ",
    "in the morning": "ಬೆಳಗ್ಗೆ",
    "in the evening": "ಸಂಜೆ",
    "at noon": "ಮಧ್ಯಾಹ್ನ",
    "every morning": "ಪ್ರತಿದಿನ ಬೆಳಗ್ಗೆ",
    "every night": "ಪ್ರತಿದಿನ ರಾತ್ರಿ",
    "morning and evening": "ಬೆಳಗ್ಗೆ ಮತ್ತು ಸಂಜೆ",
    "morning and night": "ಬೆಳಗ್ಗೆ ಮತ್ತು ರಾತ್ರಿ",
    "morning and afternoon": "ಬೆಳಗ್ಗೆ ಮತ್ತು ಮಧ್ಯಾಹ್ನ",
    "afternoon and night": "ಮಧ್ಯಾಹ್ನ ಮತ್ತು ರಾತ್ರಿ",
    morning: "ಬೆಳಗ್ಗೆ",
    evening: "ಸಂಜೆ",
    night: "ರಾತ್ರಿ",
    sos: "ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ",
    prn: "ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ",
    "as needed": "ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ",
    "when needed": "ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ",
    "when required": "ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ",
    stat: "ತಕ್ಷಣವೇ ಒಂದು ಬಾರಿ",
  };
  const hiMap: Record<string, string> = {
    "once daily": "दिन में एक बार",
    "once a day": "दिन में एक बार",
    "once in a day": "दिन में एक बार",
    "1 time a day": "दिन में एक बार",
    "1 time daily": "दिन में एक बार",
    "every day": "रोज़",
    daily: "रोज़",
    od: "दिन में एक बार",
    "1-0-0": "सुबह एक बार (1-0-0)",
    "0-1-0": "दोपहर एक बार (0-1-0)",
    "0-0-1": "रात एक बार (0-0-1)",
    "1-0-1": "सुबह और रात (1-0-1)",
    "1-1-0": "सुबह और दोपहर (1-1-0)",
    "0-1-1": "दोपहर और रात (0-1-1)",
    "1-1-1": "सुबह, दोपहर और रात (1-1-1)",
    "twice daily": "दिन में दो बार",
    "twice a day": "दिन में दो बार",
    "twice in a day": "दिन में दो बार",
    "two times a day": "दिन में दो बार",
    "two times daily": "दिन में दो बार",
    "2 times a day": "दिन में दो बार",
    "2 times daily": "दिन में दो बार",
    bd: "दिन में दो बार",
    bid: "दिन में दो बार",
    "thrice daily": "दिन में तीन बार",
    "thrice a day": "दिन में तीन बार",
    "three times a day": "दिन में तीन बार",
    "three times daily": "दिन में तीन बार",
    "3 times a day": "दिन में तीन बार",
    "3 times daily": "दिन में तीन बार",
    tds: "दिन में तीन बार",
    tid: "दिन में तीन बार",
    "four times a day": "दिन में चार बार",
    "four times daily": "दिन में चार बार",
    qid: "दिन में चार बार",
    "once weekly": "सप्ताह में एक बार",
    "once a week": "सप्ताह में एक बार",
    "every week": "हर सप्ताह",
    weekly: "सप्ताह में एक बार",
    "twice weekly": "सप्ताह में दो बार",
    "twice a week": "सप्ताह में दो बार",
    "every alternate day": "एक दिन छोड़कर",
    "alternate days": "एक दिन छोड़कर",
    "before breakfast": "नाश्ते से पहले",
    "after breakfast": "नाश्ते के बाद",
    "after lunch": "दोपहर के खाने के बाद",
    "before lunch": "दोपहर के खाने से पहले",
    "after dinner": "रात के खाने के बाद",
    "before dinner": "रात के खाने से पहले",
    "after meals": "खाने के बाद",
    "before meals": "खाने से पहले",
    "at bedtime": "सोने के समय",
    "before bed": "सोने से पहले",
    "before sleep": "सोने से पहले",
    hs: "सोने के समय",
    "at night": "रात में",
    "in the morning": "सुबह",
    "in the evening": "शाम",
    "at noon": "दोपहर में",
    "every morning": "रोज़ सुबह",
    "every night": "रोज़ रात",
    "morning and evening": "सुबह और शाम",
    "morning and night": "सुबह और रात",
    "morning and afternoon": "सुबह और दोपहर",
    "afternoon and night": "दोपहर और रात",
    morning: "सुबह",
    evening: "शाम",
    night: "रात",
    sos: "ज़रूरत पड़ने पर",
    prn: "ज़रूरत पड़ने पर",
    "as needed": "ज़रूरत पड़ने पर",
    "when needed": "ज़रूरत पड़ने पर",
    "when required": "ज़रूरत पड़ने पर",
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
    ocrConfidence?: number;
    sourceKind?: PrescriptionReadResult["sourceKind"];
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
  for (const line of safeLines) {
    if (
      METADATA_SKIP_REGEX.test(line) ||
      METADATA_PREFIX_REGEX.test(line) ||
      TABLE_HEADER_REGEX.test(line)
    ) {
      continue;
    }

    const labeledMed = LABELED_MEDICINE_REGEX.exec(line);
    if (labeledMed?.[1]) {
      const rest = labeledMed[1].trim();
      const parsedLabeled = parseMedicineLine(rest);
      if (parsedLabeled) {
        items.push(parsedLabeled);
      } else if (rest.length >= 2 && /(?:\p{L}\p{M}*){2,}/u.test(rest)) {
        const fields = extractFieldsFromLine(rest);
        let medName = rest;
        if (fields.writtenDosage) {
          const idx = medName.toLowerCase().indexOf(fields.writtenDosage.toLowerCase());
          if (idx > 0) medName = medName.slice(0, idx);
        }
        medName = medName.replace(/[|\-:,;(]+$/g, "").trim();
        items.push(
          finalizeEntryFields({
            rawLine: line,
            medicineName: medName || rest,
            writtenDosage: fields.writtenDosage,
            writtenFrequency: fields.writtenFrequency,
            duration: fields.duration,
            instructions: fields.instructions,
            uncertain: true,
            missingFields: [],
          }),
        );
      }
      continue;
    }

    if (items.length > 0) {
      const merged = mergeContinuationOntoEntry(items[items.length - 1]!, line);
      if (merged) {
        items[items.length - 1] = merged;
        continue;
      }
    }

    const parsed = parseMedicineLine(line);
    if (parsed) {
      items.push(parsed);
    }
  }

  const uncertainFields: string[] = [];
  for (const item of items) {
    if (item.uncertain) {
      for (const missing of item.missingFields) {
        uncertainFields.push(`${item.medicineName}: ${missing}`);
      }
    }
  }

  const lowConfidenceNoise =
    meta.sourceKind === "image_ocr" &&
    typeof meta.ocrConfidence === "number" &&
    meta.ocrConfidence < 45 &&
    items.every((item) => !item.writtenDosage && !MEDICINE_FORM_REGEX.test(item.rawLine));

  if (items.length === 0 || lowConfidenceNoise) {
    const summaryPoints = extractReadableSummaryPoints(safeLines);
    const wordCount = (safeText.match(/(?:\p{L}\p{M}*){3,}/gu) ?? []).length;
    const highConfidenceSummary =
      !lowConfidenceNoise &&
      (meta.sourceKind !== "image_ocr" ||
        typeof meta.ocrConfidence !== "number" ||
        meta.ocrConfidence >= 55);
    if (highConfidenceSummary && summaryPoints.length > 0 && wordCount >= 3) {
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
        meta.sourceKind === "image_ocr"
          ? "We could not read handwritten or photographed medicines reliably with offline browser OCR. Take a flat, well-lit photo (or upload a typed prescription PDF) and confirm every medicine with your prescribing clinician or pharmacist."
          : "No medicine names, written dosages, or readable sentences could be reliably identified. Please upload a clearer document or consult your clinician.",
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

  const readRes = await readPrescriptionClientWithMeta(file, options.onOcrProgress);
  const analysis = analyzePrescriptionText(readRes.text, {
    ownerPatientId: options.ownerPatientId,
    originalFilename: file.name,
    contentType: file.type || "application/octet-stream",
    fileSizeBytes: file.size,
    aiProcessingConsent: options.aiProcessingConsent,
    ocrConfidence: readRes.ocrConfidence,
    sourceKind: readRes.sourceKind,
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
