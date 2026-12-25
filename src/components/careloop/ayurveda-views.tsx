import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  BookOpen,
  ClipboardPlus,
  FileText,
  Leaf,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AYURVEDA_CATEGORIES,
  filterAyurvedaLibrary,
  type AyurvedaTopicCategory,
} from "@/lib/careloop/ayurveda-library";
import {
  createPrescriptionNumber,
  validatePrescriptionDraft,
  type DigitalPrescription,
  type PrescriptionMedicineItem,
} from "@/lib/careloop/clinical-records";
import { generateStructuredDoctorBrief, type AiDoctorBrief } from "@/lib/careloop/clinical-brief";
import { formatLocalIsoDate } from "@/lib/careloop/data";
import { useCare } from "@/lib/careloop/store";
import { PrescriptionDocument } from "./prescription-document";
import { PageHeading } from "./shared";

function newAyurvedaItem(): PrescriptionMedicineItem {
  return {
    id: `ayu-item-${crypto.randomUUID().slice(0, 6)}`,
    medicineName: "",
    medicineType: "Churna (Powder)",
    strength: "",
    dosage: "",
    frequency: "Twice daily",
    route: "Oral",
    duration: "14 days",
    quantity: "",
    foodTiming: "After food",
    instructions: "With warm water (Anupana)",
  };
}

export function AyurvedaDashboard() {
  const {
    activeDoctorProfile,
    patientRecords,
    ayurvedaReferrals,
    ayurvedaConsultations,
    digitalPrescriptions,
  } = useCare();
  const pendingReferrals = ayurvedaReferrals.filter((r) => r.status !== "completed");
  const ayuRx = digitalPrescriptions.filter((rx) => rx.system === "Ayurveda");

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-ayurveda/30 bg-ayurveda-soft/50 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ayurveda">
              <Leaf className="h-3.5 w-3.5" />
              Ayurvedic Practitioner Portal
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Welcome, {activeDoctorProfile?.name ?? "Ayurvedic Practitioner"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {activeDoctorProfile?.department ?? "Ayurveda OPD"}
              {activeDoctorProfile?.qualifications
                ? ` · ${activeDoctorProfile.qualifications}`
                : ""}
              {activeDoctorProfile?.registrationNumber
                ? ` · Reg. ${activeDoctorProfile.registrationNumber}`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              asChild
              className="bg-ayurveda text-white hover:bg-ayurveda/90 dark:text-background"
            >
              <Link to="/workspace/$view" params={{ view: "consultations" }}>
                <ClipboardPlus className="h-4 w-4" />
                New consultation
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/workspace/$view" params={{ view: "brief" }}>
                <Sparkles className="h-4 w-4 text-ayurveda" />
                Ayurvedic Brief
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/workspace/$view" params={{ view: "ayurveda-prescribe" }}>
                <FileText className="h-4 w-4" />
                Write Ayurvedic Rx
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Clinic patients</CardDescription>
            <CardTitle className="text-2xl">{patientRecords.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending referrals</CardDescription>
            <CardTitle className="text-2xl text-ayurveda">{pendingReferrals.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Ayurvedic consultations</CardDescription>
            <CardTitle className="text-2xl">{ayurvedaConsultations.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Ayurvedic prescriptions</CardDescription>
            <CardTitle className="text-2xl">{ayuRx.length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Send className="h-4 w-4 text-ayurveda" />
              Active doctor referrals
            </CardTitle>
            <CardDescription>
              Doctor-approved treatment preference requests awaiting Ayurvedic review.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {ayurvedaReferrals.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">
                No referrals received yet. When a doctor approves a patient&apos;s Ayurvedic
                request, it appears here automatically.
              </p>
            ) : (
              <div className="space-y-3">
                {ayurvedaReferrals.slice(0, 4).map((ref) => (
                  <div key={ref.id} className="rounded-xl border border-border p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold">{ref.patientName}</p>
                      <span className="rounded-full bg-ayurveda-soft px-2 py-0.5 text-xs font-medium text-ayurveda capitalize">
                        {ref.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Referred by {ref.referringDoctorName} · Modern Rx:{" "}
                      {ref.currentModernPrescriptionSummary}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link to="/workspace/$view" params={{ view: "requests" }}>
                Open referrals & requests
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4 text-ayurveda" />
              Ayurveda Knowledge Library
            </CardTitle>
            <CardDescription>
              Evidence-aware reference notes on Tridosha, Pathya, safety, and herb–drug
              interactions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Browse 11 structured reference topics covering core principles, terminology,
              formulations, preventive wellness, and honest clinical evidence limitations.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link to="/workspace/$view" params={{ view: "library" }}>
                Browse Ayurveda library
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function AyurvedaPatientsView() {
  const { patientRecords, digitalPrescriptions, treatmentRequests } = useCare();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>(patientRecords[0]?.id ?? "");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return patientRecords;
    return patientRecords.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.conditions.toLowerCase().includes(q) ||
        p.allergies.toLowerCase().includes(q),
    );
  }, [patientRecords, query]);

  const selected = patientRecords.find((p) => p.id === selectedId) ?? filtered[0] ?? null;
  const rxForSelected = selected
    ? digitalPrescriptions.filter(
        (rx) =>
          rx.patientId === selected.id ||
          rx.patientName.toLowerCase() === selected.name.toLowerCase(),
      )
    : [];
  const reqForSelected = selected
    ? treatmentRequests.filter((r) => r.patientName.toLowerCase() === selected.name.toLowerCase())
    : [];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Ayurveda Patients"
        subtitle="Review patient history, allergies, existing modern prescriptions, and treatment preferences."
      />
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search patients by name, condition, or allergy..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-2">
          {filtered.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedId(p.id)}
              className={`w-full rounded-xl border p-3.5 text-left transition ${
                selected?.id === p.id
                  ? "border-ayurveda bg-ayurveda-soft/60"
                  : "border-border bg-card hover:bg-muted/40"
              }`}
            >
              <p className="font-semibold">{p.name}</p>
              <p className="text-xs text-muted-foreground">
                {p.age} yrs{p.gender ? ` · ${p.gender}` : ""} · {p.conditions || "General care"}
              </p>
              {p.allergies && p.allergies !== "None reported" && (
                <p className="mt-1 text-xs font-medium text-warning">Allergy: {p.allergies}</p>
              )}
            </button>
          ))}
        </div>

        <div className="lg:col-span-2">
          {selected ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle>{selected.name}</CardTitle>
                    <CardDescription>
                      ID: {selected.id} · {selected.age} yrs
                      {selected.gender ? ` · ${selected.gender}` : ""} · {selected.phone}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link to="/workspace/$view" params={{ view: "consultations" }}>
                        Start consultation
                      </Link>
                    </Button>
                    <Button
                      asChild
                      size="sm"
                      className="bg-ayurveda text-white hover:bg-ayurveda/90"
                    >
                      <Link to="/workspace/$view" params={{ view: "ayurveda-prescribe" }}>
                        Write Ayurvedic Rx
                      </Link>
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-muted/40 p-3">
                    <p className="text-xs font-medium text-muted-foreground">Conditions</p>
                    <p className="mt-1">{selected.conditions || "None documented"}</p>
                  </div>
                  <div className="rounded-xl border border-warning/30 bg-warning/10 p-3">
                    <p className="text-xs font-medium text-warning">Recorded allergies</p>
                    <p className="mt-1 font-medium">{selected.allergies || "Not documented"}</p>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Current & previous prescriptions (modern & Ayurvedic)
                  </p>
                  {rxForSelected.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No digital prescriptions yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {rxForSelected.map((rx) => (
                        <div key={rx.id} className="rounded-lg border border-border p-3 text-xs">
                          <p className="font-semibold">
                            {rx.prescriptionNumber} · {rx.system} ({rx.status}) — {rx.doctorName}
                          </p>
                          <p className="text-muted-foreground">
                            {rx.items
                              .map((i) => `${i.medicineName} ${i.strength || i.dosage}`)
                              .join(", ")}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Treatment preferences
                  </p>
                  {reqForSelected.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No preference requests filed.</p>
                  ) : (
                    <div className="space-y-2">
                      {reqForSelected.map((r) => (
                        <div
                          key={r.id}
                          className="rounded-lg border border-ayurveda/30 bg-ayurveda-soft/30 p-3 text-xs"
                        >
                          <p className="font-semibold">
                            {r.preferredSystem} ({r.status.replace("_", " ")})
                          </p>
                          <p className="text-muted-foreground">{r.reason}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                <Users className="mx-auto mb-2 h-8 w-8 opacity-40" />
                Select a patient to view records.
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export function AyurvedaConsultationsView() {
  const {
    activeDoctorProfile,
    patientRecords,
    ayurvedaConsultations,
    ayurvedaReferrals,
    addAyurvedaConsultation,
  } = useCare();
  const [patientId, setPatientId] = useState(patientRecords[0]?.id ?? "");
  const [linkedReferralId, setLinkedReferralId] = useState<string>("none");
  const [complaints, setComplaints] = useState("");
  const [findings, setFindings] = useState("");
  const [prakriti, setPrakriti] = useState("Vata-Pitta");
  const [doshaImbalance, setDoshaImbalance] = useState("Pitta");
  const [agniStatus, setAgniStatus] = useState("Vishama Agni (Variable)");
  const [ayurvedicAssessment, setAyurvedicAssessment] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [notes, setNotes] = useState("");
  const todayIso = formatLocalIsoDate(0);
  const [followUpDate, setFollowUpDate] = useState(() => formatLocalIsoDate(7));

  const openReferrals = ayurvedaReferrals.filter((r) => r.status !== "completed");

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const patient = patientRecords.find((p) => p.id === patientId);
    if (!patient) return;
    if (!complaints.trim() || !ayurvedicAssessment.trim()) {
      toast.error("Enter presenting complaints and Ayurvedic assessment before saving.");
      return;
    }
    addAyurvedaConsultation({
      id: `ayu-con-${crypto.randomUUID().slice(0, 8)}`,
      patientId: patient.id,
      patientName: patient.name,
      practitionerId: activeDoctorProfile?.id ?? "ayurveda",
      practitionerName: activeDoctorProfile?.name ?? "Ayurvedic Practitioner",
      date: formatLocalIsoDate(0),
      complaints: complaints.trim(),
      findings: findings.trim(),
      ayurvedicAssessment: ayurvedicAssessment.trim(),
      prakriti,
      doshaImbalance,
      agniStatus,
      recommendations: recommendations.trim(),
      notes: notes.trim(),
      followUpDate,
      ...(linkedReferralId !== "none" ? { linkedReferralId } : {}),
      createdAt: new Date().toISOString(),
    });
    toast.success("Ayurvedic consultation saved to patient record.");
    setComplaints("");
    setFindings("");
    setAyurvedicAssessment("");
    setRecommendations("");
    setNotes("");
    setLinkedReferralId("none");
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Ayurvedic Consultation"
        subtitle={`Record holistic consultation findings, Prakriti/Dosha assessment, and follow-up (${activeDoctorProfile?.name ?? "Ayurvedic Practitioner"}).`}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New consultation note</CardTitle>
          <CardDescription>
            Traditional assessment complements modern diagnostics. Screen for emergency red flags
            and review ongoing modern medications before suggesting any herbs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Patient</Label>
                <Select value={patientId} onValueChange={setPatientId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {patientRecords.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.age} yrs)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Link open referral (optional)</Label>
                <Select value={linkedReferralId} onValueChange={setLinkedReferralId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No linked referral</SelectItem>
                    {openReferrals.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.patientName} — {r.id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Follow-up date</Label>
                <Input
                  type="date"
                  min={todayIso}
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Prakriti (Baseline)</Label>
                <Input value={prakriti} onChange={(e) => setPrakriti(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Dosha Imbalance (Vikriti)</Label>
                <Input value={doshaImbalance} onChange={(e) => setDoshaImbalance(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Agni Status</Label>
                <Input value={agniStatus} onChange={(e) => setAgniStatus(e.target.value)} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Presenting complaints *</Label>
                <Textarea
                  rows={2}
                  value={complaints}
                  onChange={(e) => setComplaints(e.target.value)}
                  placeholder="Patient-reported symptoms, duration, meal/sleep habits"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Examination findings</Label>
                <Textarea
                  rows={2}
                  value={findings}
                  onChange={(e) => setFindings(e.target.value)}
                  placeholder="General observations, tongue/pulse notes, modern vitals review"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Ayurvedic assessment *</Label>
              <Textarea
                rows={2}
                value={ayurvedicAssessment}
                onChange={(e) => setAyurvedicAssessment(e.target.value)}
                placeholder="Structured traditional assessment and rationale"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Dietary & lifestyle recommendations (Pathya)</Label>
                <Textarea
                  rows={2}
                  value={recommendations}
                  onChange={(e) => setRecommendations(e.target.value)}
                  placeholder="Meal timings, warm water, sleep hygiene, gentle movement"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Practitioner notes / precautions</Label>
                <Textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Herb-drug interaction reminders or coordination with modern doctor"
                />
              </div>
            </div>

            <Button type="submit" className="bg-ayurveda text-white hover:bg-ayurveda/90">
              <CheckCircle2 className="h-4 w-4" />
              Save consultation
            </Button>
          </form>
        </CardContent>
      </Card>

      {ayurvedaConsultations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Ayurvedic consultations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {ayurvedaConsultations.map((c) => (
              <div key={c.id} className="rounded-xl border border-border p-4 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-semibold">{c.patientName}</p>
                  <span className="text-xs text-muted-foreground">
                    {c.date} · {c.practitionerName}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ayurveda">
                  Prakriti: {c.prakriti} · Vikriti: {c.doshaImbalance} · Agni: {c.agniStatus}
                </p>
                <p className="mt-2">{c.ayurvedicAssessment}</p>
                {c.recommendations && (
                  <p className="mt-1 text-xs text-muted-foreground">Pathya: {c.recommendations}</p>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function AyurvedaPrescribeView() {
  const { activeDoctorProfile, patientRecords, digitalPrescriptions, saveDigitalPrescription } =
    useCare();
  const [patientId, setPatientId] = useState(patientRecords[0]?.id ?? "");
  const [diagnosis, setDiagnosis] = useState("");
  const [items, setItems] = useState<PrescriptionMedicineItem[]>([newAyurvedaItem()]);
  const [dietaryInstructions, setDietaryInstructions] = useState("");
  const [precautions, setPrecautions] = useState("");
  const todayIso = formatLocalIsoDate(0);
  const [followUpDate, setFollowUpDate] = useState(() => formatLocalIsoDate(7));
  const [followUpInstructions, setFollowUpInstructions] = useState("");
  const [previewRx, setPreviewRx] = useState<DigitalPrescription | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const selectedPatient = patientRecords.find((p) => p.id === patientId) ?? patientRecords[0];
  const history = digitalPrescriptions.filter((rx) => rx.system === "Ayurveda");

  const buildDraft = (status: "draft" | "finalized"): DigitalPrescription => {
    const nowIso = new Date().toISOString();
    return {
      id: `ayu-rx-${crypto.randomUUID().slice(0, 8)}`,
      prescriptionNumber: createPrescriptionNumber("Ayurveda"),
      patientId: selectedPatient?.id ?? "unknown",
      patientName: selectedPatient?.name ?? "",
      patientAge: selectedPatient?.age ?? 0,
      patientGender: selectedPatient?.gender,
      doctorId: activeDoctorProfile?.id ?? "ayurveda",
      doctorName: activeDoctorProfile?.name ?? "Ayurvedic Practitioner",
      doctorQualifications: activeDoctorProfile?.qualifications,
      doctorRegistrationNumber: activeDoctorProfile?.registrationNumber,
      system: "Ayurveda",
      consultationDate: todayIso,
      diagnosis: diagnosis.trim(),
      items: items.map((i) => ({ ...i })),
      clinicalNotes: "",
      dietaryInstructions: dietaryInstructions.trim(),
      precautions: precautions.trim(),
      followUpInstructions: followUpInstructions.trim(),
      followUpDate,
      status,
      approvalStatus:
        status === "finalized" ? "Approved & Issued by Clinician" : "Draft — Not Issued",
      createdAt: nowIso,
      updatedAt: nowIso,
      ...(status === "finalized" ? { finalizedAt: nowIso } : {}),
    };
  };

  const handleSave = (status: "draft" | "finalized") => {
    const check = validatePrescriptionDraft({
      patientName: selectedPatient?.name ?? "",
      doctorName: activeDoctorProfile?.name ?? "",
      diagnosis,
      items,
      allergies: selectedPatient?.allergies,
      followUpDate,
      todayIso,
    });
    if (!check.valid) {
      setFormErrors(check.errors);
      return;
    }
    setFormErrors([]);
    const rx = buildDraft(status);
    const res = saveDigitalPrescription(rx);
    if (!res.ok) {
      setFormErrors([res.error ?? "Unable to save Ayurvedic prescription."]);
      return;
    }
    setPreviewRx(rx);
    toast.success(
      status === "finalized"
        ? `Ayurvedic prescription ${rx.prescriptionNumber} finalized.`
        : `Draft ${rx.prescriptionNumber} saved.`,
    );
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Ayurvedic Prescription Writer"
        subtitle={`Issued by ${activeDoctorProfile?.name ?? "Ayurvedic Practitioner"} · Complementary prescriptions never automatically stop modern medicines.`}
      />

      <div className="rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-xs">
        <p className="flex items-center gap-1.5 font-semibold">
          <AlertTriangle className="h-4 w-4 text-warning" />
          Cross-system safety reminder
        </p>
        <p className="mt-1 text-muted-foreground">
          Review the patient&apos;s active modern medicines and recorded allergies before finalizing
          any herbal preparation. Use GMP-certified formulations only.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Prescription details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Patient</Label>
              <Select value={patientId} onValueChange={setPatientId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {patientRecords.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.age} yrs)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Assessment / Diagnosis *</Label>
              <Input
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="e.g., Functional dyspepsia / Agnimandya"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Follow-up date</Label>
              <Input
                type="date"
                min={todayIso}
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Herbal formulations ({items.length})</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setItems((prev) => [...prev, newAyurvedaItem()])}
              >
                <Plus className="h-3.5 w-3.5" />
                Add formulation
              </Button>
            </div>
            {items.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-xl border border-ayurveda/30 bg-ayurveda-soft/20 p-3 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ayurveda">
                    Formulation #{idx + 1}
                  </span>
                  {items.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <Input
                    placeholder="Formulation name *"
                    value={item.medicineName}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) =>
                          x.id === item.id ? { ...x, medicineName: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <Select
                    value={item.medicineType}
                    onValueChange={(v) =>
                      setItems((prev) =>
                        prev.map((x) => (x.id === item.id ? { ...x, medicineType: v } : x)),
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Churna (Powder)">Churna (Powder)</SelectItem>
                      <SelectItem value="Vati / Tablet">Vati / Tablet</SelectItem>
                      <SelectItem value="Kashaya (Decoction)">Kashaya (Decoction)</SelectItem>
                      <SelectItem value="Lehya (Paste)">Lehya (Paste)</SelectItem>
                      <SelectItem value="Taila (Oil)">Taila (Oil)</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    placeholder="Dosage (e.g., 3 g / 1 tab) *"
                    value={item.dosage}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) => (x.id === item.id ? { ...x, dosage: e.target.value } : x)),
                      )
                    }
                  />
                  <Input
                    placeholder="Frequency *"
                    value={item.frequency}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) =>
                          x.id === item.id ? { ...x, frequency: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <Input
                    placeholder="Duration *"
                    value={item.duration}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) =>
                          x.id === item.id ? { ...x, duration: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <Input
                    placeholder="Quantity"
                    value={item.quantity}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) =>
                          x.id === item.id ? { ...x, quantity: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <Input
                    placeholder="Timing / Anupana"
                    value={item.foodTiming}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) =>
                          x.id === item.id ? { ...x, foodTiming: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <Input
                    placeholder="Administration notes"
                    value={item.instructions}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) =>
                          x.id === item.id ? { ...x, instructions: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Dietary & lifestyle instructions (Pathya)</Label>
              <Textarea
                rows={2}
                value={dietaryInstructions}
                onChange={(e) => setDietaryInstructions(e.target.value)}
                placeholder="Recommended warm meals, foods to avoid, daily routine..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Precautions & interaction notes</Label>
              <Textarea
                rows={2}
                value={precautions}
                onChange={(e) => setPrecautions(e.target.value)}
                placeholder="Stop if adverse symptoms occur; coordinate with modern doctor."
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Follow-up instructions</Label>
            <Input
              value={followUpInstructions}
              onChange={(e) => setFollowUpInstructions(e.target.value)}
              placeholder="Review symptom log and tolerance at follow-up visit"
            />
          </div>

          {formErrors.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
              {formErrors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => handleSave("draft")}>
              Save draft
            </Button>
            <Button variant="outline" onClick={() => setPreviewRx(buildDraft("draft"))}>
              Preview prescription
            </Button>
            <Button
              className="bg-ayurveda text-white hover:bg-ayurveda/90"
              onClick={() => handleSave("finalized")}
            >
              Finalize Ayurvedic Rx
            </Button>
          </div>
        </CardContent>
      </Card>

      {previewRx && <PrescriptionDocument prescription={previewRx} />}

      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ayurvedic prescription history</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {history.map((rx) => (
              <div
                key={rx.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {rx.prescriptionNumber} — {rx.patientName} ({rx.status})
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {rx.consultationDate} · {rx.doctorName} · {rx.items.length} formulation(s)
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setPreviewRx(rx)}>
                  View / Print
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function AyurvedaLibraryView() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<AyurvedaTopicCategory | "All">("All");
  const articles = useMemo(() => filterAyurvedaLibrary(query, category), [query, category]);

  return (
    <div className="space-y-6">
      <PageHeading
        title="Ayurveda Knowledge Library"
        subtitle="Searchable, evidence-aware educational reference. Traditional principles are paired with safety precautions and clinical evidence limitations."
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Vata, Pitta, Ashwagandha, interactions, Pathya..."
            className="pl-9"
          />
        </div>
        <Select
          value={category}
          onValueChange={(v) => setCategory(v as AyurvedaTopicCategory | "All")}
        >
          <SelectTrigger className="w-full sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All categories (11 topics)</SelectItem>
            {AYURVEDA_CATEGORIES.map((cat) => (
              <SelectItem key={cat} value={cat}>
                {cat}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {articles.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No library topics match &ldquo;{query}&rdquo;.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {articles.map((article) => (
            <Card key={article.id} className="border-ayurveda/20">
              <CardHeader>
                <p className="text-xs font-semibold uppercase tracking-wide text-ayurveda">
                  {article.category}
                </p>
                <CardTitle className="text-base">{article.title}</CardTitle>
                <CardDescription>{article.summary}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <ul className="list-disc space-y-1 pl-4 text-foreground">
                  {article.keyPoints.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
                <div className="rounded-lg border border-warning/30 bg-warning/10 p-2.5">
                  <span className="font-semibold">Safety: </span>
                  {article.safetyNote}
                </div>
                <div className="rounded-lg bg-muted/50 p-2.5 text-muted-foreground">
                  <span className="font-semibold text-foreground">Evidence & limitations: </span>
                  {article.evidenceNote}
                  <p className="mt-1">Reference: {article.sourceReference}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AyurvedaRequestsView() {
  const { ayurvedaReferrals, updateAyurvedaReferral, activeDoctorProfile } = useCare();
  const [outcomes, setOutcomes] = useState<Record<string, string>>({});

  return (
    <div className="space-y-6">
      <PageHeading
        title="Treatment Referrals & Requests"
        subtitle={`Approved doctor referrals assigned for Ayurvedic evaluation (${activeDoctorProfile?.name ?? "Ayurvedic Practitioner"}). Record outcomes to notify the referring doctor and patient.`}
      />

      {ayurvedaReferrals.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Leaf className="mx-auto h-10 w-10 text-muted-foreground/40" />
            <p className="mt-3 font-medium">No referrals received yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Once a doctor approves a patient&apos;s Ayurvedic treatment request, the referral and
              modern prescription summary appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {ayurvedaReferrals.map((ref) => (
            <Card key={ref.id} className="border-ayurveda/30">
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">
                      {ref.patientName} · Referral {ref.id}
                    </CardTitle>
                    <CardDescription>
                      Referred by {ref.referringDoctorName} · Modern Rx (remains active):{" "}
                      {ref.currentModernPrescriptionSummary}
                    </CardDescription>
                  </div>
                  <span className="rounded-full bg-ayurveda-soft px-2.5 py-0.5 text-xs font-medium text-ayurveda capitalize">
                    {ref.status.replace("_", " ")}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid gap-3 rounded-xl bg-muted/40 p-3 sm:grid-cols-3 text-xs">
                  <div>
                    <p className="font-medium text-muted-foreground">Allergies</p>
                    <p className="mt-0.5 font-semibold text-warning">{ref.allergies}</p>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">Conditions</p>
                    <p className="mt-0.5">{ref.conditions}</p>
                  </div>
                  <div>
                    <p className="font-medium text-muted-foreground">Referring notes</p>
                    <p className="mt-0.5">{ref.referringDoctorNotes || "None added"}</p>
                  </div>
                </div>
                <p>
                  <span className="font-medium">Patient request reason:</span> {ref.reason}
                </p>

                {ref.status !== "completed" ? (
                  <div className="space-y-2 border-t border-border pt-3">
                    <Label htmlFor={`outcome-${ref.id}`}>Consultation outcome summary</Label>
                    <Textarea
                      id={`outcome-${ref.id}`}
                      rows={2}
                      value={outcomes[ref.id] ?? ref.outcomeSummary}
                      onChange={(e) =>
                        setOutcomes((prev) => ({ ...prev, [ref.id]: e.target.value }))
                      }
                      placeholder="Document findings, recommended lifestyle/Pathya plan, and any precautions for the referring doctor..."
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          updateAyurvedaReferral({
                            referralId: ref.id,
                            status: "in_progress",
                            outcomeSummary: outcomes[ref.id] ?? ref.outcomeSummary,
                          });
                          toast.success(`Referral ${ref.id} marked in progress.`);
                        }}
                      >
                        Mark In Progress
                      </Button>
                      <Button
                        size="sm"
                        className="bg-ayurveda text-white hover:bg-ayurveda/90"
                        onClick={() => {
                          const summary = (outcomes[ref.id] ?? ref.outcomeSummary).trim();
                          if (summary.length < 5) {
                            toast.error("Please record a brief outcome summary before completing.");
                            return;
                          }
                          updateAyurvedaReferral({
                            referralId: ref.id,
                            status: "completed",
                            outcomeSummary: summary,
                          });
                          toast.success(
                            `Outcome saved. ${ref.referringDoctorName} and ${ref.patientName} have been notified.`,
                          );
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Complete & Notify Doctor
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-success/30 bg-success/10 p-3 text-xs">
                    <p className="font-semibold text-success">Outcome recorded</p>
                    <p className="mt-1 text-foreground">{ref.outcomeSummary}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AyurvedaBriefView() {
  const {
    state,
    activeDoctorProfile,
    patientRecords,
    digitalPrescriptions,
    ayurvedaConsultations,
    ayurvedaReferrals,
    aiBriefs,
    setAiBrief,
  } = useCare();
  const [selectedPatientId, setSelectedPatientId] = useState(patientRecords[0]?.id ?? "");
  const [editableText, setEditableText] = useState("");
  const [editing, setEditing] = useState(false);

  const selectedPatient =
    patientRecords.find((p) => p.id === selectedPatientId) ?? patientRecords[0] ?? null;
  const briefKey = selectedPatient ? `ayu-${selectedPatient.id}` : "";
  const savedBrief = briefKey ? aiBriefs[briefKey] : undefined;

  const latestConsultation = selectedPatient
    ? ayurvedaConsultations.find(
        (c) =>
          c.patientId === selectedPatient.id ||
          c.patientName.toLowerCase() === selectedPatient.name.toLowerCase(),
      )
    : undefined;
  const activeReferral = selectedPatient
    ? ayurvedaReferrals.find(
        (r) =>
          r.patientId === selectedPatient.id ||
          r.patientName.toLowerCase() === selectedPatient.name.toLowerCase(),
      )
    : undefined;
  const patientRx = selectedPatient
    ? digitalPrescriptions.filter(
        (rx) =>
          rx.patientId === selectedPatient.id ||
          rx.patientName.toLowerCase() === selectedPatient.name.toLowerCase(),
      )
    : [];
  const modernRx = patientRx.filter((rx) => rx.system === "Allopathy");
  const ayuRx = patientRx.filter((rx) => rx.system === "Ayurveda");
  const hasHerbDrugRisk =
    modernRx.length > 0 &&
    (ayuRx.length > 0 || state.medicines.some((m) => m.active && m.system === "Ayurveda"));

  const practitionerName = activeDoctorProfile?.name ?? "Ayurvedic Practitioner";
  const practitionerId = activeDoctorProfile?.id ?? "ayurveda";

  const handleGenerate = () => {
    if (!selectedPatient) return;
    const isPrimary = selectedPatient.name.toLowerCase() === state.patient.name.toLowerCase();
    const base = generateStructuredDoctorBrief({
      patient: selectedPatient,
      doctorId: practitionerId,
      doctorName: practitionerName,
      intake: isPrimary ? state.intake : undefined,
      medicines: isPrimary ? state.medicines : [],
      prescriptions: digitalPrescriptions,
    });

    const holismNotes: string[] = [];
    if (latestConsultation) {
      holismNotes.push(
        `Prakriti: ${latestConsultation.prakriti} · Vikriti: ${latestConsultation.doshaImbalance} · Agni: ${latestConsultation.agniStatus}.`,
      );
      if (latestConsultation.recommendations) {
        holismNotes.push(`Latest Pathya: ${latestConsultation.recommendations}.`);
      }
    } else {
      holismNotes.push("No Ayurvedic consultation recorded yet — capture Prakriti/Vikriti/Agni.");
    }
    if (activeReferral) {
      holismNotes.push(
        `Doctor referral (${activeReferral.status.replace("_", " ")}) by ${activeReferral.referringDoctorName}: modern Rx remains active.`,
      );
    }

    const ayuBrief: AiDoctorBrief = {
      ...base,
      patientId: briefKey,
      patientName: selectedPatient.name,
      generatedForDoctorId: practitionerId,
      generatedForDoctorName: practitionerName,
      potentialRisks: [
        ...base.potentialRisks,
        ...(hasHerbDrugRisk
          ? [
              {
                severity: "moderate" as const,
                title: "Herb–drug interaction check required",
                detail:
                  "Patient has active Allopathy prescription(s) alongside Ayurvedic care. Verify spacing and potential interactions before finalizing herbal formulations.",
              },
            ]
          : []),
      ],
      clinicalObservations: [...holismNotes, ...base.clinicalObservations],
      editableSummary: [
        `Holistic Ayurvedic Brief prepared for ${practitionerName} regarding ${selectedPatient.name}.`,
        ...holismNotes,
        modernRx.length > 0
          ? `Active modern prescriptions (${modernRx.length}): reconcile before prescribing.`
          : "No modern digital prescriptions on file.",
      ].join(" "),
      disclaimer:
        "Holistic summary generated from structured patient records to support practitioner review only. Traditional assessments complement modern care and never automatically replace prescribed Allopathy medicines.",
    };
    setAiBrief(ayuBrief);
    setEditableText(ayuBrief.editableSummary);
    setEditing(false);
    toast.success(`Ayurvedic brief ready for ${selectedPatient.name}.`);
  };

  const handleDecision = (decision: "accepted" | "edited" | "rejected") => {
    if (!savedBrief) return;
    setAiBrief({
      ...savedBrief,
      generatedForDoctorId: practitionerId,
      generatedForDoctorName: practitionerName,
      doctorDecision: decision,
      editableSummary:
        decision === "edited" && editableText.trim()
          ? editableText.trim()
          : savedBrief.editableSummary,
    });
    setEditing(false);
    toast.success(
      decision === "accepted"
        ? "Ayurvedic brief approved."
        : decision === "edited"
          ? "Edited Ayurvedic brief saved."
          : "Ayurvedic brief rejected.",
    );
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Ayurvedic Holistic Brief"
        subtitle="Structured patient summary pairing Prakriti/Vikriti/Agni context with allergies, vitals, and modern medication reconciliation."
      />

      <Card className="border-ayurveda/30">
        <CardContent className="pt-6 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
            <div className="space-y-1.5">
              <Label>Select patient</Label>
              <Select
                value={selectedPatientId}
                onValueChange={(val) => {
                  setSelectedPatientId(val);
                  setEditing(false);
                  setEditableText("");
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {patientRecords.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.age} yrs)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs">
              <p className="text-muted-foreground">Reviewing practitioner</p>
              <p className="font-semibold text-foreground">{practitionerName}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                className="bg-ayurveda text-white hover:bg-ayurveda/90"
                onClick={handleGenerate}
                disabled={!selectedPatient}
              >
                <RefreshCw className="h-4 w-4" />
                {savedBrief ? "Regenerate Ayurvedic Brief" : "Generate Ayurvedic Brief"}
              </Button>
            </div>
          </div>

          {selectedPatient && (
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-xl border border-ayurveda/20 bg-ayurveda-soft/40 p-3">
                <p className="font-semibold text-ayurveda">Prakriti · Vikriti · Agni</p>
                {latestConsultation ? (
                  <p className="mt-1 text-foreground">
                    {latestConsultation.prakriti} · {latestConsultation.doshaImbalance} ·{" "}
                    {latestConsultation.agniStatus}
                  </p>
                ) : (
                  <p className="mt-1 text-muted-foreground">
                    Not yet recorded for {selectedPatient.name}.
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-warning/30 bg-warning/10 p-3">
                <p className="font-semibold text-warning">Recorded allergies</p>
                <p className="mt-1 text-foreground">
                  {selectedPatient.allergies || "Not documented — verify verbally"}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                <p className="font-semibold">Modern Rx reconciliation</p>
                <p className="mt-1 text-muted-foreground">
                  {modernRx.length} modern Rx · {ayuRx.length} Ayurvedic Rx on file
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {!savedBrief ? (
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <Sparkles className="mx-auto h-9 w-9 text-ayurveda/70" />
            <p className="font-medium">
              No Ayurvedic brief generated yet for {selectedPatient?.name ?? "this patient"}
            </p>
            <p className="text-sm text-muted-foreground max-w-lg mx-auto">
              Generate a structured summary combining Prakriti/Vikriti/Agni notes, Pathya guidance,
              recorded allergies, vitals, and active modern medications.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-ayurveda/30">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle className="text-base">Patient Brief: {savedBrief.patientName}</CardTitle>
                <CardDescription>
                  Reviewing practitioner: {practitionerName}
                  {savedBrief.generatedAt
                    ? ` · Generated ${new Date(savedBrief.generatedAt).toLocaleString("en-IN")}`
                    : ""}
                </CardDescription>
              </div>
              <span className="rounded-full bg-ayurveda-soft px-2.5 py-0.5 text-xs font-medium text-ayurveda capitalize">
                {(savedBrief.doctorDecision ?? "pending_review").replace("_", " ")}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {savedBrief.potentialRisks.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Safety & interaction flags
                </p>
                {savedBrief.potentialRisks.map((risk) => (
                  <div
                    key={risk.title}
                    className={`rounded-xl border p-3 text-xs ${
                      risk.severity === "high"
                        ? "border-danger/30 bg-danger/10"
                        : risk.severity === "moderate"
                          ? "border-warning/30 bg-warning/10"
                          : "border-border bg-muted/40"
                    }`}
                  >
                    <p className="font-semibold">{risk.title}</p>
                    <p className="mt-0.5 text-muted-foreground">{risk.detail}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2 text-xs">
              <div className="rounded-xl border border-border p-3 space-y-1.5">
                <p className="font-semibold uppercase tracking-wide text-muted-foreground">
                  Holistic observations & Pathya
                </p>
                <ul className="list-disc pl-4 space-y-1">
                  {savedBrief.clinicalObservations.map((obs) => (
                    <li key={obs}>{obs}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-border p-3 space-y-1.5">
                <p className="font-semibold uppercase tracking-wide text-muted-foreground">
                  Active medications & history
                </p>
                {savedBrief.existingMedications.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-1">
                    {savedBrief.existingMedications.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">No active medications recorded.</p>
                )}
                {savedBrief.medicalHistory.length > 0 && (
                  <p className="pt-1 text-muted-foreground">
                    History: {savedBrief.medicalHistory.join("; ")}
                  </p>
                )}
              </div>
            </div>

            {savedBrief.vitalSigns.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {savedBrief.vitalSigns.map((v) => (
                  <div
                    key={`${v.label}-${v.recordedAt}`}
                    className="rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-xs"
                  >
                    <span className="text-muted-foreground">{v.label}: </span>
                    <span className="font-semibold">{v.value}</span>
                  </div>
                ))}
              </div>
            )}

            {savedBrief.missingDataNotes.length > 0 && (
              <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs">
                <p className="font-semibold">Missing information to verify</p>
                <ul className="mt-1 list-disc pl-4 text-muted-foreground space-y-0.5">
                  {savedBrief.missingDataNotes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="ayu-brief-summary">Editable clinical summary</Label>
              {editing ? (
                <Textarea
                  id="ayu-brief-summary"
                  rows={4}
                  value={editableText}
                  onChange={(e) => setEditableText(e.target.value)}
                />
              ) : (
                <div className="rounded-xl border border-border bg-muted/30 p-3 text-sm leading-relaxed">
                  {savedBrief.editableSummary}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                className="bg-ayurveda text-white hover:bg-ayurveda/90"
                onClick={() => handleDecision("accepted")}
              >
                <CheckCircle2 className="h-4 w-4" />
                Approve brief
              </Button>
              {editing ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleDecision("edited")}
                >
                  Save edited brief
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditableText(savedBrief.editableSummary);
                    setEditing(true);
                  }}
                >
                  Edit summary
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleDecision("rejected")}
              >
                Reject
              </Button>
              <Button asChild type="button" size="sm" variant="outline">
                <Link to="/workspace/$view" params={{ view: "consultations" }}>
                  Open consultation
                </Link>
              </Button>
              <Button asChild type="button" size="sm" variant="outline">
                <Link to="/workspace/$view" params={{ view: "ayurveda-prescribe" }}>
                  Write Ayurvedic Rx
                </Link>
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">{savedBrief.disclaimer}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
