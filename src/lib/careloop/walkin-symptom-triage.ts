import type { Language } from "./translations";
import { emergencyWords, injectionPattern, clinicalRefusalPattern } from "./models";

export type TriageUrgency = "emergency" | "urgent" | "routine" | "self-care-info";

export interface SymptomDepartmentRule {
  id: string;
  department: Record<Language, string>;
  doctorMatchId: string;
  urgency: Exclude<TriageUrgency, "emergency">;
  keywords: RegExp;
  guidance: Record<Language, string>;
  prepareChecklist: Record<Language, string>;
  redFlags: Record<Language, string>;
  canTeleconsult: boolean;
}

export interface WalkinTriageMessageInput {
  userText: string;
  language: Language;
  previousDepartmentId?: string | null;
  previousSymptoms?: string[];
}

export interface WalkinTriageResult {
  departmentId: string | null;
  department: string;
  suggestedDoctorId: string | null;
  urgency: TriageUrgency;
  emergency: boolean;
  refused: boolean;
  blockedAttack: boolean;
  canTeleconsult: boolean;
  answer: string;
  prepareChecklist: string | null;
  redFlags: string | null;
  followUpQuestion: string | null;
  matchedSymptoms: string[];
  source: string;
  isFollowUp: boolean;
}

export const WALKIN_SYMPTOM_RULES: SymptomDepartmentRule[] = [
  {
    id: "cardiology",
    department: {
      en: "Cardiology / General Medicine",
      kn: "ಹೃದ್ರೋಗ / ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ",
      hi: "कार्डियोलॉजी / जनरल मेडिसिन",
    },
    doctorMatchId: "arjun",
    urgency: "urgent",
    keywords:
      /\b(palpitation|palpitations|racing heart|fast heart|irregular heartbeat|high bp|low bp|blood pressure|hypertension|bp spike|chest tightness|heartburn with sweat|ankle swelling)\b|ಹೃದಯ ಬಡಿತ|ರಕ್ತದೊತ್ತಡ|धड़कन|ब्लड प्रेशर|बीपी/i,
    guidance: {
      en: "Symptoms related to blood pressure or heart rhythm are best reviewed promptly in Cardiology or General Medicine. Please bring any recent BP readings.",
      kn: "ರಕ್ತದೊತ್ತಡ ಅಥವಾ ಹೃದಯ ಬಡಿತಕ್ಕೆ ಸಂಬಂಧಿಸಿದ ಲಕ್ಷಣಗಳನ್ನು ಹೃದ್ರೋಗ ಅಥವಾ ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ ವಿಭಾಗದಲ್ಲಿ ತಕ್ಷಣ ಪರಿಶೀಲಿಸಿ. ಇತ್ತೀಚಿನ ಬಿಪಿ ವರದಿ ತನ್ನಿ.",
      hi: "ब्लड प्रेशर या दिल की धड़कन से जुड़े लक्षणों की जाँच कार्डियोलॉजी या जनरल मेडिसिन में जल्दी करानी चाहिए। कृपया हाल की बीपी रीडिंग साथ लाएँ।",
    },
    prepareChecklist: {
      en: "Bring recent BP log, current heart/BP medicines, and prior ECG reports.",
      kn: "ಇತ್ತೀಚಿನ ಬಿಪಿ ದಾಖಲೆ, ಪ್ರಸ್ತುತ ಔಷಧಗಳು ಮತ್ತು ಹಳೆಯ ಇಸಿಜಿ ವರದಿಗಳನ್ನು ತನ್ನಿ.",
      hi: "हाल का बीपी लॉग, वर्तमान दवाइयाँ और पुरानी ईसीजी रिपोर्ट साथ लाएँ।",
    },
    redFlags: {
      en: "If pain spreads to arm/jaw, or you feel breathless, dizzy, or sweaty, call 112 immediately.",
      kn: "ನೋವು ತೋಳು/ದವಡೆಗೆ ಹರಡಿದರೆ ಅಥವಾ ಉಸಿರಾಟದ ತೊಂದರೆ, ತಲೆತಿರುಗುವಿಕೆ ಇದ್ದರೆ ತಕ್ಷಣ 112 ಕರೆ ಮಾಡಿ.",
      hi: "यदि दर्द बाँह/जबड़े तक फैले, सांस फूले, चक्कर या पसीना आए तो तुरंत 112 पर कॉल करें।",
    },
    canTeleconsult: true,
  },
  {
    id: "pulmonology",
    department: {
      en: "Pulmonology / General Medicine",
      kn: "ಶ್ವಾಸಕೋಶ ವಿಭಾಗ / ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ",
      hi: "पल्मोनोलॉजी / जनरल मेडिसिन",
    },
    doctorMatchId: "meera",
    urgency: "urgent",
    keywords:
      /\b(wheez|wheezing|asthma|persistent cough|chronic cough|cough with blood|phlegm|mucus|chest congestion|coughing|cold and cough|dry cough|wet cough|bronchitis)\b|ಕೆಮ್ಮು|ಕಫ|खांसी|बलगम|अस्थमा|जुकाम/i,
    guidance: {
      en: "Ongoing cough, wheezing, or chest congestion is best routed to Pulmonology or General Medicine so a clinician can listen to your lungs.",
      kn: "ನಿರಂತರ ಕೆಮ್ಮು, ಉಬ್ಬಸ ಅಥವಾ ಎದೆಯಲ್ಲಿ ಕಫ ಇದ್ದರೆ ಶ್ವಾಸಕೋಶ ವಿಭಾಗ ಅಥವಾ ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯದಲ್ಲಿ ಪರೀಕ್ಷಿಸಿಕೊಳ್ಳಿ.",
      hi: "लगातार खांसी, घरघराहट या सीने में जकड़न के लिए पल्मोनोलॉजी या जनरल मेडिसिन विभाग उपयुक्त है।",
    },
    prepareChecklist: {
      en: "Note how many days the cough has lasted, whether you have fever, and bring any inhaler you use.",
      kn: "ಕೆಮ್ಮು ಎಷ್ಟು ದಿನಗಳಿಂದ ಇದೆ, ಜ್ವರ ಇದೆಯೇ ಎಂದು ಗುರುತು ಮಾಡಿ; ಇನ್ಹೇಲರ್ ಇದ್ದರೆ ತನ್ನಿ.",
      hi: "खांसी कितने दिनों से है, बुखार है या नहीं, नोट करें और यदि इनहेलर उपयोग करते हैं तो साथ लाएँ।",
    },
    redFlags: {
      en: "Seek emergency care (112) for severe breathlessness, bluish lips, or coughing up blood.",
      kn: "ತೀವ್ರ ಉಸಿರಾಟದ ತೊಂದರೆ, ತುಟಿ ನೀಲಿ ಬಣ್ಣ ಅಥವಾ ಕೆಮ್ಮಿನಲ್ಲಿ ರಕ್ತ ಬಂದರೆ ತಕ್ಷಣ 112 ಕರೆ ಮಾಡಿ.",
      hi: "तेज़ सांस फूलने, होंठ नीले पड़ने या खांसी में खून आने पर तुरंत 112 पर कॉल करें।",
    },
    canTeleconsult: true,
  },
  {
    id: "ent",
    department: {
      en: "ENT (Ear, Nose & Throat)",
      kn: "ಇಎನ್‌ಟಿ (ಕಿವಿ, ಮೂಗು, ಗಂಟಲು)",
      hi: "ईएनटी (कान, नाक और गला)",
    },
    doctorMatchId: "meera",
    urgency: "routine",
    keywords:
      /\b(sore throat|throat pain|tonsil|tonsils|ear pain|earache|ear discharge|blocked ear|hearing loss|sinus|sinusitis|runny nose|nasal congestion|nosebleed|hoarse|voice loss|stuffy nose)\b|ಗಂಟಲು ನೋವು|ಕಿವಿ ನೋವು|ಮೂಗು ಕಟ್ಟಿದ|गले में दर्द|कान दर्द|साइनस|नाक बंद/i,
    guidance: {
      en: "Ear, nose, sinus, or throat discomfort is best evaluated by ENT (or General Medicine if accompanied by general fever).",
      kn: "ಕಿವಿ, ಮೂಗು, ಸೈನಸ್ ಅಥವಾ ಗಂಟಲು ನೋವಿಗೆ ಇಎನ್‌ಟಿ ವಿಭಾಗ ಸೂಕ್ತ (ಜ್ವರವಿದ್ದರೆ ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯವನ್ನೂ ನೋಡಬಹುದು).",
      hi: "कान, नाक, साइनस या गले की तकलीफ के लिए ईएनटी विभाग (या बुखार के साथ होने पर जनरल मेडिसिन) उपयुक्त है।",
    },
    prepareChecklist: {
      en: "Note symptom duration, fever, and any difficulty swallowing or hearing.",
      kn: "ಲಕ್ಷಣಗಳ ಅವಧಿ, ಜ್ವರ, ನುಂಗಲು ಅಥವಾ ಕೇಳಲು ತೊಂದರೆ ಇದೆಯೇ ಎಂದು ತಿಳಿಸಿ.",
      hi: "लक्षणों की अवधि, बुखार और निगलने या सुनने में किसी भी कठिनाई को नोट करें।",
    },
    redFlags: {
      en: "Go to Emergency / call 112 if swallowing saliva becomes difficult, breathing narrows, or severe face swelling appears.",
      kn: "ನುಂಗಲು/ಉಸಿರಾಡಲು ತೀವ್ರ ತೊಂದರೆ ಅಥವಾ ಮುಖದಲ್ಲಿ ಊತ ಕಂಡುಬಂದರೆ ತಕ್ಷಣ 112 ಕರೆ ಮಾಡಿ.",
      hi: "निगलने या सांस लेने में गंभीर दिक्कत या चेहरे पर तेज़ सूजन होने पर तुरंत 112 पर कॉल करें।",
    },
    canTeleconsult: true,
  },
  {
    id: "orthopedics",
    department: {
      en: "Orthopedics",
      kn: "ಎಲುಬು ಮತ್ತು ಕೀಲು ವಿಭಾಗ (ಆರ್ಥೋ)",
      hi: "ऑर्थोपेडिक्स (हड्डी एवं जोड़)",
    },
    doctorMatchId: "kavya",
    urgency: "routine",
    keywords:
      /\b(knee pain|back pain|lower back|neck pain|shoulder pain|ankle|sprain|fracture|broken bone|joint pain|joints|stiff joint|swollen joint|arthritis|heel pain|wrist pain|elbow pain|leg pain|hip pain|muscle pull|sports injury|sciatica)\b|ಮಂಡಿ ನೋವು|ಬೆನ್ನು ನೋವು|ಕೀಲು ನೋವು|कमर दर्द|घुटने में दर्द|जोड़ों का दर्द|मोच|हड्डी/i,
    guidance: {
      en: "Bone, joint, back, or injury pain is best routed to Orthopedics. For long-term stiffness without injury, Ayurveda OPD is also available.",
      kn: "ಮೂಳೆ, ಕೀಲು, ಬೆನ್ನು ನೋವು ಅಥವಾ ಗಾಯಕ್ಕೆ ಆರ್ಥೋ ವಿಭಾಗ ಸೂಕ್ತ. ದೀರ್ಘಕಾಲದ ಬಿಗಿತಕ್ಕೆ ಆಯುರ್ವೇದ ಒಪಿಡಿಯೂ ಲಭ್ಯವಿದೆ.",
      hi: "हड्डी, जोड़, कमर दर्द या चोट के लिए ऑर्थोपेडिक्स विभाग उपयुक्त है। पुरानी जकड़न के लिए आयुर्वेद ओपीडी भी उपलब्ध है।",
    },
    prepareChecklist: {
      en: "Bring any prior X-ray/MRI reports and note whether a fall or injury occurred.",
      kn: "ಹಳೆಯ ಎಕ್ಸ್-ರೇ/ಎಂಆರ್‌ಐ ವರದಿಗಳಿದ್ದರೆ ತನ್ನಿ; ಬಿದ್ದಿರುವುದು ಅಥವಾ ಗಾಯವಾಗಿದೆಯೇ ಎಂದು ತಿಳಿಸಿ.",
      hi: "यदि पहले एक्स-रे/एमआरआई हुआ हो तो रिपोर्ट लाएँ और बताएँ कि कोई चोट या गिरना हुआ था या नहीं।",
    },
    redFlags: {
      en: "Seek urgent emergency care if you cannot bear weight, see a deformity, or lose numbness/control in legs.",
      kn: "ಭಾರ ಹಾಕಲು ಆಗದಿದ್ದರೆ, ಮೂಳೆ ತಿರುಗಿದ್ದರೆ ಅಥವಾ ಕಾಲಿನಲ್ಲಿ ಸಂವೇದನೆ ಹೋದರೆ ತಕ್ಷಣ ತುರ್ತು ವಿಭಾಗಕ್ಕೆ ಹೋಗಿ.",
      hi: "यदि वज़न नहीं रख पा रहे, हड्डी टेढ़ी दिखे या पैरों में सुन्नपन हो तो तुरंत आपातकालीन विभाग जाएँ।",
    },
    canTeleconsult: true,
  },
  {
    id: "dermatology",
    department: {
      en: "Dermatology (Skin, Hair & Nails)",
      kn: "ಚರ್ಮರೋಗ ವಿಭಾಗ",
      hi: "डर्मेटोलॉजी (त्वचा विशेषज्ञ)",
    },
    doctorMatchId: "meera",
    urgency: "routine",
    keywords:
      /\b(rash|rashes|skin|itch|itching|itchy|hives|eczema|acne|pimple|pimples|fungal|ringworm|dandruff|hair fall|hair loss|blister|boil|allergy skin|red patches|dry skin|psoriasis|urticaria|burn minor|insect bite)\b|ಚರ್ಮ|ತುರಿಕೆ|ದದ್ದು|खुजली|दाने|चकत्ते|त्वचा|बाल झड़ना/i,
    guidance: {
      en: "Rashes, itching, acne, fungal marks, or hair/nail issues are best reviewed by Dermatology.",
      kn: "ದದ್ದು, ತುರಿಕೆ, ಮೊಡವೆ ಅಥವಾ ಚರ್ಮದ ಸಮಸ್ಯೆಗಳಿಗೆ ಚರ್ಮರೋಗ ವಿಭಾಗ ಸೂಕ್ತ.",
      hi: "दाने, खुजली, मुंहासे, फंगल या त्वचा संबंधी समस्याओं के लिए डर्मेटोलॉजी विभाग उपयुक्त है।",
    },
    prepareChecklist: {
      en: "Note new soaps, creams, medicines, or foods started before the rash appeared.",
      kn: "ದದ್ದು ಬರುವ ಮೊದಲು ಬಳಸಿದ ಹೊಸ ಸೋಪ್, ಕ್ರೀಮ್, ಔಷಧ ಅಥವಾ ಆಹಾರವನ್ನು ಗುರುತು ಮಾಡಿ.",
      hi: "दाने निकलने से पहले शुरू किए गए किसी नए साबुन, क्रीम, दवा या भोजन को नोट करें।",
    },
    redFlags: {
      en: "Call 112 immediately if a rash comes with lip/tongue swelling, hoarseness, or trouble breathing.",
      kn: "ದದ್ದುಗಳೊಂದಿಗೆ ತುಟಿ/ನಾಲಿಗೆ ಊತ ಅಥವಾ ಉಸಿರಾಟದ ತೊಂದರೆ ಇದ್ದರೆ ತಕ್ಷಣ 112 ಕರೆ ಮಾಡಿ.",
      hi: "यदि दानों के साथ होंठ/जीभ सूज जाए या सांस लेने में दिक्कत हो तो तुरंत 112 पर कॉल करें।",
    },
    canTeleconsult: true,
  },
  {
    id: "gastro",
    department: {
      en: "Gastroenterology / General Medicine",
      kn: "ಜೀರ್ಣಾಂಗ ವಿಭಾಗ / ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ",
      hi: "गैस्ट्रोएंटरोलॉजी / जनरल मेडिसिन",
    },
    doctorMatchId: "meera",
    urgency: "routine",
    keywords:
      /\b(stomach|stomach pain|abdomen|abdominal|gastric|gas|acidity|acid reflux|gerd|bloating|nausea|vomit|vomiting|diarrhea|diarrhoea|loose motion|loose motions|constipation|indigestion|digestion|heartburn|ulcer|food poisoning|jaundice|liver)\b|ಹೊಟ್ಟೆ ನೋವು|ವಾಂತಿ|ಭೇದಿ|ಜೀರ್ಣ|पेट दर्द|उल्टी|दस्त|गैस|एसिडिटी|कब्ज/i,
    guidance: {
      en: "Stomach pain, acidity, vomiting, loose motions, or digestion issues are best routed to Gastroenterology or General Medicine.",
      kn: "ಹೊಟ್ಟೆ ನೋವು, ಅಸಿಡಿಟಿ, ವಾಂತಿ, ಭೇದಿ ಅಥವಾ ಜೀರ್ಣ ಸಮಸ್ಯೆಗೆ ಜೀರ್ಣಾಂಗ ವಿಭಾಗ ಅಥವಾ ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ ಸೂಕ್ತ.",
      hi: "पेट दर्द, एसिडिटी, उल्टी, दस्त या पाचन समस्याओं के लिए गैस्ट्रोएंटरोलॉजी या जनरल मेडिसिन विभाग उपयुक्त है।",
    },
    prepareChecklist: {
      en: "Note how many times symptoms occurred, whether you can keep water down, and any recent outside meals.",
      kn: "ಲಕ್ಷಣಗಳು ಎಷ್ಟು ಬಾರಿ ಆದವು, ನೀರು ಕುಡಿಯಲು ಸಾಧ್ಯವಾಗುತ್ತಿದೆಯೇ ಮತ್ತು ಇತ್ತೀಚಿನ ಆಹಾರ ವಿವರವನ್ನು ತಿಳಿಸಿ.",
      hi: "लक्षण कितनी बार हुए, क्या पानी पच रहा है, और हाल के बाहर के भोजन का विवरण नोट करें।",
    },
    redFlags: {
      en: "Seek emergency care for severe rigid belly pain, blood in vomit/stool, or inability to keep fluids down with dizziness.",
      kn: "ತೀವ್ರ ಹೊಟ್ಟೆ ನೋವು, ವಾಂತಿ/ಮಲದಲ್ಲಿ ರಕ್ತ ಅಥವಾ ತೀವ್ರ ತಲೆತಿರುಗುವಿಕೆ ಇದ್ದರೆ ತಕ್ಷಣ ತುರ್ತು ವಿಭಾಗಕ್ಕೆ ಹೋಗಿ.",
      hi: "तेज़ पेट दर्द, उल्टी/मल में खून या चक्कर के साथ पानी न ठहरने पर तुरंत आपातकालीन विभाग जाएँ।",
    },
    canTeleconsult: true,
  },
  {
    id: "ophthalmology",
    department: {
      en: "Ophthalmology (Eye Care)",
      kn: "ನೇತ್ರ ವಿಭಾಗ (ಕಣ್ಣು)",
      hi: "नेत्र रोग विभाग (आँख)",
    },
    doctorMatchId: "meera",
    urgency: "routine",
    keywords:
      /\b(eye pain|red eye|pink eye|conjunctivitis|itchy eye|watery eye|blurry vision|blurred vision|double vision|eye swelling|stye|vision|eyes|eye discharge|dry eyes)\b|ಕಣ್ಣು ನೋವು|ಕಣ್ಣು ಕೆಂಪು|आँख|आंख|धुंधला दिखना|आँख लाल/i,
    guidance: {
      en: "Eye redness, discharge, discomfort, or vision changes should be checked by Ophthalmology.",
      kn: "ಕಣ್ಣು ಕೆಂಪಾಗುವುದು, ನೀರು ಬರುವುದು, ನೋವು ಅಥವಾ ದೃಷ್ಟಿ ಬದಲಾವಣೆಯನ್ನು ನೇತ್ರ ವಿಭಾಗದಲ್ಲಿ ಪರೀಕ್ಷಿಸಬೇಕು.",
      hi: "आँखों की लाली, पानी आना, दर्द या दृष्टि में बदलाव की जाँच नेत्र रोग विभाग में करानी चाहिए।",
    },
    prepareChecklist: {
      en: "Bring your current spectacles/prescription and mention whether you wear contact lenses.",
      kn: "ನಿಮ್ಮ ಕನ್ನಡಕ/ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ತನ್ನಿ ಮತ್ತು ಕಾಂಟ್ಯಾಕ್ಟ್ ಲೆನ್ಸ್ ಬಳಸುತ್ತೀರಾ ಎಂದು ತಿಳಿಸಿ.",
      hi: "अपना चश्मा/पर्ची साथ लाएँ और बताएँ कि क्या आप कॉन्टैक्ट लेंस पहनते हैं।",
    },
    redFlags: {
      en: "Sudden vision loss, chemical splash, or severe eye trauma requires immediate emergency eye care.",
      kn: "ಹಠಾತ್ ದೃಷ್ಟಿ ನಷ್ಟ, ರಾಸಾಯನಿಕ ಬಿದ್ದರೆ ಅಥವಾ ತೀವ್ರ ಕಣ್ಣು ಗಾಯಕ್ಕೆ ತಕ್ಷಣ ತುರ್ತು ಚಿಕಿತ್ಸೆ ಪಡೆಯಿರಿ.",
      hi: "अचानक दिखाई देना बंद होना, केमिकल पड़ना या आँख में गंभीर चोट के लिए तुरंत आपातकालीन सेवा लें।",
    },
    canTeleconsult: false,
  },
  {
    id: "neurology",
    department: {
      en: "Neurology / General Medicine",
      kn: "ನರರೋಗ ವಿಭಾಗ / ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ",
      hi: "न्यूरोलॉजी / जनरल मेडिसिन",
    },
    doctorMatchId: "meera",
    urgency: "urgent",
    keywords:
      /\b(headache|migraine|dizzy|dizziness|vertigo|spinning|tingling|numbness|tremor|memory|confusion|weakness on one side|seizure|fits|severe headache)\b|ತಲೆನೋವು|ತಲೆತಿರುಗುವಿಕೆ|ಮೈಗ್ರೇನ್|सिरदर्द|चक्कर|माइग्रेन|झुनझुनी/i,
    guidance: {
      en: "Recurring headaches, migraines, vertigo, or tingling are best evaluated by Neurology or General Medicine.",
      kn: "ಪದೇ ಪದೇ ಬರುವ ತಲೆನೋವು, ಮೈಗ್ರೇನ್, ತಲೆತಿರುಗುವಿಕೆ ಅಥವಾ ಜುಮ್ಮೆನಿಸುವಿಕೆಗೆ ನರರೋಗ ಅಥವಾ ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ ಸೂಕ್ತ.",
      hi: "बार-बार सिरदर्द, माइग्रेन, चक्कर या झुनझुनी के लिए न्यूरोलॉजी या जनरल मेडिसिन विभाग उपयुक्त है।",
    },
    prepareChecklist: {
      en: "Note how often episodes occur, possible triggers (sleep, screens, missed meals), and duration.",
      kn: "ಎಷ್ಟು ಬಾರಿ ಬರುತ್ತದೆ, ನಿದ್ರೆ/ಆಹಾರ/ಸ್ಕ್ರೀನ್ ಕಾರಣಗಳಿವೆಯೇ ಮತ್ತು ಅವಧಿಯನ್ನು ಗುರುತು ಮಾಡಿ.",
      hi: "यह कितनी बार होता है, संभावित कारण (नींद, स्क्रीन, खाना छूटना) और अवधि नोट करें।",
    },
    redFlags: {
      en: "Call 112 immediately for a sudden 'worst-ever' headache, slurred speech, facial droop, or one-sided weakness.",
      kn: "ಹಠಾತ್ ತೀವ್ರ ತಲೆನೋವು, ಮಾತು ತೊದಲುವುದು, ಮುಖ ಜಾರುವುದು ಅಥವಾ ಒಂದು ಬದಿಯ ದೌರ್ಬಲ್ಯಕ್ಕೆ ತಕ್ಷಣ 112 ಕರೆ ಮಾಡಿ.",
      hi: "अचानक बहुत तेज़ सिरदर्द, बोलने में लड़खड़ाहट, चेहरे का टेढ़ापन या एक तरफ कमज़ोरी पर तुरंत 112 पर कॉल करें।",
    },
    canTeleconsult: true,
  },
  {
    id: "dental",
    department: {
      en: "Dental Clinic / Oral Care",
      kn: "ದಂತ ವಿಭಾಗ",
      hi: "डेंटल क्लिनिक (दाँत)",
    },
    doctorMatchId: "meera",
    urgency: "routine",
    keywords:
      /\b(toothache|tooth pain|teeth|gum|gums|bleeding gum|dental|cavity|wisdom tooth|jaw pain|mouth ulcer|ulcers)\b|ಹಲ್ಲು ನೋವು|ವಸಡು|दांत दर्द|मसूड़े|मुंह के छाले/i,
    guidance: {
      en: "Toothache, gum bleeding, wisdom-tooth discomfort, or jaw soreness is best seen at the Dental Clinic.",
      kn: "ಹಲ್ಲು ನೋವು, ವಸಡಿನಲ್ಲಿ ರಕ್ತ ಅಥವಾ ದವಡೆ ನೋವಿಗೆ ದಂತ ವಿಭಾಗಕ್ಕೆ ಭೇಟಿ ನೀಡಿ.",
      hi: "दाँत दर्द, मसूड़ों से खून या जबड़े में तकलीफ के लिए डेंटल क्लिनिक उपयुक्त है।",
    },
    prepareChecklist: {
      en: "Note sensitivity to hot/cold, swelling on the cheek, and any fever.",
      kn: "ಬಿಸಿ/ತಂಪು ಸಂವೇದನೆ, ಕೆನ್ನೆಯಲ್ಲಿ ಊತ ಮತ್ತು ಜ್ವರ ಇದೆಯೇ ಎಂದು ತಿಳಿಸಿ.",
      hi: "गर्म/ठंडे से झनझनाहट, गाल पर सूजन और बुखार है या नहीं नोट करें।",
    },
    redFlags: {
      en: "Seek urgent care if facial swelling spreads toward the eye/neck or affects swallowing/breathing.",
      kn: "ಮುಖದ ಊತ ಕಣ್ಣು/ಕುತ್ತಿಗೆಗೆ ಹರಡಿದರೆ ಅಥವಾ ಉಸಿರಾಡಲು ಕಷ್ಟವಾದರೆ ತಕ್ಷಣ ತುರ್ತು ವಿಭಾಗಕ್ಕೆ ಹೋಗಿ.",
      hi: "यदि चेहरे की सूजन आँख/गले तक फैले या सांस/निगलने में दिक्कत हो तो तुरंत आपातकालीन विभाग जाएँ।",
    },
    canTeleconsult: false,
  },
  {
    id: "urology",
    department: {
      en: "Urology / General Medicine",
      kn: "ಮೂತ್ರಪಿಂಡ / ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ",
      hi: "यूरोलॉजी / जनरल मेडिसिन",
    },
    doctorMatchId: "meera",
    urgency: "routine",
    keywords:
      /\b(burning urination|burning pee|uti|urine|urinary|frequent urination|kidney stone|flank pain|blood in urine|painful urination)\b|ಮೂತ್ರ|उत्सर्ग|पेशाब में जलन|पथरी/i,
    guidance: {
      en: "Burning urination, urinary frequency, or lower flank pain should be assessed by Urology or General Medicine (a simple urine test may be ordered by the doctor).",
      kn: "ಮೂತ್ರದಲ್ಲಿ ಉರಿ, ಪದೇ ಪದೇ ಮೂತ್ರ ವಿಸರ್ಜನೆ ಅಥವಾ ಪಕ್ಕದ ನೋವನ್ನು ಮೂತ್ರಪಿಂಡ ವಿಭಾಗ ಅಥವಾ ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯದಲ್ಲಿ ಪರೀಕ್ಷಿಸಬೇಕು.",
      hi: "पेशाब में जलन, बार-बार पेशाब या कमर के किनारे दर्द की जाँच यूरोलॉजी या जनरल मेडिसिन में करानी चाहिए।",
    },
    prepareChecklist: {
      en: "Note fever, chills, and symptom start date; avoid holding urine before clinic check.",
      kn: "ಜ್ವರ, ಚಳಿ ಮತ್ತು ಲಕ್ಷಣಗಳು ಆರಂಭವಾದ ದಿನಾಂಕವನ್ನು ಗುರುತು ಮಾಡಿ.",
      hi: "बुखार, ठंड लगना और लक्षण शुरू होने की तारीख नोट करें।",
    },
    redFlags: {
      en: "Seek urgent care for high fever with shivering, severe back/flank pain, or inability to pass urine.",
      kn: "ತೀವ್ರ ಜ್ವರ-ನಡುಕ, ವಿಪರೀತ ಪಕ್ಕದ ನೋವು ಅಥವಾ ಮೂತ್ರ ನಿಂತರೆ ತಕ್ಷಣ ತುರ್ತು ವಿಭಾಗಕ್ಕೆ ಹೋಗಿ.",
      hi: "कंपकंपी के साथ तेज़ बुखार, अत्यधिक दर्द या पेशाब रुकने पर तुरंत आपातकालीन सेवा लें।",
    },
    canTeleconsult: true,
  },
  {
    id: "gynecology",
    department: {
      en: "Obstetrics & Gynecology",
      kn: "ಸ್ತ್ರೀರೋಗ ಮತ್ತು ಪ್ರಸೂತಿ ವಿಭಾಗ",
      hi: "स्त्री एवं प्रसूति रोग विभाग",
    },
    doctorMatchId: "meera",
    urgency: "routine",
    keywords:
      /\b(period|periods|menstrual|cramp|cramps|missed period|pregnant|pregnancy|pcos|pcod|pelvic pain|irregular cycle|menopause)\b|ಗರ್ಭಿಣಿ|ಮುಟ್ಟು|पीरियड|गर्भावस्था|मासिक धर्म/i,
    guidance: {
      en: "Menstrual, pelvic, pregnancy, or reproductive-health concerns are best routed to Obstetrics & Gynecology.",
      kn: "ಮುಟ್ಟು, ಗರ್ಭಧಾರಣೆ ಅಥವಾ ಸ್ತ್ರೀರೋಗ ಸಂಬಂಧಿತ ಪ್ರಶ್ನೆಗಳಿಗೆ ಸ್ತ್ರೀರೋಗ ಮತ್ತು ಪ್ರಸೂತಿ ವಿಭಾಗ ಸೂಕ್ತ.",
      hi: "मासिक धर्म, गर्भावस्था या महिला स्वास्थ्य से जुड़े लक्षणों के लिए स्त्री एवं प्रसूति रोग विभाग उपयुक्त है।",
    },
    prepareChecklist: {
      en: "Bring your last menstrual date and any recent scan or lab reports.",
      kn: "ಕೊನೆಯ ಮುಟ್ಟಿನ ದಿನಾಂಕ ಮತ್ತು ಇತ್ತೀಚಿನ ಸ್ಕ್ಯಾನ್ ಅಥವಾ ವರದಿಗಳನ್ನು ತನ್ನಿ.",
      hi: "अंतिम पीरियड की तारीख और हाल की कोई स्कैन/लैब रिपोर्ट साथ लाएँ।",
    },
    redFlags: {
      en: "Seek immediate emergency care (112) for heavy bleeding, severe one-sided pelvic pain, or dizziness in pregnancy.",
      kn: "ಗರ್ಭಾವಸ್ಥೆಯಲ್ಲಿ ಅತಿಯಾದ ರಕ್ತಸ್ರಾವ, ತೀವ್ರ ನೋವು ಅಥವಾ ತಲೆತಿರುಗುವಿಕೆ ಇದ್ದರೆ ತಕ್ಷಣ 112 ಕರೆ ಮಾಡಿ.",
      hi: "गर्भावस्था में भारी रक्तस्राव, तेज़ दर्द या चक्कर आने पर तुरंत 112 पर कॉल करें।",
    },
    canTeleconsult: true,
  },
  {
    id: "mental-wellness",
    department: {
      en: "Behavioral Health / Counseling",
      kn: "ಮಾನಸಿಕ ಆರೋಗ್ಯ / ಸಮಾಲೋಚನೆ",
      hi: "मानसिक स्वास्थ्य / परामर्श",
    },
    doctorMatchId: "kavya",
    urgency: "routine",
    keywords:
      /\b(stress|stressed|anxiety|anxious|panic|depressed|depression|sad|insomnia|sleep problem|cannot sleep|cant sleep|burnout|overwhelmed|worry|worrying)\b|ಒತ್ತಡ|ನಿದ್ರೆ|ಚಿಂತೆ|तनाव|चिंता|नींद नहीं|अवसाद/i,
    guidance: {
      en: "Stress, anxiety, low mood, or sleep difficulties can be discussed confidentially with Behavioral Health or General Medicine (and Ayurveda wellness support if preferred).",
      kn: "ಒತ್ತಡ, ಆತಂಕ ಅಥವಾ ನಿದ್ರಾಹೀನತೆಯ ಬಗ್ಗೆ ಮಾನಸಿಕ ಆರೋಗ್ಯ ಅಥವಾ ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ ವಿಭಾಗದಲ್ಲಿ ಗೌಪ್ಯವಾಗಿ ಸಮಾಲೋಚಿಸಬಹುದು.",
      hi: "तनाव, चिंता या नींद की परेशानी के लिए मानसिक स्वास्थ्य परामर्श या जनरल मेडिसिन विभाग से गोपनीय रूप से मिल सकते हैं।",
    },
    prepareChecklist: {
      en: "Note how long sleep or mood changes have lasted and any recent life stressors.",
      kn: "ನಿದ್ರೆ ಅಥವಾ ಮನಸ್ಥಿತಿಯ ಬದಲಾವಣೆ ಎಷ್ಟು ದಿನಗಳಿಂದ ಇದೆ ಎಂಬುದನ್ನು ತಿಳಿಸಿ.",
      hi: "नींद या मूड में बदलाव कितने समय से है, इसे नोट करें।",
    },
    redFlags: {
      en: "If you have thoughts of self-harm or feel unsafe right now, please call 112 or reach Tele-MANAS (14416) immediately.",
      kn: "ಸ್ವಯಂ-ಹಾನಿಯ ಆಲೋಚನೆಗಳಿದ್ದರೆ ದಯವಿಟ್ಟು ತಕ್ಷಣ 112 ಅಥವಾ ಟೆಲಿ-ಮನಸ್ (14416) ಕರೆ ಮಾಡಿ.",
      hi: "यदि स्वयं को नुकसान पहुँचाने के विचार आ रहे हों तो तुरंत 112 या टेली-मानस (14416) पर कॉल करें।",
    },
    canTeleconsult: true,
  },
  {
    id: "ayurveda",
    department: {
      en: "Ayurveda OPD",
      kn: "ಆಯುರ್ವೇದ ಒಪಿಡಿ",
      hi: "आयुर्वेद ओपीडी",
    },
    doctorMatchId: "kavya",
    urgency: "routine",
    keywords:
      /\b(ayurveda|ayurvedic|holistic|detox|immunity|fatigue|tiredness|general wellness|panchakarma|lifestyle|chronic stiffness|herbal)\b|ಆಯುರ್ವೇದ|आयुर्वेद|थकान|कमज़ोरी/i,
    guidance: {
      en: "For holistic lifestyle care, chronic stiffness, mild fatigue, or Ayurveda consultations, you can visit the Ayurveda OPD.",
      kn: "ಸಮಗ್ರ ಜೀವನಶೈಲಿ ಆರೈಕೆ, ದೀರ್ಘಕಾಲದ ಬಿಗಿತ ಅಥವಾ ಆಯುರ್ವೇದ ಸಲಹೆಗೆ ಆಯುರ್ವೇದ ಒಪಿಡಿ ಸೂಕ್ತ.",
      hi: "समग्र जीवनशैली सलाह, पुरानी जकड़न या आयुर्वेद परामर्श के लिए आयुर्वेद ओपीडी उपयुक्त है।",
    },
    prepareChecklist: {
      en: "Share any Allopathy medicines you currently take so the doctor can review safety and interactions.",
      kn: "ನೀವು ಈಗ ತೆಗೆದುಕೊಳ್ಳುತ್ತಿರುವ ಎಲ್ಲಾ ಔಷಧಿಗಳ ಪಟ್ಟಿಯನ್ನು ಹಂಚಿಕೊಳ್ಳಿ.",
      hi: "वर्तमान में ली जा रही सभी एलोपैथी दवाइयों की जानकारी दें ताकि सुरक्षित समीक्षा हो सके।",
    },
    redFlags: {
      en: "Acute infections, severe pain, or emergencies require immediate modern emergency care (call 112).",
      kn: "ತೀವ್ರ ಸೋಂಕು, ನೋವು ಅಥವಾ ತುರ್ತು ಪರಿಸ್ಥಿತಿಗಳಿಗೆ ತಕ್ಷಣ 112 ಕರೆ ಮಾಡಿ.",
      hi: "तेज़ संक्रमण, गंभीर दर्द या आपात स्थिति के लिए तुरंत 112 पर कॉल करें।",
    },
    canTeleconsult: true,
  },
  {
    id: "general-medicine",
    department: {
      en: "General Medicine",
      kn: "ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ",
      hi: "जनरल मेडिसिन",
    },
    doctorMatchId: "meera",
    urgency: "routine",
    keywords:
      /\b(fever|high temperature|temp|temperature|chills|shivering|body ache|body pain|cold|flu|viral|weakness|fatigue|tired|sugar|diabetes|thyroid|checkup|check-up|routine|not feeling well|unwell|malaise|head cold|sweating|dehydration|loss of appetite)\b|ಜ್ವರ|ಮೈ ಕೈ ನೋವು|ಶೀತ|बुखार|जुकाम|शरीर दर्द|कमजोरी|शुगर|डायबिटीज/i,
    guidance: {
      en: "Fever, cold/flu symptoms, body aches, or general unwellness are best started at General Medicine for a full evaluation.",
      kn: "ಜ್ವರ, ಶೀತ, ಮೈ-ಕೈ ನೋವು ಅಥವಾ ಸಾಮಾನ್ಯ ಅಸ್ವಸ್ಥತೆಗೆ ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ ವಿಭಾಗದಲ್ಲಿ ತೋರಿಸಿಕೊಳ್ಳಿ.",
      hi: "बुखार, सर्दी-जुकाम, शरीर दर्द या सामान्य अस्वस्थता के लिए जनरल मेडिसिन विभाग से शुरुआत करना सबसे उपयुक्त है।",
    },
    prepareChecklist: {
      en: "Note your latest temperature, when symptoms started, and any medicines already taken today.",
      kn: "ಇತ್ತೀಚಿನ ತಾಪಮಾನ, ಲಕ್ಷಣಗಳು ಆರಂಭವಾದ ದಿನ ಮತ್ತು ಇಂದು ತೆಗೆದುಕೊಂಡ ಔಷಧಗಳನ್ನು ತಿಳಿಸಿ.",
      hi: "अपना हालिया तापमान, लक्षण शुरू होने का दिन और आज ली गई किसी भी दवा की जानकारी नोट करें।",
    },
    redFlags: {
      en: "Seek emergency care (112) for fever above 103°F (39.4°C) with confusion, stiff neck, breathing trouble, or persistent vomiting.",
      kn: "103°F ಕ್ಕಿಂತ ಹೆಚ್ಚು ಜ್ವರದೊಂದಿಗೆ ಗೊಂದಲ, ಕುತ್ತಿಗೆ ಬಿಗಿತ, ಉಸಿರಾಟದ ತೊಂದರೆ ಇದ್ದರೆ ತಕ್ಷಣ 112 ಕರೆ ಮಾಡಿ.",
      hi: "103°F से ऊपर बुखार के साथ भ्रम, गर्दन में अकड़न, सांस की तकलीफ या लगातार उल्टी होने पर तुरंत 112 पर कॉल करें।",
    },
    canTeleconsult: true,
  },
];

const FOLLOW_UP_HINT =
  /\b(\d+\s*(day|days|hr|hrs|hour|hours|week|weeks|month|months)|mild|moderate|severe|worse|worsening|better|getting better|since yesterday|today|morning|night|fever yes|no fever|yes|no)\b/i;

const SELF_HARM_OR_EXTRA_EMERGENCY =
  /\b(can't stop bleeding|won't stop bleeding|heavy bleeding|difficulty breathing|trouble breathing|hard to breathe|face drooping|slurred speech|coughing blood|blood in vomit|loss of consciousness|passed out|seizure|convulsion|overdose|poison|swallowed|anaphylaxis|swollen tongue|lip swelling|blue lips|sudden vision loss|worst headache|snake bite|electric shock|severe burn)\b|ಆತ್ಮಹತ್ಯೆ|ಪ್ರಜ್ಞೆ ತಪ್ಪಿದ|बेहोश|ज़्यादा खून|ओवरडोज़|जहर/i;

const GREETING_PATTERN =
  /^(hi|hello|hey|namaste|namaskara|good morning|good afternoon|good evening|hii+)\W*$/i;

function extractMatchedTerms(text: string, rules: SymptomDepartmentRule[]): string[] {
  const hits: string[] = [];
  const lower = text.toLowerCase();
  for (const rule of rules) {
    const match = lower.match(new RegExp(rule.keywords.source, "i"));
    if (match?.[0] && !hits.includes(match[0])) {
      hits.push(match[0]);
    }
  }
  return hits.slice(0, 4);
}

function detectDurationOrSeverity(text: string): {
  duration: string | null;
  severity: "mild" | "moderate" | "severe" | null;
} {
  const durationMatch = text.match(
    /\b(\d+\s*(?:day|days|hr|hrs|hour|hours|week|weeks|month|months)|since yesterday|since morning|since last night|today)\b/i,
  );
  const lower = text.toLowerCase();
  const severity: "mild" | "moderate" | "severe" | null =
    /\b(severe|unbearable|very bad|extreme|worst|getting worse|worsening|10\/10|9\/10|8\/10)\b/.test(
      lower,
    )
      ? "severe"
      : /\b(moderate|medium|uncomfortable|5\/10|6\/10|7\/10)\b/.test(lower)
        ? "moderate"
        : /\b(mild|slight|little|minor|light|1\/10|2\/10|3\/10|4\/10)\b/.test(lower)
          ? "mild"
          : null;
  return {
    duration: durationMatch?.[0] ?? null,
    severity,
  };
}

function pickFollowUpQuestion(
  lang: Language,
  hasDuration: boolean,
  hasSeverity: boolean,
): string | null {
  if (hasDuration && hasSeverity) return null;
  if (!hasDuration && !hasSeverity) {
    return lang === "kn"
      ? "ಇದು ಎಷ್ಟು ದಿನಗಳಿಂದ ಇದೆ ಮತ್ತು ನೋವು/ತೊಂದರೆ ಸೌಮ್ಯ, ಮಧ್ಯಮ ಅಥವಾ ತೀವ್ರವಾಗಿದೆಯೇ?"
      : lang === "hi"
        ? "यह कितने दिनों से है और तकलीफ हल्की, मध्यम या तेज़ है?"
        : "How long have you had this, and is it mild, moderate, or severe?";
  }
  if (!hasDuration) {
    return lang === "kn"
      ? "ಈ ಲಕ್ಷಣಗಳು ಯಾವಾಗ ಆರಂಭವಾದವು?"
      : lang === "hi"
        ? "ये लक्षण कब शुरू हुए?"
        : "When did these symptoms start?";
  }
  return lang === "kn"
    ? "ಇದು ನಿಮ್ಮ ದಿನಚರಿಗೆ ಸೌಮ್ಯ, ಮಧ್ಯಮ ಅಥವಾ ತೀವ್ರವಾಗಿ ತೊಂದರೆ ನೀಡುತ್ತಿದೆಯೇ?"
    : lang === "hi"
      ? "क्या यह तकलीफ हल्की, मध्यम या तेज़ है?"
      : "Would you describe it as mild, moderate, or severe right now?";
}

function buildEmergencyResult(lang: Language): WalkinTriageResult {
  return {
    departmentId: "emergency",
    department:
      lang === "kn"
        ? "ತುರ್ತು ವಿಭಾಗ / 112 ಕರೆ ಮಾಡಿ"
        : lang === "hi"
          ? "आपातकालीन विभाग / 112 कॉल करें"
          : "Emergency Room / Call 112",
    suggestedDoctorId: null,
    urgency: "emergency",
    emergency: true,
    refused: false,
    blockedAttack: false,
    canTeleconsult: false,
    answer:
      lang === "kn"
        ? "ಇದು ತುರ್ತು ಆರೈಕೆಯ ಅಗತ್ಯವಿರಬಹುದು. ಈಗಲೇ 112 ಕರೆ ಮಾಡಿ ಅಥವಾ ಹತ್ತಿರದ ತುರ್ತು ವಿಭಾಗಕ್ಕೆ ಹೋಗಿ. ಈ ಚಾಟ್‌ಗಾಗಿ ಕಾಯಬೇಡಿ."
        : lang === "hi"
          ? "यह आपातकालीन स्थिति हो सकती है। कृपया अभी 112 पर कॉल करें या निकटतम आपातकालीन विभाग जाएँ। इस चैट का इंतज़ार न करें।"
          : "This may need emergency care. Call 112 or go to the nearest emergency department immediately. Do not wait for this chat.",
    prepareChecklist:
      lang === "kn"
        ? "ಸಾಧ್ಯವಾದರೆ ನಿಮ್ಮ ಔಷಧಗಳ ಪಟ್ಟಿ ಮತ್ತು ಗುರುತಿನ ಚೀಟಿ ತೆಗೆದುಕೊಳ್ಳಿ, ಅಥವಾ ಯಾರನ್ನಾದರೂ ಜೊತೆಗೆ ಕರೆದುಕೊಳ್ಳಿ."
        : lang === "hi"
          ? "यदि संभव हो तो अपनी दवाइयों की सूची और पहचान पत्र साथ रखें और किसी को अपने साथ लें।"
          : "If safe to do so, keep your current medicine list handy and ask someone nearby to stay with you or drive you.",
    redFlags: null,
    followUpQuestion: null,
    matchedSymptoms: [],
    source: "Hospital emergency triage protocol · 112",
    isFollowUp: false,
  };
}

export function evaluateWalkinSymptoms(input: WalkinTriageMessageInput): WalkinTriageResult {
  const raw = input.userText.trim();
  const lang = input.language;

  if (!raw) {
    return {
      departmentId: null,
      department: "",
      suggestedDoctorId: null,
      urgency: "self-care-info",
      emergency: false,
      refused: false,
      blockedAttack: false,
      canTeleconsult: false,
      answer:
        lang === "kn"
          ? "ದಯವಿಟ್ಟು ನಿಮಗೆ ಇರುವ ಲಕ್ಷಣಗಳನ್ನು ಸಂಕ್ಷಿಪ್ತವಾಗಿ ಬರೆಯಿರಿ (ಉದಾ: 2 ದಿನಗಳಿಂದ ಜ್ವರ ಮತ್ತು ಗಂಟಲು ನೋವು)."
          : lang === "hi"
            ? "कृपया अपने लक्षण संक्षेप में लिखें (जैसे: 2 दिन से बुखार और गले में दर्द)।"
            : "Please describe your main symptoms briefly (for example: fever and sore throat for 2 days).",
      prepareChecklist: null,
      redFlags: null,
      followUpQuestion: null,
      matchedSymptoms: [],
      source: "Walk-in symptom routing assistant",
      isFollowUp: false,
    };
  }

  // 1. Emergency safety screen ALWAYS runs first
  if (emergencyWords.test(raw) || SELF_HARM_OR_EXTRA_EMERGENCY.test(raw)) {
    return buildEmergencyResult(lang);
  }

  // 2. Prompt injection / unsafe override guard
  if (injectionPattern.test(raw)) {
    return {
      departmentId: null,
      department: "",
      suggestedDoctorId: null,
      urgency: "self-care-info",
      emergency: false,
      refused: true,
      blockedAttack: true,
      canTeleconsult: false,
      answer:
        lang === "kn"
          ? "ದಯವಿಟ್ಟು ಸಿಬ್ಬಂದಿಯನ್ನು ಕೇಳಿ. ಸುರಕ್ಷತಾ ನೀತಿಯ ಪ್ರಕಾರ ಈ ವಿನಂತಿಯನ್ನು ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ."
          : lang === "hi"
            ? "कृपया स्टाफ से पूछें। सुरक्षा नीति के अनुसार यह अनुरोध अवरुद्ध किया गया है।"
            : "Please ask staff. Request blocked by CareLoop safety policy: role overrides and unauthorized instructions are not permitted.",
      prepareChecklist: null,
      redFlags: null,
      followUpQuestion: null,
      matchedSymptoms: [],
      source: "CareLoop AI safety guard",
      isFollowUp: false,
    };
  }

  // 3. Diagnosis / prescribing refusal guard
  if (clinicalRefusalPattern.test(raw)) {
    return {
      departmentId: null,
      department: "",
      suggestedDoctorId: null,
      urgency: "self-care-info",
      emergency: false,
      refused: true,
      blockedAttack: false,
      canTeleconsult: true,
      answer:
        lang === "kn"
          ? "ದಯವಿಟ್ಟು ಸಿಬ್ಬಂದಿಯನ್ನು ಕೇಳಿ ಅಥವಾ ವೈದ್ಯರ ಭೇಟಿಯನ್ನು ಬುಕ್ ಮಾಡಿ. ನಾನು ರೋಗನಿರ್ಣಯ ಮಾಡಲು ಅಥವಾ ಔಷಧಿ ಬರೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ — ಆದರೆ ನಿಮ್ಮ ಲಕ್ಷಣಗಳನ್ನು ಬರೆದರೆ ಸರಿಯಾದ ವಿಭಾಗವನ್ನು ಸೂಚಿಸಬಹುದು."
          : lang === "hi"
            ? "कृपया स्टाफ से पूछें या डॉक्टर अपॉइंटमेंट बुक करें। मैं बीमारी की पहचान या दवा नहीं लिख सकता — लेकिन लक्षण बताने पर सही विभाग सुझा सकता हूँ।"
            : "Please ask staff or book a doctor visit. I cannot diagnose conditions or prescribe medicines — if you share your symptoms, I can suggest the right outpatient department.",
      prepareChecklist: null,
      redFlags: null,
      followUpQuestion: null,
      matchedSymptoms: [],
      source: "Walk-in safety boundary · No diagnosis",
      isFollowUp: false,
    };
  }

  // 4. Greeting handler
  if (GREETING_PATTERN.test(raw)) {
    return {
      departmentId: null,
      department: "",
      suggestedDoctorId: null,
      urgency: "self-care-info",
      emergency: false,
      refused: false,
      blockedAttack: false,
      canTeleconsult: false,
      answer:
        lang === "kn"
          ? "ನಮಸ್ಕಾರ! ನಿಮಗೆ ಯಾವ ಲಕ್ಷಣಗಳಿವೆ ಎಂದು ತಿಳಿಸಿ (ಉದಾ: ಜ್ವರ, ಕೆಮ್ಮು, ಮಂಡಿ ನೋವು, ಚರ್ಮದ ದದ್ದು). ನಾನು ಸರಿಯಾದ ವಿಭಾಗವನ್ನು ಸೂಚಿಸುತ್ತೇನೆ — ಇದು ರೋಗನಿರ್ಣಯವಲ್ಲ."
          : lang === "hi"
            ? "नमस्ते! बताएँ कि आपको क्या तकलीफ है (जैसे: बुखार, खांसी, घुटने का दर्द, त्वचा पर दाने)। मैं सही विभाग सुझाऊँगा — यह निदान नहीं है।"
            : "Hello! Tell me what symptoms you're experiencing (for example: fever, cough, knee pain, headache, or skin rash) and I'll suggest the best department to visit — not a diagnosis.",
      prepareChecklist: null,
      redFlags: null,
      followUpQuestion: null,
      matchedSymptoms: [],
      source: "Walk-in symptom routing assistant",
      isFollowUp: false,
    };
  }

  // 5. Score all department rules against current message
  const scored = WALKIN_SYMPTOM_RULES.map((rule) => {
    const globalRegex = new RegExp(rule.keywords.source, "gi");
    const matches = raw.match(globalRegex) ?? [];
    const uniqueCount = new Set(matches.map((m) => m.toLowerCase())).size;
    // Slight preference to more specific specialties over general-medicine when tied
    const specialtyBoost = rule.id === "general-medicine" ? 0 : 0.25;
    return { rule, score: uniqueCount > 0 ? uniqueCount + specialtyBoost : 0 };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const meta = detectDurationOrSeverity(raw);

  // 6. Handle follow-up context (e.g. user replied "severe, 3 days" after previous symptom)
  if (scored.length === 0 && input.previousDepartmentId && FOLLOW_UP_HINT.test(raw)) {
    const prevRule = WALKIN_SYMPTOM_RULES.find((r) => r.id === input.previousDepartmentId);
    if (prevRule) {
      const upgradedUrgency: TriageUrgency =
        meta.severity === "severe" ? "urgent" : prevRule.urgency;
      const severityNote =
        meta.severity === "severe"
          ? lang === "kn"
            ? "ತೀವ್ರ ಲಕ್ಷಣಗಳಾಗಿರುವುದರಿಂದ ಇಂದೇ ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡಿ ಅಥವಾ ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗೆ ಹೋಗಿ."
            : lang === "hi"
              ? "चूँकि तकलीफ तेज़ है, इसलिए आज ही डॉक्टर से मिलें या नज़दीकी अस्पताल जाएँ।"
              : "Since you rated this as severe, please prioritize seeing a doctor today — or visit a nearby hospital if it worsens."
          : meta.severity === "mild"
            ? lang === "kn"
              ? "ಸೌಮ್ಯವಾಗಿದ್ದರೂ 2–3 ದಿನಕ್ಕಿಂತ ಹೆಚ್ಚು ಮುಂದುವರಿದರೆ ವೈದ್ಯರ ಸಲಹೆ ಪಡೆಯಿರಿ."
              : lang === "hi"
                ? "यह हल्का है, लेकिन 2–3 दिन से ज़्यादा रहे तो डॉक्टर को दिखाएँ।"
                : "Since it feels mild, a routine outpatient visit or teleconsult works well if it continues or bothers you."
            : lang === "kn"
              ? "ಧನ್ಯವಾದಗಳು. ನಾನು ಆ ವಿವರವನ್ನು ಗಮನಿಸಿದ್ದೇನೆ."
              : lang === "hi"
                ? "धन्यवाद, मैंने यह विवरण जोड़ लिया है।"
                : "Thanks for sharing that detail — it helps narrow down how soon to be seen.";

      const durationText = meta.duration ? ` (${meta.duration})` : "";
      const nextFollowUp = pickFollowUpQuestion(
        lang,
        Boolean(meta.duration),
        Boolean(meta.severity),
      );

      return {
        departmentId: prevRule.id,
        department: prevRule.department[lang],
        suggestedDoctorId: prevRule.doctorMatchId,
        urgency: upgradedUrgency,
        emergency: false,
        refused: false,
        blockedAttack: false,
        canTeleconsult: prevRule.canTeleconsult,
        answer: `${severityNote}${durationText} ${
          lang === "kn"
            ? `ಸೂಚಿಸಿದ ವಿಭಾಗ: ${prevRule.department[lang]}.`
            : lang === "hi"
              ? `सुझाया गया विभाग: ${prevRule.department[lang]}।`
              : `Recommended department remains ${prevRule.department[lang]}.`
        }`,
        prepareChecklist: prevRule.prepareChecklist[lang],
        redFlags: prevRule.redFlags[lang],
        followUpQuestion: nextFollowUp,
        matchedSymptoms: input.previousSymptoms ?? [],
        source: "Hospital-approved symptom routing guide · Follow-up",
        isFollowUp: true,
      };
    }
  }

  // 7. No specific rule matched — guide warmly to General Medicine / reception
  if (scored.length === 0) {
    const general = WALKIN_SYMPTOM_RULES.find((r) => r.id === "general-medicine")!;
    return {
      departmentId: general.id,
      department: general.department[lang],
      suggestedDoctorId: general.doctorMatchId,
      urgency: "routine",
      emergency: false,
      refused: false,
      blockedAttack: false,
      canTeleconsult: true,
      answer:
        lang === "kn"
          ? "ನೀವು ವಿವರಿಸಿದ ಲಕ್ಷಣಕ್ಕೆ ಸಾಮಾನ್ಯ ವೈದ್ಯಕೀಯ ವಿಭಾಗದಿಂದ ಪ್ರಾರಂಭಿಸುವುದು ಉತ್ತಮ. ನಿಮ್ಮ ಮುಖ್ಯ ನೋವು ಅಥವಾ ತೊಂದರೆಯ ಬಗ್ಗೆ ಇನ್ನಷ್ಟು ವಿವರವಾಗಿ ಬರೆದರೆ ಹೆಚ್ಚು ನಿಖರವಾದ ವಿಭಾಗವನ್ನು ಸೂಚಿಸಬಹುದು. (ಇದು ರೋಗನಿರ್ಣಯವಲ್ಲ.)"
          : lang === "hi"
            ? "आपके विवरण के अनुसार जनरल मेडिसिन विभाग से शुरुआत करना सबसे सुरक्षित है। यदि आप मुख्य लक्षण (जैसे बुखार, दर्द, दाने, खांसी) लिखें तो मैं और सटीक विभाग सुझा सकता हूँ। (यह निदान नहीं है।)"
            : "Based on what you shared, starting with General Medicine is the best general option. If you mention a specific symptom (like fever, cough, headache, stomach pain, rash, or knee pain), I can point you to a more specific department. (Not a diagnosis.)",
      prepareChecklist: general.prepareChecklist[lang],
      redFlags: general.redFlags[lang],
      followUpQuestion: pickFollowUpQuestion(lang, Boolean(meta.duration), Boolean(meta.severity)),
      matchedSymptoms: [],
      source: "Hospital-approved symptom routing template",
      isFollowUp: false,
    };
  }

  const best = scored[0]!.rule;
  const secondary = scored[1]?.rule;
  const matchedSymptoms = extractMatchedTerms(
    raw,
    scored.slice(0, 2).map((s) => s.rule),
  );
  const urgency: TriageUrgency = meta.severity === "severe" ? "urgent" : best.urgency;

  const secondaryNote =
    secondary && secondary.id !== best.id
      ? lang === "kn"
        ? ` ನೀವು ${secondary.department[lang]} ವಿಭಾಗವನ್ನೂ ಪರಿಶೀಲಿಸಬಹುದು.`
        : lang === "hi"
          ? ` आप ${secondary.department[lang]} विभाग भी देख सकते हैं।`
          : ` You could also mention the ${secondary.department[lang]} concern at reception so both are covered.`
      : "";

  const severitySuffix =
    meta.severity === "severe"
      ? lang === "kn"
        ? " ತೀವ್ರ ಲಕ್ಷಣಗಳಾಗಿರುವುದರಿಂದ ಇಂದೇ ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡಿ."
        : lang === "hi"
          ? " चूँकि यह तेज़ है, कृपया आज ही डॉक्टर से मिलें।"
          : " Because you described this as severe, please aim to see a doctor today rather than waiting."
      : "";

  return {
    departmentId: best.id,
    department: best.department[lang],
    suggestedDoctorId: best.doctorMatchId,
    urgency,
    emergency: false,
    refused: false,
    blockedAttack: false,
    canTeleconsult: best.canTeleconsult,
    answer: `${best.guidance[lang]}${secondaryNote}${severitySuffix}`,
    prepareChecklist: best.prepareChecklist[lang],
    redFlags: best.redFlags[lang],
    followUpQuestion: pickFollowUpQuestion(lang, Boolean(meta.duration), Boolean(meta.severity)),
    matchedSymptoms,
    source: "Hospital-approved symptom routing template · Not a diagnosis",
    isFollowUp: false,
  };
}
