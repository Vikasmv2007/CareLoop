package com.careloop.backend.prescription.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PrescriptionDocumentDto {

    private UUID id;
    private UUID documentId;
    private UUID patientId;
    private String originalFilename;
    private String contentType;
    private long fileSizeBytes;
    private boolean aiProcessingConsent;
    private String processingStatus;
    private boolean needsReupload;
    private String unreadableReason;
    private String extractedRawText;
    private List<ExtractedMedicineItem> extractedItems;
    private List<String> uncertainFields;
    private List<String> safetyFlags;
    private String explanationEn;
    private String explanationKn;
    private String explanationHi;
    private String activeLanguage;
    private String activeExplanation;
    private String clinicianVerificationNotice;
    private OffsetDateTime createdAt;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ExtractedMedicineItem {
        private String rawLine;
        private String medicineName;
        private String writtenDosage;
        private String writtenFrequency;
        private String duration;
        private String instructions;
        private boolean uncertain;
        private List<String> missingFields;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ExplainRequest {
        private String language;
        private boolean aiProcessingConsent;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TtsAudioResponse {
        private boolean available;
        private String provider;
        private String language;
        private String mimeType;
        private String audioBase64;
        private boolean fallbackTextOnly;
        private String message;
    }
}
