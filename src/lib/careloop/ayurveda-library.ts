export type AyurvedaTopicCategory =
  | "Foundations"
  | "Doshas & Terminology"
  | "Formulations & Care"
  | "Lifestyle & Prevention"
  | "Safety & Evidence";

export interface AyurvedaLibraryArticle {
  id: string;
  category: AyurvedaTopicCategory;
  title: string;
  summary: string;
  keyPoints: string[];
  safetyNote: string;
  evidenceNote: string;
  sourceReference: string;
}

export const AYURVEDA_CATEGORIES: AyurvedaTopicCategory[] = [
  "Foundations",
  "Doshas & Terminology",
  "Formulations & Care",
  "Lifestyle & Prevention",
  "Safety & Evidence",
];

export const AYURVEDA_LIBRARY_ARTICLES: AyurvedaLibraryArticle[] = [
  {
    id: "ayu-intro",
    category: "Foundations",
    title: "Introduction to Ayurveda",
    summary:
      "Ayurveda is a traditional Indian system of health recognized under India's Ministry of Ayush, emphasizing individualized diet, daily routine, and constitutional balance alongside preventive care.",
    keyPoints: [
      "Derived from Sanskrit words 'Ayus' (life) and 'Veda' (knowledge).",
      "Classical texts include Charaka Samhita, Sushruta Samhita, and Ashtanga Hridaya.",
      "Focuses on preventive wellness (Swasthavritta) as well as traditional therapeutic practices.",
      "In CareLoop, Ayurvedic care is practiced solely by qualified, registered practitioners and never replaces emergency modern care.",
    ],
    safetyNote:
      "For emergencies (chest pain, breathing difficulty, stroke signs, severe bleeding, high fever with confusion), always refer immediately to 112 / modern emergency care.",
    evidenceNote:
      "Historical system with growing modern research; strength of clinical evidence varies widely by specific formulation and condition.",
    sourceReference: "Ministry of Ayush, Government of India — Ayurveda Overview",
  },
  {
    id: "ayu-principles",
    category: "Foundations",
    title: "Core Ayurvedic Principles (Panchamahabhuta, Agni & Ama)",
    summary:
      "Traditional Ayurvedic assessment evaluates constitutional nature (Prakriti), current imbalance (Vikriti), digestive capacity (Agni), and tissue nourishment (Dhatus).",
    keyPoints: [
      "Panchamahabhuta describes five elemental qualities: Akasha (space), Vayu (air), Tejas (fire), Apas (water), and Prithvi (earth).",
      "Agni refers to digestive and metabolic function assessed through appetite, bowel habits, and post-meal comfort.",
      "Prakriti represents baseline constitutional traits; Vikriti reflects current presentation.",
      "Care plans traditionally pair dietary adjustments (Pathya) with routine (Dinacharya).",
    ],
    safetyNote:
      "Traditional assessment terms should complement—not replace—modern diagnostic tests when ruling out serious disease.",
    evidenceNote:
      "Conceptual framework used within traditional Ayurvedic practice; not equivalent to biomedical pathology grading.",
    sourceReference:
      "National Ayush Morbidity and Standardized Terminologies Electronic (NAMASTE) Portal",
  },
  {
    id: "ayu-doshas",
    category: "Doshas & Terminology",
    title: "Vata, Pitta, and Kapha (Tridosha Framework)",
    summary:
      "The Tridosha model groups functional tendencies into Vata (movement), Pitta (transformation), and Kapha (structure and stability). Everyone has all three in differing proportions.",
    keyPoints: [
      "Vata: associated with movement, nervous activity, dryness, and variability; often reviewed in sleep or joint complaints.",
      "Pitta: associated with heat, digestion, and metabolism; often reviewed in acidity, skin sensitivity, or irritability.",
      "Kapha: associated with cohesion, lubrication, and steadiness; often reviewed in sluggishness or respiratory congestion.",
      "Seasonal shifts (Ritucharya), stress, and irregular meals are traditionally noted to disturb doshic balance.",
    ],
    safetyNote:
      "Never label a patient's symptoms solely by dosha without screening for red flags or underlying chronic disease.",
    evidenceNote:
      "Descriptive traditional classification; scientific validation studies of Prakriti phenotyping remain preliminary.",
    sourceReference: "NCCIH (NIH) — Ayurvedic Medicine: In Depth",
  },
  {
    id: "ayu-terminology",
    category: "Doshas & Terminology",
    title: "Common Ayurvedic Clinical Terminology",
    summary:
      "Standardized reference definitions for key Sanskrit terms used in consultation notes and prescriptions to promote clarity across care teams.",
    keyPoints: [
      "Churna: finely powdered herbal preparation.",
      "Kashaya / Kwatha: water-based herbal decoction.",
      "Vati / Gutika: tablet or pill preparation.",
      "Lehya / Avaleha: semi-solid herbal paste.",
      "Anupana: recommended vehicle taken with a formulation (e.g., warm water).",
      "Pathya / Apathya: advised vs. discouraged foods and habits.",
    ],
    safetyNote:
      "Write exact dosage, unit (grams, mL, tablets), frequency, duration, and Anupana clearly so patients avoid confusion.",
    evidenceNote:
      "Terminology standardized by India's Ministry of Ayush NAMASTE portal for interoperability.",
    sourceReference: "NAMASTE Standardized Terminology Reference",
  },
  {
    id: "ayu-formulations",
    category: "Formulations & Care",
    title: "Traditional Herbal Formulations (General Reference)",
    summary:
      "Overview of commonly referenced classical single-herb and polyherbal preparations. Selection, dosing, and duration require individualized review by a qualified Ayurvedic practitioner.",
    keyPoints: [
      "Triphala (three dried fruits): traditionally used for digestive regularity; review tolerability and hydration.",
      "Ashwagandha (Withania somnifera): traditionally classified as a Rasayana herb; review thyroid, liver, and pregnancy safety.",
      "Guduchi / Giloy (Tinospora cordifolia): monitor liver health and autoimmune conditions before use.",
      "Turmeric / Haridra (Curcuma longa): widely used culinary spice and traditional anti-inflammatory preparation; caution with anticoagulants.",
    ],
    safetyNote:
      "Only use quality-assured, GMP-certified preparations tested for heavy metals and contaminants. Never substitute for prescribed insulin, antihypertensives, or emergency drugs.",
    evidenceNote:
      "Preliminary human studies exist for selected single herbs, but evidence quality varies and large long-term trials are often limited.",
    sourceReference: "NIH NCCIH & Ministry of Ayush Pharmacopoeia Reference",
  },
  {
    id: "ayu-diet",
    category: "Lifestyle & Prevention",
    title: "Dietary Practices (Ahara & Pathya)",
    summary:
      "Ayurvedic nutrition favors freshly prepared, warm, balanced meals suited to digestive capacity, season, and existing medical conditions.",
    keyPoints: [
      "Maintain consistent meal times and avoid skipping prescribed meal-time modern medicines.",
      "Favor whole grains, seasonal vegetables, legumes, and adequate hydration.",
      "Minimize ultra-processed foods, excessive sugar, and very heavy late-night dinners.",
      "Coordinate dietary guidance with diabetes, kidney, or cardiac restrictions recommended by the treating physician.",
    ],
    safetyNote:
      "Medical nutrition therapy for conditions like Type 2 diabetes or chronic kidney disease must align with lab results (HbA1c, eGFR, potassium).",
    evidenceNote:
      "Whole-food, fiber-rich, regular-meal habits align broadly with modern preventive nutrition guidelines.",
    sourceReference: "WHO Healthy Diet Guidance & Ayush Preventive Guidelines",
  },
  {
    id: "ayu-lifestyle",
    category: "Lifestyle & Prevention",
    title: "Daily Routine & Lifestyle (Dinacharya)",
    summary:
      "Structured daily habits—consistent sleep, mindful breathing, gentle movement, and stress reduction—support sustainable wellbeing.",
    keyPoints: [
      "Keep consistent wake and sleep hours to support restorative rest.",
      "Include gentle physical activity (walking, stretching, yoga suited to joint ability).",
      "Practice calm breathing exercises (Pranayama) appropriate to respiratory and cardiac status.",
      "Limit stimulating screens in the hour before bedtime.",
    ],
    safetyNote:
      "Patients with hypertension, glaucoma, severe asthma, or heart disease should consult their physician before vigorous yoga or breath-retention practices.",
    evidenceNote:
      "Moderate movement, sleep hygiene, and stress reduction are consistently supported by modern observational and clinical studies.",
    sourceReference: "WHO Physical Activity & Healthy Sleep Guidance",
  },
  {
    id: "ayu-preventive",
    category: "Lifestyle & Prevention",
    title: "Preventive Wellness & Seasonal Care (Ritucharya)",
    summary:
      "Preventive wellness adapts hydration, clothing, meal lightness, and rest across seasons while keeping routine screenings up to date.",
    keyPoints: [
      "Adjust fluid intake and light foods during warm seasons to prevent dehydration.",
      "Maintain hand hygiene, vaccination schedules, and regular preventive checkups.",
      "Encourage patients to track sleep, energy, and mood changes before follow-up visits.",
      "Reinforce medication adherence across all prescribed care plans.",
    ],
    safetyNote:
      "Preventive wellness habits never replace standard immunizations, cancer screening, or chronic-disease lab monitoring.",
    evidenceNote:
      "Supported when integrated with evidence-based preventive medicine and public health screenings.",
    sourceReference: "MoHFW Preventive Healthcare Guidelines & Ayush Swasthavritta",
  },
  {
    id: "ayu-safety",
    category: "Safety & Evidence",
    title: "Safety Precautions & Red-Flag Screening",
    summary:
      "Patient safety requires verifying product purity, screening for hepatic/renal vulnerability, checking pregnancy/lactation status, and documenting every supplement in the shared chart.",
    keyPoints: [
      "Screen for liver disease, kidney impairment, pregnancy, breastfeeding, and pediatric dosing limits.",
      "Verify GMP certification and avoid unlabelled or unregulated herbal powders.",
      "Always ask patients about self-purchased supplements and traditional remedies.",
      "Document suspected adverse reactions promptly and report via national pharmacovigilance channels.",
    ],
    safetyNote:
      "Some traditional preparations (especially improperly processed Rasa-Shastra / metallic formulations) have documented risks of heavy-metal toxicity or liver injury. Avoid unverified sources.",
    evidenceNote:
      "Safety monitoring is emphasized by WHO Traditional Medicine Strategy and NIH NCCIH.",
    sourceReference: "WHO Traditional Medicine Strategy & NCCIH Safety Advisory",
  },
  {
    id: "ayu-evidence",
    category: "Safety & Evidence",
    title: "Evidence Base and Limitations",
    summary:
      "Transparent communication distinguishes well-supported lifestyle measures from preliminary herbal research and unverified claims.",
    keyPoints: [
      "State clearly when clinical evidence is limited, mixed, or based only on small trials or traditional use.",
      "Never claim Ayurvedic preparations cure cancer, reverse advanced diabetes, or replace insulin/antibiotics.",
      "Encourage informed shared decision-making with the patient's primary physician.",
      "Keep all original modern prescriptions intact in the medical history.",
    ],
    safetyNote:
      "Misrepresenting unverified remedies as equivalent to modern medicines creates serious patient harm.",
    evidenceNote:
      "Always cite peer-reviewed sources (such as PubMed/ICMR/WHO) and report study limitations honestly.",
    sourceReference: "NIH NCCIH & ICMR Evidence Standards",
  },
  {
    id: "ayu-interactions",
    category: "Safety & Evidence",
    title: "Potential Herb–Drug Interactions",
    summary:
      "Herbal formulations can alter blood glucose, blood pressure, clotting, or liver enzyme metabolism when taken alongside modern medicines.",
    keyPoints: [
      "Glucose-lowering drugs (e.g., Metformin, insulin) + Ashwagandha, Fenugreek, or Bitter Melon: monitor for additive blood sugar shifts.",
      "Anticoagulants/antiplatelets (e.g., Warfarin, Aspirin) + Turmeric, Ginger, or Guggulu: potential increased bleeding risk.",
      "Thyroid medication (Levothyroxine) + Ashwagandha: monitor TSH due to reported thyroid hormone effects.",
      "Immunosuppressants + Guduchi (Tinospora cordifolia): caution due to potential immune-modulating effects.",
      "Separate herbal dosing timing from critical modern drugs only under joint clinician supervision.",
    ],
    safetyNote:
      "Cross-system evidence is often incomplete. Whenever interaction data is uncertain, treat as 'Unknown' and advise joint doctor-pharmacist review.",
    evidenceNote:
      "Interaction flags drawn from published pharmacovigilance reports and NIH NCCIH / MedlinePlus notices.",
    sourceReference: "MedlinePlus Herbs & Supplements · NIH NCCIH Interaction Reference",
  },
];

export function filterAyurvedaLibrary(
  query: string,
  category: AyurvedaTopicCategory | "All",
): AyurvedaLibraryArticle[] {
  const q = query.trim().toLowerCase();
  return AYURVEDA_LIBRARY_ARTICLES.filter((article) => {
    const matchesCategory = category === "All" || article.category === category;
    if (!matchesCategory) return false;
    if (!q) return true;
    const haystack = [
      article.title,
      article.category,
      article.summary,
      article.safetyNote,
      article.evidenceNote,
      ...article.keyPoints,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}
