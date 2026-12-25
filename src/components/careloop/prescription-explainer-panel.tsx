import { useEffect, useRef, useState } from "react";
import {
  Download,
  FileText,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCare } from "@/lib/careloop/store";
import {
  synthesizePrescriptionTtsBackend,
  uploadPrescriptionDocumentBackend,
  type BackendPrescriptionDocumentDto,
} from "@/lib/careloop/api";
import { validateUploadFileContent } from "@/lib/careloop/models";
import {
  buildAnalysisFromVisionPayload,
  extractReadableSummaryPoints,
  getBcp47Tag,
  getSpeechSynthesisCapability,
  loadSpeechVoices,
  pickVoiceForLanguage,
  processPrescriptionFileClient,
  type PrescriptionAnalysisResult,
  type VisionOcrPayload,
  type VoicePlaybackStatus,
} from "@/lib/careloop/prescription-explainer";
import { splitTextForTts } from "@/lib/careloop/tts-handler";
import type { Language } from "@/lib/careloop/translations";
import { Note, Section, Status } from "./shared";

async function fileToBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function mapBackendDtoToAnalysis(dto: BackendPrescriptionDocumentDto): PrescriptionAnalysisResult {
  const splitSegments = (text: string) =>
    text
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const summaryPoints =
    dto.extractedItems.length === 0 && !dto.needsReupload
      ? extractReadableSummaryPoints((dto.extractedRawText || "").split(/\r?\n/))
      : undefined;

  return {
    id: dto.id,
    ownerPatientId: dto.patientId,
    originalFilename: dto.originalFilename,
    contentType: dto.contentType,
    fileSizeBytes: dto.fileSizeBytes,
    aiProcessingConsent: dto.aiProcessingConsent,
    processingStatus:
      dto.processingStatus === "REJECTED_INJECTION"
        ? "REJECTED_INJECTION"
        : dto.processingStatus === "UNREADABLE"
          ? "UNREADABLE"
          : "PROCESSED",
    documentKind: dto.needsReupload
      ? "unreadable"
      : dto.extractedItems.length > 0
        ? "prescription"
        : "summary",
    documentSummaryPoints: summaryPoints,
    needsReupload: dto.needsReupload,
    unreadableReason: dto.unreadableReason,
    extractedRawText: dto.extractedRawText,
    extractedItems: dto.extractedItems,
    uncertainFields: dto.uncertainFields,
    safetyFlags: dto.safetyFlags,
    explanations: {
      en: dto.explanationEn,
      kn: dto.explanationKn,
      hi: dto.explanationHi,
    },
    explanationSegments: {
      en: splitSegments(dto.explanationEn),
      kn: splitSegments(dto.explanationKn),
      hi: splitSegments(dto.explanationHi),
    },
    clinicianVerificationNotice: dto.clinicianVerificationNotice,
    createdAt: dto.createdAt,
  };
}

export function PrescriptionExplainerPanel() {
  const { state, dispatch, language, sessionMode, t } = useCare();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [aiConsent, setAiConsent] = useState(true);
  const [explainLang, setExplainLang] = useState<Language>(language);
  const [fileError, setFileError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [ocrProgressLabel, setOcrProgressLabel] = useState("");
  const [ocrModeNote, setOcrModeNote] = useState("");
  const [analysis, setAnalysis] = useState<PrescriptionAnalysisResult | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const [playbackStatus, setPlaybackStatus] = useState<VoicePlaybackStatus>("idle");
  const [playbackError, setPlaybackError] = useState("");
  const [activeSegmentIndex, setActiveSegmentIndex] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const cancelledRef = useRef(false);

  function validateAndSelectFile(file: File | null) {
    stopPlayback();
    setAnalysis(null);
    setConfirmed(false);
    setPlaybackError("");
    setOcrModeNote("");
    if (!file) {
      setSelectedFile(null);
      setFileError("");
      return;
    }
    const extOk = /\.(pdf|jpe?g|png)$/i.test(file.name.trim());
    const mime = (file.type || "").toLowerCase();
    const mimeOk =
      mime === "" ||
      mime === "application/pdf" ||
      mime === "image/jpeg" ||
      mime === "image/jpg" ||
      mime === "image/png";
    if (!extOk || !mimeOk) {
      setSelectedFile(null);
      const msg = t("rxInvalidFileType");
      setFileError(msg);
      toast.error(msg);
      return;
    }
    if (file.size <= 0) {
      setSelectedFile(null);
      setFileError(t("fileEmptyError"));
      toast.error(t("fileEmptyError"));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSelectedFile(null);
      setFileError(t("rxFileTooLarge"));
      toast.error(t("rxFileTooLarge"));
      return;
    }
    setFileError("");
    setSelectedFile(file);
  }

  useEffect(() => {
    setExplainLang(language);
  }, [language]);

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.getVoices?.();
      } catch {
        // ignore browser preload errors
      }
    }
  }, []);

  function stopPlayback() {
    cancelledRef.current = true;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore browser cleanup errors
      }
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    utteranceRef.current = null;
    setActiveSegmentIndex(null);
    setPlaybackStatus("idle");
  }

  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, []);

  async function handleAnalyze() {
    if (!selectedFile) {
      setFileError(t("rxSelectFileFirst"));
      return;
    }
    if (!aiConsent) {
      setFileError(t("rxConsentRequired"));
      toast.error(t("rxConsentRequired"));
      return;
    }

    stopPlayback();
    setFileError("");
    setPlaybackError("");
    setConfirmed(false);
    setOcrProgressLabel("");
    setOcrModeNote("");
    setProcessing(true);

    try {
      if (sessionMode === "backend") {
        const preCheck = await validateUploadFileContent(selectedFile, "prescription");
        if (!preCheck.valid) {
          setFileError(preCheck.reason);
          toast.error(preCheck.reason);
          return;
        }
        const remote = await uploadPrescriptionDocumentBackend(
          selectedFile,
          aiConsent,
          explainLang,
        );
        setAnalysis(mapBackendDtoToAnalysis(remote));
        dispatch({
          type: "log",
          message: `Uploaded prescription document ${selectedFile.name} to Spring Boot (${remote.processingStatus})`,
        });
        toast.success(remote.needsReupload ? t("rxUnreadableToast") : t("rxExtractedSuccess"));
      } else {
        const cleanName = selectedFile.name.trim().toLowerCase();
        const isImageUpload = /\.(jpe?g|png)$/i.test(cleanName);
        const inferredMime =
          selectedFile.type && selectedFile.type !== "application/octet-stream"
            ? selectedFile.type
            : cleanName.endsWith(".png")
              ? "image/png"
              : cleanName.endsWith(".pdf")
                ? "application/pdf"
                : "image/jpeg";
        const preCheck = await validateUploadFileContent(selectedFile, "prescription");
        if (!preCheck.valid) {
          setFileError(preCheck.reason);
          toast.error(preCheck.reason);
          return;
        }

        const isJsdom = typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent);
        const tryVisionOcr = async (
          payloadBase64: string,
          payloadMime: string,
        ): Promise<{ handled: boolean }> => {
          setOcrProgressLabel("Reading prescription with Vision AI…");
          try {
            const visionResp = await fetch("/careloop-vision-ocr", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                imageBase64: payloadBase64,
                mimeType: payloadMime,
                consent: aiConsent,
              }),
            });
            const rawText = await visionResp.text();
            let visionJson: Partial<VisionOcrPayload> & {
              ok?: boolean;
              code?: string;
              error?: string;
            } = {};
            try {
              visionJson = JSON.parse(rawText) as typeof visionJson;
            } catch {
              visionJson = {};
            }

            if (visionResp.ok && visionJson.ok) {
              const built = buildAnalysisFromVisionPayload(
                {
                  extractedRawText: visionJson.extractedRawText ?? "",
                  extractedItems: visionJson.extractedItems ?? [],
                  generalAdvice: visionJson.generalAdvice ?? [],
                  uncertainFields: visionJson.uncertainFields ?? [],
                  unreadableReason: visionJson.unreadableReason ?? null,
                },
                {
                  ownerPatientId: state.patient.name || "patient-demo-1",
                  originalFilename: selectedFile.name,
                  contentType: inferredMime,
                  fileSizeBytes: selectedFile.size,
                  aiProcessingConsent: aiConsent,
                },
              );
              setAnalysis(built);
              dispatch({
                type: "log",
                message: `Analyzed prescription ${selectedFile.name} with Vision AI (${built.processingStatus})`,
              });
              if (built.needsReupload) {
                toast.warning(t("rxUnreadableToast"));
              } else {
                toast.success(t("rxExtractedSuccess"));
              }
              return { handled: true };
            }

            if (visionResp.status === 400 && visionJson.error) {
              setFileError(visionJson.error);
              toast.error(visionJson.error);
              return { handled: true };
            }

            if (!isJsdom) {
              if (visionJson.code === "NO_KEY") {
                setOcrModeNote(
                  "Cursive doctor handwriting requires Vision AI on the server (GEMINI_API_KEY in Settings > Secrets). Running offline browser OCR instead, which works best on clear printed text.",
                );
              } else {
                setOcrModeNote(t("rxVisionUnavailableFallback"));
              }
            }
          } catch {
            if (!isJsdom) {
              setOcrModeNote(t("rxVisionUnavailableFallback"));
            }
          }
          return { handled: false };
        };

        // For uploaded prescription photos, normalize orientation/size and read handwritten text with Vision AI first.
        if (isImageUpload) {
          const { prepareImageForVisionOcr } = await import("@/lib/careloop/browser-ocr");
          const prepared = await prepareImageForVisionOcr(selectedFile, inferredMime);
          const visionAttempt = await tryVisionOcr(prepared.base64, prepared.mimeType);
          if (visionAttempt.handled) return;
        }

        const res = await processPrescriptionFileClient(selectedFile, {
          ownerPatientId: state.patient.name || "patient-demo-1",
          aiProcessingConsent: aiConsent,
          onOcrProgress: ({ stage, percent }) => {
            setOcrProgressLabel(`${stage}… ${percent}%`);
          },
        });
        if (!res.ok) {
          setFileError(res.reason);
          toast.error(res.reason);
          return;
        }

        // If a PDF is scanned/handwritten and offline PDF text + OCR could not extract medicines reliably,
        // send the PDF to Vision AI when online.
        if (cleanName.endsWith(".pdf") && res.analysis.needsReupload && !isJsdom) {
          const pdfBase64 = await fileToBase64(selectedFile);
          const pdfVisionAttempt = await tryVisionOcr(pdfBase64, "application/pdf");
          if (pdfVisionAttempt.handled) return;
        }

        setAnalysis(res.analysis);
        dispatch({
          type: "log",
          message: `Analyzed prescription ${selectedFile.name} (${res.analysis.processingStatus})`,
        });
        if (res.analysis.needsReupload) {
          toast.warning(t("rxUnreadableToast"));
        } else {
          toast.success(t("rxExtractedSuccess"));
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("rxProcessFailed");
      setFileError(msg);
      toast.error(msg);
    } finally {
      setOcrProgressLabel("");
      setProcessing(false);
    }
  }

  async function handlePlay() {
    if (!analysis) return;
    const segments = analysis.explanationSegments[explainLang];
    if (!segments || segments.length === 0) return;

    setPlaybackError("");
    cancelledRef.current = false;

    if (sessionMode === "backend") {
      try {
        const tts = await synthesizePrescriptionTtsBackend(analysis.id, explainLang);
        if (tts.available && tts.audioBase64) {
          const audio = new Audio(`data:${tts.mimeType || "audio/wav"};base64,${tts.audioBase64}`);
          audioRef.current = audio;
          setPlaybackStatus("playing");
          setActiveSegmentIndex(0);
          audio.onended = () => {
            setPlaybackStatus("completed");
            setActiveSegmentIndex(null);
          };
          audio.onerror = () => {
            setPlaybackStatus("error");
            setActiveSegmentIndex(null);
            setPlaybackError(t("rxVoiceErrorFallback"));
          };
          await audio.play();
          return;
        }
      } catch {
        // Fall through cleanly to browser Web Speech API or honest text-only fallback
      }
    }

    const playServerTtsSequence = async (targetSegments: string[], lang: Language) => {
      try {
        const queue: Array<{ segmentIdx: number; text: string }> = [];
        targetSegments.forEach((seg, segIdx) => {
          for (const chunk of splitTextForTts(seg, 170)) {
            queue.push({ segmentIdx: segIdx, text: chunk });
          }
        });
        if (queue.length === 0) return false;

        setPlaybackStatus("playing");

        for (let i = 0; i < queue.length; i++) {
          if (cancelledRef.current) return true;
          const item = queue[i]!;
          setActiveSegmentIndex(item.segmentIdx);

          const resp = await fetch("/careloop-tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: item.text, lang }),
          });
          if (cancelledRef.current) return true;
          if (!resp.ok) {
            return false;
          }
          const data = (await resp.json()) as {
            ok?: boolean;
            mimeType?: string;
            audioBase64?: string;
          };
          if (!data.ok || !data.audioBase64) {
            return false;
          }
          if (cancelledRef.current) return true;

          await new Promise<void>((resolve, reject) => {
            const audio = new Audio(
              `data:${data.mimeType || "audio/mpeg"};base64,${data.audioBase64}`,
            );
            audioRef.current = audio;
            audio.onended = () => {
              audioRef.current = null;
              resolve();
            };
            audio.onerror = () => {
              audioRef.current = null;
              reject(new Error("Audio playback failed"));
            };
            void audio.play().catch((err) => {
              audioRef.current = null;
              reject(err);
            });
          });
        }

        if (!cancelledRef.current) {
          setPlaybackStatus("completed");
          setActiveSegmentIndex(null);
        }
        return true;
      } catch {
        audioRef.current = null;
        return false;
      }
    };

    const cap = getSpeechSynthesisCapability();
    if (!cap.supported) {
      if (explainLang === "kn" || explainLang === "hi") {
        const played = await playServerTtsSequence(segments, explainLang);
        if (played) return;
      }
      setPlaybackStatus("unsupported");
      setActiveSegmentIndex(null);
      setPlaybackError(cap.reason || t("rxVoiceUnsupported"));
      return;
    }

    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const bcp47 = getBcp47Tag(explainLang);

      const startSpeaking = (voices: SpeechSynthesisVoice[]) => {
        if (cancelledRef.current) return;

        const chosenVoice = pickVoiceForLanguage(voices, explainLang);

        // When browser lacks Kannada/Hindi voice, stream real audio via /careloop-tts
        // instead of silently reading Kannada/Hindi with an English voice.
        if (!chosenVoice && (explainLang === "kn" || explainLang === "hi")) {
          void playServerTtsSequence(segments, explainLang).then((played) => {
            if (!played && !cancelledRef.current) {
              setPlaybackStatus("unsupported");
              setActiveSegmentIndex(null);
              setPlaybackError(
                explainLang === "kn"
                  ? t("rxVoiceLanguageMissingKn")
                  : t("rxVoiceLanguageMissingHi"),
              );
            }
          });
          return;
        }

        setPlaybackStatus("playing");

        const speakIndex = (idx: number) => {
          if (cancelledRef.current || idx >= segments.length) {
            if (!cancelledRef.current) {
              utteranceRef.current = null;
              setPlaybackStatus("completed");
              setActiveSegmentIndex(null);
            }
            return;
          }
          setActiveSegmentIndex(idx);
          const utter = new SpeechSynthesisUtterance(segments[idx]);
          utter.lang = chosenVoice?.lang || bcp47;
          utter.rate = 0.94;
          if (chosenVoice) {
            utter.voice = chosenVoice;
          }
          utteranceRef.current = utter;
          utter.onend = () => speakIndex(idx + 1);
          utter.onerror = () => {
            if (cancelledRef.current) return;
            utteranceRef.current = null;
            setPlaybackStatus("error");
            setActiveSegmentIndex(null);
            setPlaybackError(t("rxVoiceErrorFallback"));
          };
          synth.speak(utter);
        };

        speakIndex(0);
      };

      const immediateVoices = typeof synth.getVoices === "function" ? synth.getVoices() : [];
      if (immediateVoices.length > 0) {
        startSpeaking(immediateVoices);
      } else {
        const loadedVoices = await loadSpeechVoices(synth);
        startSpeaking(loadedVoices);
      }
    } catch {
      utteranceRef.current = null;
      setPlaybackStatus("error");
      setActiveSegmentIndex(null);
      setPlaybackError(t("rxVoiceErrorFallback"));
    }
  }

  function handlePause() {
    if (audioRef.current && playbackStatus === "playing") {
      audioRef.current.pause();
      setPlaybackStatus("paused");
      return;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.pause();
        setPlaybackStatus("paused");
      } catch {
        setPlaybackStatus("error");
        setPlaybackError(t("rxVoiceErrorFallback"));
      }
    }
  }

  function handleResume() {
    if (audioRef.current && playbackStatus === "paused") {
      void audioRef.current.play();
      setPlaybackStatus("playing");
      return;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.resume();
        setPlaybackStatus("playing");
      } catch {
        setPlaybackStatus("error");
        setPlaybackError(t("rxVoiceErrorFallback"));
      }
    }
  }

  const activeSegments = analysis?.explanationSegments[explainLang] ?? [];

  return (
    <Section
      title={t("rxExplainerTitle")}
      action={
        <Status tone={analysis?.needsReupload ? "amber" : "blue"}>{t("rxExplainerBadge")}</Status>
      }
    >
      <p className="muted-copy mb-4">{t("rxExplainerSub")}</p>

      <div className="care-field">
        <label htmlFor="rx-prescription-upload">{t("rxUploadLabel")}</label>
        <input
          id="rx-prescription-upload"
          ref={fileInputRef}
          type="file"
          aria-label={t("rxUploadLabel")}
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            e.target.value = "";
            validateAndSelectFile(file);
          }}
        />
        <div
          className={`rx-dropzone${isDragging ? " rx-dropzone-active" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isDragging) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const droppedFile = e.dataTransfer.files?.[0] ?? null;
            validateAndSelectFile(droppedFile);
          }}
        >
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={processing}
          >
            <Upload size={15} aria-hidden="true" />
            {selectedFile ? t("rxChangeFile") : t("rxChooseFile")}
          </Button>
          {selectedFile ? (
            <span className="report-chip">
              <FileText size={12} aria-hidden="true" />
              <span>{selectedFile.name}</span>
              <button
                type="button"
                className="report-chip-remove"
                aria-label={`${t("removeFileLabel")} ${selectedFile.name}`}
                onClick={() => {
                  stopPlayback();
                  setSelectedFile(null);
                  setAnalysis(null);
                  setConfirmed(false);
                  setFileError("");
                  setOcrModeNote("");
                  setPlaybackError("");
                }}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">{t("rxDropzoneHint")}</span>
          )}
        </div>
      </div>
      <p className="small-copy mt-2">{t("rxAcceptedFormatsNote")}</p>

      {fileError && (
        <p role="alert" className="field-error mt-2">
          {fileError}
        </p>
      )}

      <label className="checkbox-row mt-4">
        <input
          type="checkbox"
          checked={aiConsent}
          onChange={(e) => setAiConsent(e.target.checked)}
        />
        <span>{t("rxConsentLabel")}</span>
      </label>

      <div className="row-actions mt-4">
        <Button
          variant="default"
          disabled={!selectedFile || processing}
          onClick={() => void handleAnalyze()}
        >
          <FileText size={15} aria-hidden="true" />
          {processing ? ocrProgressLabel || t("rxProcessingLabel") : t("rxAnalyzeButton")}
        </Button>
        <Button variant="ghost" asChild>
          <a href="/careloop-demo-prescription.pdf" download="careloop-demo-prescription.pdf">
            <Download size={15} aria-hidden="true" />
            {t("rxDownloadSamplePdf")}
          </a>
        </Button>
      </div>

      {analysis && (
        <div className="mt-5 space-y-4">
          {ocrModeNote && <Note warning>{ocrModeNote}</Note>}
          {analysis.safetyFlags.length > 0 && (
            <div role="alert" className="error-summary">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert size={16} aria-hidden="true" />
                <span>{t("rxSafetyFlagHeading")}</span>
              </div>
              <ul className="mt-1 list-disc pl-5 text-xs">
                {analysis.safetyFlags.map((flag, i) => (
                  <li key={i}>{flag}</li>
                ))}
              </ul>
            </div>
          )}

          {analysis.needsReupload ? (
            <Note warning>
              <strong>{t("rxUnreadableHeading")}</strong>
              <p className="mt-1">{analysis.unreadableReason}</p>
            </Note>
          ) : (
            <>
              {analysis.extractedItems.length > 0 ? (
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{t("rxExtractedSectionTitle")}</h3>
                    <Status tone={analysis.uncertainFields.length > 0 ? "amber" : "green"}>
                      {analysis.uncertainFields.length > 0
                        ? t("rxUncertainBadge")
                        : t("rxExtractedBadge")}
                    </Status>
                  </div>
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>{t("drug")}</th>
                          <th>{t("dose")}</th>
                          <th>{t("frequency")}</th>
                          <th>{t("durationLabel")}</th>
                          <th>{t("instructions")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysis.extractedItems.map((item, idx) => (
                          <tr key={idx}>
                            <td>
                              <strong>{item.medicineName}</strong>
                              {item.uncertain && (
                                <span className="mt-1 block text-xs text-amber-600 dark:text-amber-400">
                                  {t("rxCheckWithClinician")}
                                </span>
                              )}
                            </td>
                            <td>{item.writtenDosage ?? t("rxNotSpecified")}</td>
                            <td>{item.writtenFrequency ?? t("rxNotSpecified")}</td>
                            <td>{item.duration ?? t("rxNotSpecified")}</td>
                            <td>{item.instructions ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {analysis.uncertainFields.length > 0 && (
                    <Note warning>
                      <strong>{t("rxMissingUncertainLabel")}</strong>
                      <ul className="mt-1 list-disc pl-5 text-xs">
                        {analysis.uncertainFields.map((field, idx) => (
                          <li key={idx}>{field}</li>
                        ))}
                      </ul>
                    </Note>
                  )}
                </div>
              ) : (
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{t("rxSummarySectionTitle")}</h3>
                    <Status tone="amber">{t("rxSummaryBadge")}</Status>
                  </div>
                  <div className="rounded-lg border border-border bg-card p-3 space-y-2 text-sm">
                    <p className="text-xs text-muted-foreground">{t("rxNoMedsInSummaryNote")}</p>
                    {(analysis.documentSummaryPoints ?? []).length > 0 ? (
                      <ul className="list-disc pl-5 space-y-1 text-foreground">
                        {(analysis.documentSummaryPoints ?? []).map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-muted-foreground">{t("rxUnreadableHeading")}</p>
                    )}
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-border bg-secondary/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Volume2 size={16} aria-hidden="true" />
                    <h3 className="text-sm font-semibold">{t("rxVoicePlayerTitle")}</h3>
                  </div>
                  <div className="segmented" role="group" aria-label={t("rxLanguageLabel")}>
                    {(
                      [
                        { code: "en", label: "English" },
                        { code: "kn", label: "ಕನ್ನಡ" },
                        { code: "hi", label: "हिन्दी" },
                      ] as const
                    ).map((item) => (
                      <Button
                        key={item.code}
                        size="sm"
                        variant={explainLang === item.code ? "default" : "ghost"}
                        onClick={() => {
                          stopPlayback();
                          setExplainLang(item.code);
                        }}
                      >
                        {item.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => void handlePlay()}
                    disabled={playbackStatus === "playing"}
                    aria-label={t("rxPlayVoice")}
                  >
                    <Play size={14} aria-hidden="true" />
                    {t("rxPlayVoice")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handlePause}
                    disabled={playbackStatus !== "playing"}
                    aria-label={t("rxPauseVoice")}
                  >
                    <Pause size={14} aria-hidden="true" />
                    {t("rxPauseVoice")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleResume}
                    disabled={playbackStatus !== "paused"}
                    aria-label={t("rxResumeVoice")}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    {t("rxResumeVoice")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={stopPlayback}
                    disabled={playbackStatus !== "playing" && playbackStatus !== "paused"}
                    aria-label={t("rxStopVoice")}
                  >
                    <Square size={14} aria-hidden="true" />
                    {t("rxStopVoice")}
                  </Button>
                  <Status
                    tone={
                      playbackStatus === "playing"
                        ? "green"
                        : playbackStatus === "error" || playbackStatus === "unsupported"
                          ? "amber"
                          : "neutral"
                    }
                  >
                    {playbackStatus === "playing"
                      ? t("rxVoicePlaying")
                      : playbackStatus === "paused"
                        ? t("rxVoicePaused")
                        : playbackStatus === "completed"
                          ? t("rxVoiceCompleted")
                          : playbackStatus === "unsupported" || playbackStatus === "error"
                            ? t("rxTextFallbackBadge")
                            : t("rxVoiceReady")}
                  </Status>
                </div>

                {playbackError && (
                  <p role="alert" className="field-error">
                    {playbackError}
                  </p>
                )}

                <div
                  className="space-y-2 rounded-md border border-border bg-card p-3 text-sm"
                  aria-live="polite"
                >
                  {activeSegments.map((seg, idx) => (
                    <p
                      key={idx}
                      className={
                        activeSegmentIndex === idx
                          ? "rounded bg-primary/15 px-2 py-1 font-medium text-foreground"
                          : "px-2 py-0.5 text-muted-foreground"
                      }
                    >
                      {seg}
                    </p>
                  ))}
                </div>
              </div>

              <Note>{analysis.clinicianVerificationNotice}</Note>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                {t("confirmTable")}
              </label>
              <Button
                disabled={!confirmed}
                onClick={() => {
                  dispatch({ type: "photoConfirm" });
                  toast.success(t("photoSaved"));
                }}
              >
                {t("savePhoto")}
              </Button>
              {state.photoConfirmed && <Note>{t("photoSaved")}</Note>}
            </>
          )}
        </div>
      )}
    </Section>
  );
}
