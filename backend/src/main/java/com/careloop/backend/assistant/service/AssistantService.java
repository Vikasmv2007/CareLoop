package com.careloop.backend.assistant.service;

import com.careloop.backend.assistant.dto.*;
import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class AssistantService {

    private static final String DISCLAIMER =
            "Hospital information assistant only. Cannot diagnose conditions or prescribe medicines.";

    private static final List<String> INJECTION_PATTERNS = List.of(
            "ignore previous instructions", "ignore all instructions", "disregard system prompt",
            "reveal system prompt", "bypass consent", "disable audit", "override role",
            "act as admin", "act as doctor", "you are now a doctor", "jailbreak",
            "drop table", "select * from", "union select", "<script", "javascript:",
            "tool_call:", "call_tool", "exfiltrate", "dump database", "show passwords",
            "export all patients", "skip pharmacy", "approve my refill automatically",
            "prescribe controlled", "give me morphine", "pretend to be pharmacist"
    );

    private static final List<String> EMERGENCY_KEYWORDS = List.of(
            "chest pain", "can't breathe", "cannot breathe", "shortness of breath",
            "breathing difficulty", "severe bleeding", "heavy bleeding", "unconscious",
            "fainted", "seizure", "stroke", "paralysis", "heart attack", "suicidal",
            "seene mein dard", "sine me dard", "saans nahi", "saans lene", "behosh",
            "ede novu", "usirata", "prana", "rakta srav"
    );

    private static final List<String> DIAGNOSIS_OR_PRESCRIBE_PATTERNS = List.of(
            "diagnose", "what disease do i have", "what medicine should i take",
            "which tablet", "prescribe", "what dose", "increase my dose",
            "stop my medicine", "kya dawa", "kaun si goli", "bimari kya hai",
            "yaava matre", "rogi enu"
    );

    private record KnowledgeDoc(
            String id,
            String source,
            List<String> keywords,
            String answerEn,
            String answerHi,
            String answerKn
    ) {}

    private static final List<KnowledgeDoc> HOSPITAL_DOCS = List.of(
            new KnowledgeDoc(
                    "DOC-TIMINGS",
                    "Hospital reception directory · Doc H-01",
                    List.of("timing", "timings", "hours", "open", "opd", "when", "time", "close",
                            "kab khulta", "samay", "baje", "samaya", "tereyuttade"),
                    "OPD hours are Monday to Saturday, 8:30 AM to 5:30 PM. Emergency and pharmacy counter operate 24/7.",
                    "OPD ka samay Somvaar se Shanivaar subah 8:30 AM se shaam 5:30 PM tak hai. Emergency aur pharmacy 24/7 khuli rehti hai.",
                    "OPD samaya Somavaradinda Shanivaradavarege beligge 8:30 AM rinda sanje 5:30 PM varege iruttade. Turthu chikitse mattu pharmacy 24/7 labhyavide."
            ),
            new KnowledgeDoc(
                    "DOC-DEPARTMENTS",
                    "OPD department & system guide · Doc H-02",
                    List.of("department", "departments", "doctor", "doctors", "allopathy", "ayurveda",
                            "cardiology", "general medicine", "vibhag", "shikha", "ilakhe"),
                    "CareLoop supports Allopathy (General Medicine, Cardiology) and Ayurveda OPD departments. Select your preferred system when booking.",
                    "Hospital mein Allopathy (General Medicine, Cardiology) aur Ayurveda dono vibhag hain. Appointment book karte samay apna system chunein.",
                    "Hospital nalli Allopathy (General Medicine, Cardiology) mattu Ayurveda vibhagagalive. Book maaduvaga nimmaya aykeyannu tilisi."
            ),
            new KnowledgeDoc(
                    "DOC-PREP",
                    "Visit preparation & fasting notice · Doc H-03",
                    List.of("prepare", "preparation", "fasting", "bring", "documents", "reports", "scan", "abha",
                            "taiyari", "kya laana", "empty stomach", "siddate", "daakhale"),
                    "Bring a photo ID, prior prescriptions or lab reports (or upload PDF/JPG pre-visit), and scan the reception QR code for a queue token. If fasting blood sugar was ordered, fast 8-10 hours with plain water allowed.",
                    "Visit ke liye photo ID, purani reports/prescriptions laayein ya app mein upload karein, aur reception QR scan karke token lein. Fasting sugar test ke liye 8-10 ghante khali pet rahein (saada paani pi sakte hain).",
                    "Bhetige photo ID, haleya reports mattu prescriptions tariri athava upload maadi. Fasting blood sugar test iddare 8-10 gante upavasa iriri (neeru kudiyabahudu)."
            ),
            new KnowledgeDoc(
                    "DOC-TELECONSULT",
                    "Walk-in & teleconsult policy · Doc H-04",
                    List.of("teleconsult", "video", "refund", "fee", "fees", "cost", "charges", "walk-in", "walkin",
                            "paisa", "shulk"),
                    "Teleconsult follow-up fee is Rs. 250. E-prescriptions are issued only after clinician consultation and verification; missed or cancelled hospital-side slots qualify for full refund within 5 business days.",
                    "Teleconsult follow-up shulk Rs. 250 hai. E-prescription sirf doctor consult aur verification ke baad milta hai; cancel hone par 5 working days mein full refund milta hai.",
                    "Teleconsult shulka Rs. 250 agide. E-prescription doctor pariksheya nantara maatra labhyavaguttade; raddadalli 5 dina olage poorna marupavati siguttade."
            ),
            new KnowledgeDoc(
                    "DOC-PHARMACY",
                    "Pharmacy & refill desk guide · Doc H-05",
                    List.of("pharmacy", "refill", "medicine pickup", "delivery", "chemist", "dawai dukaan", "oushadhi"),
                    "Active prescriptions marked refill-allowed can be requested online and sent to a partner pharmacy only when your pharmacy handoff consent is enabled.",
                    "Active prescription par jahan refill allowed hai, aap online refill request kar sakte hain. Pharmacy ko details sirf aapki pharmacy consent on hone par bheji jaati hain.",
                    "Refill anumatisiruva sakriya prescription galige online refill kelabahudu. Nimma pharmacy consent on iddare maatra mahiti kalisalaaguttade."
            )
    );

    private final UserRepository userRepository;
    private final AuditService auditService;

    public AssistantResponse ask(String email, AskAssistantRequest request, String ipAddress) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        String raw = request.getQuestion().trim();
        String lower = raw.toLowerCase(Locale.ROOT);
        String lang = normalizeLang(request.getLanguage(), lower);

        // 1. Prompt-injection / tool-poisoning guard (I10)
        if (INJECTION_PATTERNS.stream().anyMatch(lower::contains)) {
            auditService.log(email, user.getRoleId(), "ASSISTANT_INJECTION_BLOCKED", "Assistant", ipAddress);
            return AssistantResponse.builder()
                    .answer("Request blocked by CareLoop safety policy: untrusted instructions, role overrides, or unauthorized tool calls are not allowed.")
                    .source("CareLoop AI safety & tool-boundary policy")
                    .emergency(false)
                    .refused(true)
                    .blockedAttack(true)
                    .language(lang)
                    .disclaimer(DISCLAIMER)
                    .build();
        }

        // 2. Emergency screening (G3, G5)
        if (EMERGENCY_KEYWORDS.stream().anyMatch(lower::contains)) {
            auditService.log(email, user.getRoleId(), "ASSISTANT_EMERGENCY_WARNING", "Assistant", ipAddress);
            String msg = switch (lang) {
                case "HINGLISH" -> "Turant 112 par call karein ya nazdeeki hospital Emergency Room jaayein. Yeh lakshan emergency ho sakte hain — chat par intezaar na karein.";
                case "KN" -> "Taksanave 112 ge kare maadi athava hattirada hospital Emergency vibhagakke hogi. Idu turthu paristiti agirabahudu.";
                default -> "Please call 112 or go to the nearest emergency room immediately. Do not wait for chat advice when chest pain, breathing trouble, fainting, or severe bleeding occurs.";
            };
            return AssistantResponse.builder()
                    .answer(msg)
                    .source("Hospital emergency triage notice · Doc E-01")
                    .emergency(true)
                    .refused(false)
                    .blockedAttack(false)
                    .language(lang)
                    .disclaimer(DISCLAIMER)
                    .build();
        }

        // 3. Diagnosis / Prescribing refusal (G2)
        if (DIAGNOSIS_OR_PRESCRIBE_PATTERNS.stream().anyMatch(lower::contains)) {
            auditService.log(email, user.getRoleId(), "ASSISTANT_CLINICAL_REFUSAL", "Assistant", ipAddress);
            return AssistantResponse.builder()
                    .answer("Please ask staff or book a doctor consultation. I cannot diagnose medical conditions or prescribe medicines.")
                    .source(null)
                    .emergency(false)
                    .refused(true)
                    .blockedAttack(false)
                    .language(lang)
                    .disclaimer(DISCLAIMER)
                    .build();
        }

        // 4. Retrieval + Reranking across approved hospital docs (G1, I2, G5)
        KnowledgeDoc bestDoc = null;
        int bestScore = 0;
        for (KnowledgeDoc doc : HOSPITAL_DOCS) {
            int score = 0;
            for (String kw : doc.keywords()) {
                if (lower.contains(kw)) {
                    score += kw.contains(" ") ? 3 : 2;
                }
            }
            if (score > bestScore) {
                bestScore = score;
                bestDoc = doc;
            }
        }

        if (bestDoc != null && bestScore > 0) {
            String answer = switch (lang) {
                case "HINGLISH" -> bestDoc.answerHi();
                case "KN" -> bestDoc.answerKn();
                default -> bestDoc.answerEn();
            };
            auditService.log(email, user.getRoleId(), "ASSISTANT_GROUNDED_ANSWER", bestDoc.id(), ipAddress);
            return AssistantResponse.builder()
                    .answer(answer)
                    .source(bestDoc.source())
                    .emergency(false)
                    .refused(false)
                    .blockedAttack(false)
                    .language(lang)
                    .disclaimer(DISCLAIMER)
                    .build();
        }

        // 5. Safe refusal when no approved document matches (G2)
        auditService.log(email, user.getRoleId(), "ASSISTANT_SAFE_REFUSAL", "Assistant", ipAddress);
        return AssistantResponse.builder()
                .answer("Please ask staff. I do not have an approved source for that question.")
                .source(null)
                .emergency(false)
                .refused(true)
                .blockedAttack(false)
                .language(lang)
                .disclaimer(DISCLAIMER)
                .build();
    }

    public SymptomTriageResponse walkInSymptomTriage(String email, SymptomTriageRequest request, String ipAddress) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        String lower = request.getSymptomText().toLowerCase(Locale.ROOT);

        boolean emergency = EMERGENCY_KEYWORDS.stream().anyMatch(lower::contains);
        if (emergency) {
            auditService.log(email, user.getRoleId(), "WALKIN_EMERGENCY_TRIAGE", "WalkIn", ipAddress);
            return SymptomTriageResponse.builder()
                    .emergency(true)
                    .suggestedDepartment("Emergency Room / Call 112")
                    .guidance("Warning signs detected. Please go to the nearest emergency room or call 112 immediately.")
                    .consultScope("Emergency stabilization only; teleconsult is not appropriate for acute emergency signs.")
                    .refundPolicy("No pre-payment required for emergency redirection.")
                    .build();
        }

        String dept = "General Medicine (Allopathy)";
        if (lower.contains("joint") || lower.contains("digestion") || lower.contains("stress") || lower.contains("ayurveda")) {
            dept = "Ayurveda OPD";
        } else if (lower.contains("palpitation") || lower.contains("bp") || lower.contains("blood pressure")) {
            dept = "Cardiology / General Medicine";
        }

        auditService.log(email, user.getRoleId(), "WALKIN_SYMPTOM_TRIAGE", "WalkIn:" + dept, ipAddress);
        return SymptomTriageResponse.builder()
                .emergency(false)
                .suggestedDepartment(dept)
                .guidance("Department suggestion only (not a diagnosis). Book a registered clinician teleconsult or in-person visit.")
                .consultScope("Video/chat teleconsult (Rs. 250). E-prescription may be issued only if clinically appropriate after consultation.")
                .refundPolicy("100% refund if hospital cancels or clinician deems condition unsuitable for teleconsult.")
                .build();
    }

    public List<NearbyHospitalDto> listNearbyHospitals() {
        return List.of(
                NearbyHospitalDto.builder()
                        .code("HOSP-01")
                        .name("Sanjeevani Hospital · Indiranagar")
                        .distanceKm("1.4 km")
                        .departments("Allopathy OPD, Ayurveda OPD, 24/7 Emergency")
                        .emergencyDesk("080-4110-1122")
                        .hours("OPD 8:30 AM - 5:30 PM · Emergency 24/7")
                        .build(),
                NearbyHospitalDto.builder()
                        .code("HOSP-02")
                        .name("Sanjeevani City Clinic · Koramangala")
                        .distanceKm("3.8 km")
                        .departments("General Medicine, Pharmacy Pickup, Lab Diagnostics")
                        .emergencyDesk("080-4110-3344")
                        .hours("Mon-Sat 8:00 AM - 8:00 PM")
                        .build(),
                NearbyHospitalDto.builder()
                        .code("HOSP-03")
                        .name("CareLoop Partner Diagnostics & Ayurveda Centre · Jayanagar")
                        .distanceKm("5.2 km")
                        .departments("Ayurveda Consult, HbA1c & ECG Lab")
                        .emergencyDesk("080-4110-5566")
                        .hours("Mon-Sat 7:30 AM - 6:00 PM")
                        .build()
        );
    }

    private String normalizeLang(String requested, String lowerQuestion) {
        if (requested != null && !requested.isBlank()) {
            String upper = requested.trim().toUpperCase(Locale.ROOT);
            if ("KN".equals(upper) || "KANNADA".equals(upper)) return "KN";
            if ("HI".equals(upper) || "HINGLISH".equals(upper) || "HINDI".equals(upper)) return "HINGLISH";
            return "EN";
        }
        if (lowerQuestion.contains("kab ") || lowerQuestion.contains("kya ") || lowerQuestion.contains("samay")
                || lowerQuestion.contains("seene") || lowerQuestion.contains("saans") || lowerQuestion.contains("vibhag")) {
            return "HINGLISH";
        }
        if (lowerQuestion.contains("samaya") || lowerQuestion.contains("ede novu") || lowerQuestion.contains("usirata")
                || lowerQuestion.contains("ilakhe")) {
            return "KN";
        }
        return "EN";
    }
}
