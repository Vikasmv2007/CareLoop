package com.careloop.backend.prescription.service;

import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.ConsentRequiredException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.intake.model.Document;
import com.careloop.backend.intake.repository.DocumentRepository;
import com.careloop.backend.intake.service.DocumentStorageService;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.prescription.dto.PrescriptionDocumentDto;
import com.careloop.backend.prescription.dto.PrescriptionDocumentDto.ExtractedMedicineItem;
import com.careloop.backend.prescription.dto.PrescriptionDocumentDto.TtsAudioResponse;
import com.careloop.backend.prescription.model.PrescriptionDocument;
import com.careloop.backend.prescription.repository.PrescriptionDocumentRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class PrescriptionExplainerService {

    private final PrescriptionDocumentRepository prescriptionDocumentRepository;
    private final DocumentRepository documentRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final DocumentStorageService storageService;
    private final PrescriptionTextExtractorService extractorService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    @Value("${careloop.ai.gemini-api-key:}")
    private String geminiApiKey;

    @Value("${careloop.ai.tts-model:gemini-2.5-flash-preview-tts}")
    private String ttsModel;

    @Transactional
    public PrescriptionDocumentDto uploadAndProcess(
            String email,
            MultipartFile file,
            boolean aiProcessingConsent,
            String language,
            String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatient(user);

        DocumentStorageService.StoredFile stored = storageService.storePrescriptionDocument(file);
        String safeName = file.getOriginalFilename() != null
                ? file.getOriginalFilename().replaceAll("[^a-zA-Z0-9._-]", "_")
                : "prescription";

        Document doc = documentRepository.save(Document.builder()
                .patient(patient)
                .originalFilename(safeName)
                .storedFilename(stored.storedFilename())
                .storagePath(stored.storagePath())
                .contentType(stored.normalizedContentType())
                .fileSizeBytes(stored.size())
                .build());

        byte[] rawBytes = storageService.readStoredBytes(stored.storagePath());
        PrescriptionTextExtractorService.ExtractionResult extraction =
                extractorService.extractAndAnalyze(rawBytes, stored.normalizedContentType(), aiProcessingConsent);

        if (extraction.injectionDetected()) {
            auditService.log(email, user.getRoleId(), "PRESCRIPTION_DOC_INJECTION_DETECTED",
                    "Document:" + doc.getId(), ipAddress);
        }

        String status = extraction.unreadable() ? "UNREADABLE" : "PROCESSED";
        String expEn = buildExplanation(extraction, "EN");
        String expKn = buildExplanation(extraction, "KN");
        String expHi = buildExplanation(extraction, "HI");

        PrescriptionDocument rxDoc = prescriptionDocumentRepository.save(PrescriptionDocument.builder()
                .patient(patient)
                .document(doc)
                .aiProcessingConsent(aiProcessingConsent)
                .processingStatus(status)
                .needsReupload(extraction.unreadable())
                .unreadableReason(extraction.unreadableReason())
                .extractedRawText(extraction.rawText())
                .extractedItemsJson(writeJson(extraction.items()))
                .uncertainFieldsJson(writeJson(extraction.uncertainFields()))
                .safetyFlagsJson(writeJson(extraction.safetyFlags()))
                .explanationEn(expEn)
                .explanationKn(expKn)
                .explanationHi(expHi)
                .build());

        auditService.log(email, user.getRoleId(), "UPLOAD_PRESCRIPTION_DOC",
                "PrescriptionDocument:" + rxDoc.getId(), ipAddress);

        return mapDto(rxDoc, normalizeLanguage(language));
    }

    public List<PrescriptionDocumentDto> listMyDocuments(String email, String language) {
        Patient patient = getPatient(getUser(email));
        String lang = normalizeLanguage(language);
        return prescriptionDocumentRepository.findByPatientIdOrderByCreatedAtDesc(patient.getId())
                .stream()
                .map(d -> mapDto(d, lang))
                .toList();
    }

    public PrescriptionDocumentDto getMyDocument(String email, UUID id, String language, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatient(user);
        PrescriptionDocument rxDoc = getOwnedDocument(id, patient, email, user.getRoleId(), ipAddress);
        return mapDto(rxDoc, normalizeLanguage(language));
    }

    @Transactional
    public PrescriptionDocumentDto explainDocument(
            String email,
            UUID id,
            String language,
            boolean aiProcessingConsent,
            String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatient(user);
        PrescriptionDocument rxDoc = getOwnedDocument(id, patient, email, user.getRoleId(), ipAddress);

        if (!aiProcessingConsent && !rxDoc.isAiProcessingConsent()) {
            throw new ConsentRequiredException(
                    "Patient consent for automated prescription explanation is required before processing.");
        }
        if (aiProcessingConsent && !rxDoc.isAiProcessingConsent()) {
            rxDoc.setAiProcessingConsent(true);
            byte[] rawBytes = storageService.readStoredBytes(rxDoc.getDocument().getStoragePath());
            PrescriptionTextExtractorService.ExtractionResult reExtracted =
                    extractorService.extractAndAnalyze(rawBytes, rxDoc.getDocument().getContentType(), true);
            rxDoc.setProcessingStatus(reExtracted.unreadable() ? "UNREADABLE" : "PROCESSED");
            rxDoc.setNeedsReupload(reExtracted.unreadable());
            rxDoc.setUnreadableReason(reExtracted.unreadableReason());
            rxDoc.setExtractedRawText(reExtracted.rawText());
            rxDoc.setExtractedItemsJson(writeJson(reExtracted.items()));
            rxDoc.setUncertainFieldsJson(writeJson(reExtracted.uncertainFields()));
            rxDoc.setSafetyFlagsJson(writeJson(reExtracted.safetyFlags()));
            rxDoc.setExplanationEn(buildExplanation(reExtracted, "EN"));
            rxDoc.setExplanationKn(buildExplanation(reExtracted, "KN"));
            rxDoc.setExplanationHi(buildExplanation(reExtracted, "HI"));
            prescriptionDocumentRepository.save(rxDoc);
        }

        auditService.log(email, user.getRoleId(), "EXPLAIN_PRESCRIPTION_DOC",
                "PrescriptionDocument:" + rxDoc.getId(), ipAddress);
        return mapDto(rxDoc, normalizeLanguage(language));
    }

    public TtsAudioResponse synthesizeSpeech(String email, UUID id, String language, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatient(user);
        PrescriptionDocument rxDoc = getOwnedDocument(id, patient, email, user.getRoleId(), ipAddress);

        String lang = normalizeLanguage(language);
        String textToSpeak = switch (lang) {
            case "KN" -> rxDoc.getExplanationKn();
            case "HI" -> rxDoc.getExplanationHi();
            default -> rxDoc.getExplanationEn();
        };

        if (textToSpeak == null || textToSpeak.isBlank()) {
            return TtsAudioResponse.builder()
                    .available(false)
                    .provider("careloop-tts")
                    .language(lang)
                    .fallbackTextOnly(true)
                    .message("No explanation text is available for voice playback.")
                    .build();
        }

        if (geminiApiKey == null || geminiApiKey.isBlank()) {
            return TtsAudioResponse.builder()
                    .available(false)
                    .provider("gemini-tts")
                    .language(lang)
                    .fallbackTextOnly(true)
                    .message("Server TTS audio unavailable (GEMINI_API_KEY not configured). Use browser voice playback or read the text explanation.")
                    .build();
        }

        try {
            String base64Wav = callGeminiTts(textToSpeak, lang);
            auditService.log(email, user.getRoleId(), "PRESCRIPTION_TTS_SYNTHESIZED",
                    "PrescriptionDocument:" + rxDoc.getId(), ipAddress);
            return TtsAudioResponse.builder()
                    .available(true)
                    .provider("gemini-tts")
                    .language(lang)
                    .mimeType("audio/wav")
                    .audioBase64(base64Wav)
                    .fallbackTextOnly(false)
                    .message("Voice audio synthesized.")
                    .build();
        } catch (Exception e) {
            log.warn("Gemini TTS synthesis failed: {}", e.getMessage());
            return TtsAudioResponse.builder()
                    .available(false)
                    .provider("gemini-tts")
                    .language(lang)
                    .fallbackTextOnly(true)
                    .message("Server voice playback could not be generated. Please use browser voice playback or read the text summary.")
                    .build();
        }
    }

    private String callGeminiTts(String text, String lang) throws Exception {
        String voiceName = "KN".equals(lang) || "HI".equals(lang) ? "Kore" : "Zephyr";
        Map<String, Object> payload = Map.of(
                "contents", List.of(Map.of(
                        "role", "user",
                        "parts", List.of(Map.of(
                                "text", text,
                                "speechMetadata", Map.of("style", "Calm, clear healthcare educator speaking slowly")
                        ))
                )),
                "config", Map.of(
                        "responseModalities", List.of("AUDIO"),
                        "speechConfig", Map.of(
                                "voiceConfig", Map.of(
                                        "prebuiltVoiceConfig", Map.of("voiceName", voiceName)
                                )
                        )
                )
        );
        String endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + ttsModel + ":generateContent";
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(endpoint))
                .timeout(Duration.ofSeconds(20))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", geminiApiKey)
                .header("User-Agent", "aistudio-build")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(payload)))
                .build();

        HttpResponse<String> res = client.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() < 200 || res.statusCode() >= 300) {
            throw new IllegalStateException("Gemini TTS HTTP " + res.statusCode());
        }
        JsonNode root = objectMapper.readTree(res.body());
        String audio = root.path("candidates").path(0).path("content").path("parts").path(0).path("inlineData").path("data").asText("");
        if (audio.isBlank()) {
            throw new IllegalStateException("Empty audio response from TTS model");
        }
        return audio;
    }

    private String buildExplanation(PrescriptionTextExtractorService.ExtractionResult res, String lang) {
        if (res.unreadable()) {
            return switch (lang) {
                case "KN" -> "ನಿಮ್ಮ ಔಷಧ ಚೀಟಿಯನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ಓದಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಸ್ಪಷ್ಟವಾದ ಚಿತ್ರ ಅಥವಾ PDF ಅನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಅಥವಾ ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಫಾರ್ಮಸಿಸ್ಟ್ ಅವರೊಂದಿಗೆ ದೃಢೀಕರಿಸಿ.";
                case "HI" -> "आपका नुस्खा स्पष्ट रूप से पढ़ा नहीं जा सका। कृपया एक साफ़ फ़ोटो या PDF अपलोड करें, या अपने डॉक्टर या फ़ार्मासिस्ट से इसकी पुष्टि करें।";
                default -> "We could not read your uploaded prescription reliably. Please upload a clearer document or verify every medicine detail directly with your prescribing clinician or pharmacist.";
            };
        }

        StringBuilder sb = new StringBuilder();
        if ("KN".equals(lang)) {
            sb.append("1. ನಿಮ್ಮ ಔಷಧ ಚೀಟಿಯಿಂದ ತೆಗೆದ ವಿವರಗಳು:\n");
            for (ExtractedMedicineItem item : res.items()) {
                sb.append("- ").append(item.getMedicineName())
                        .append(" | ಪ್ರಮಾಣ: ").append(item.getWrittenDosage() != null ? item.getWrittenDosage() : "ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ / ಉಲ್ಲೇಖಿಸಿಲ್ಲ")
                        .append(" | ಆವರ್ತನ: ").append(item.getWrittenFrequency() != null ? item.getWrittenFrequency() : "ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ / ಉಲ್ಲೇಖಿಸಿಲ್ಲ");
                if (item.getDuration() != null) sb.append(" | ಅವಧಿ: ").append(item.getDuration());
                if (item.getInstructions() != null) sb.append(" | ಸೂಚನೆ: ").append(item.getInstructions());
                sb.append("\n");
            }
            sb.append("\n2. ಸರಳ ವಿವರಣೆ:\n");
            sb.append("ನಿಮ್ಮ ಚೀಟಿಯಲ್ಲಿ ಬರೆಯಲಾದ ಔಷಧಿಗಳನ್ನು ಮೇಲಿನ ಪ್ರಮಾಣ ಮತ್ತು ಸಮಯದಂತೆ ಮಾತ್ರ ತೆಗೆದುಕೊಳ್ಳಬೇಕು. ಯಾವುದೇ ಪ್ರಮಾಣವನ್ನು ಸ್ವತಃ ಬದಲಾಯಿಸಬೇಡಿ ಅಥವಾ ನಿಲ್ಲಿಸಬೇಡಿ.\n");
            if (!res.uncertainFields().isEmpty()) {
                sb.append("ಅಸ್ಪಷ್ಟ ಅಥವಾ ಕಾಣೆಯಾದ ಮಾಹಿತಿ: ").append(String.join("; ", res.uncertainFields())).append(".\n");
            }
            sb.append("ದಯವಿಟ್ಟು ಯಾವುದೇ ಸಂದೇಹಗಳನ್ನು ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಫಾರ್ಮಸಿಸ್ಟ್ ಅವರೊಂದಿಗೆ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.");
        } else if ("HI".equals(lang)) {
            sb.append("1. आपके नुस्खे से निकाली गई जानकारी:\n");
            for (ExtractedMedicineItem item : res.items()) {
                sb.append("- ").append(item.getMedicineName())
                        .append(" | खुराक: ").append(item.getWrittenDosage() != null ? item.getWrittenDosage() : "लिखी हुई नहीं / अस्पष्ट")
                        .append(" | समय/आवृत्ति: ").append(item.getWrittenFrequency() != null ? item.getWrittenFrequency() : "लिखी हुई नहीं / अस्पष्ट");
                if (item.getDuration() != null) sb.append(" | अवधि: ").append(item.getDuration());
                if (item.getInstructions() != null) sb.append(" | निर्देश: ").append(item.getInstructions());
                sb.append("\n");
            }
            sb.append("\n2. सरल भाषा में जानकारी:\n");
            sb.append("ऊपर दिखाई गई दवाएँ, खुराक और समय केवल आपके नुस्खे में लिखे शब्दों के आधार पर हैं। डॉक्टर से पूछे बिना कोई खुराक न बदलें या बंद न करें।\n");
            if (!res.uncertainFields().isEmpty()) {
                sb.append("अस्पष्ट या अनुपलब्ध विवरण: ").append(String.join("; ", res.uncertainFields())).append("।\n");
            }
            sb.append("किसी भी अनिश्चित जानकारी की पुष्टि अपने डॉक्टर या फ़ार्मासिस्ट से ज़रूर करें।");
        } else {
            sb.append("1. Extracted from your prescription:\n");
            for (ExtractedMedicineItem item : res.items()) {
                sb.append("- ").append(item.getMedicineName())
                        .append(" | Written dosage: ").append(item.getWrittenDosage() != null ? item.getWrittenDosage() : "Not clearly stated")
                        .append(" | Written frequency: ").append(item.getWrittenFrequency() != null ? item.getWrittenFrequency() : "Not clearly stated");
                if (item.getDuration() != null) sb.append(" | Duration: ").append(item.getDuration());
                if (item.getInstructions() != null) sb.append(" | Instructions: ").append(item.getInstructions());
                sb.append("\n");
            }
            sb.append("\n2. Plain-language explanation:\n");
            sb.append("Each line above reflects only what is written in your uploaded prescription. ");
            sb.append("This summary does not diagnose conditions, change dosages, or advise stopping medicines.\n");
            if (!res.uncertainFields().isEmpty()) {
                sb.append("Missing or unclear details: ").append(String.join("; ", res.uncertainFields())).append(".\n");
            }
            sb.append("Please confirm any missing or unclear details with your prescribing clinician or pharmacist before taking a dose.");
        }
        return sb.toString();
    }

    private PrescriptionDocument getOwnedDocument(UUID id, Patient patient, String email, String role, String ipAddress) {
        PrescriptionDocument rxDoc = prescriptionDocumentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Prescription document not found"));
        if (!rxDoc.getPatient().getId().equals(patient.getId())) {
            auditService.log(email, role, "UNAUTHORIZED_PRESCRIPTION_DOC_ACCESS",
                    "PrescriptionDocument:" + id, ipAddress);
            throw new AccessDeniedException("You do not have permission to access another patient's prescription document.");
        }
        return rxDoc;
    }

    private User getUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private Patient getPatient(User user) {
        return patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));
    }

    private String normalizeLanguage(String language) {
        if (language == null) return "EN";
        return switch (language.trim().toUpperCase(Locale.ROOT)) {
            case "KN", "KANNADA" -> "KN";
            case "HI", "HINDI", "HINGLISH" -> "HI";
            default -> "EN";
        };
    }

    private PrescriptionDocumentDto mapDto(PrescriptionDocument doc, String lang) {
        String activeExplanation = switch (lang) {
            case "KN" -> doc.getExplanationKn();
            case "HI" -> doc.getExplanationHi();
            default -> doc.getExplanationEn();
        };
        return PrescriptionDocumentDto.builder()
                .id(doc.getId())
                .documentId(doc.getDocument().getId())
                .patientId(doc.getPatient().getId())
                .originalFilename(doc.getDocument().getOriginalFilename())
                .contentType(doc.getDocument().getContentType())
                .fileSizeBytes(doc.getDocument().getFileSizeBytes())
                .aiProcessingConsent(doc.isAiProcessingConsent())
                .processingStatus(doc.getProcessingStatus())
                .needsReupload(doc.isNeedsReupload())
                .unreadableReason(doc.getUnreadableReason())
                .extractedRawText(doc.getExtractedRawText())
                .extractedItems(readList(doc.getExtractedItemsJson(), new TypeReference<>() {}))
                .uncertainFields(readList(doc.getUncertainFieldsJson(), new TypeReference<>() {}))
                .safetyFlags(readList(doc.getSafetyFlagsJson(), new TypeReference<>() {}))
                .explanationEn(doc.getExplanationEn())
                .explanationKn(doc.getExplanationKn())
                .explanationHi(doc.getExplanationHi())
                .activeLanguage(lang)
                .activeExplanation(activeExplanation)
                .clinicianVerificationNotice("Confirm any unclear or missing prescription information with your prescribing clinician or pharmacist.")
                .createdAt(doc.getCreatedAt())
                .build();
    }

    private String writeJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            return "[]";
        }
    }

    private <T> List<T> readList(String json, TypeReference<List<T>> typeRef) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, typeRef);
        } catch (Exception e) {
            return List.of();
        }
    }
}
