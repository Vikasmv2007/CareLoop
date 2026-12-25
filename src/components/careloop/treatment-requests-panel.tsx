import { useState } from "react";
import { Leaf, MessageSquarePlus, ShieldAlert, CheckCircle2, XCircle, Clock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useCare } from "@/lib/careloop/store";
import type { TreatmentRequestStatus } from "@/lib/careloop/clinical-records";
import { PageHeading } from "./shared";

function StatusBadge({ status }: { status: TreatmentRequestStatus }) {
  const styles: Record<TreatmentRequestStatus, string> = {
    pending: "bg-warning/15 text-warning",
    under_review: "bg-primary/15 text-primary",
    approved: "bg-ayurveda-soft text-ayurveda",
    rejected: "bg-danger/15 text-danger",
    consultation_requested: "bg-primary/15 text-primary",
  };
  const labels: Record<TreatmentRequestStatus, string> = {
    pending: "Pending doctor review",
    under_review: "Under review",
    approved: "Approved · Referred",
    rejected: "Declined",
    consultation_requested: "Further consultation requested",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function RequestAyurvedicTreatmentDialog({
  open,
  onOpenChange,
  prescriptionId,
  prescriptionSummary,
  assignedDoctorId,
  assignedDoctorName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prescriptionId?: string;
  prescriptionSummary: string;
  assignedDoctorId?: string;
  assignedDoctorName?: string;
}) {
  const { submitTreatmentRequest } = useCare();
  const [preferredSystem, setPreferredSystem] = useState<
    "Ayurvedic Medicine" | "Allopathic / Modern Medicine"
  >("Ayurvedic Medicine");
  const [reason, setReason] = useState("");
  const [comments, setComments] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) {
      setError(
        "Please describe your reason for requesting this preference (at least 5 characters).",
      );
      return;
    }
    setError("");
    submitTreatmentRequest({
      currentPrescriptionId: prescriptionId,
      currentPrescriptionSummary: prescriptionSummary,
      preferredSystem,
      reason,
      comments,
      assignedDoctorId,
      assignedDoctorName,
    });
    toast.success(
      "Treatment preference request sent to your doctor. Your current prescription remains unchanged.",
    );
    setReason("");
    setComments("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Leaf className="h-5 w-5 text-ayurveda" />
            Request Treatment Preference
          </DialogTitle>
          <DialogDescription>
            Ask your assigned doctor to review an Ayurvedic or modern medicine preference. Your
            existing prescription will never be automatically replaced or stopped.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
            <p className="flex items-center gap-1.5 font-medium">
              <ShieldAlert className="h-4 w-4 text-warning" />
              Safety notice
            </p>
            <p className="mt-1 text-muted-foreground">
              Continue taking your currently prescribed medicines unless your doctor explicitly
              advises a change.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Current prescription</Label>
            <Input value={prescriptionSummary} readOnly className="bg-muted/50" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pref-system">Preferred treatment system</Label>
            <Select
              value={preferredSystem}
              onValueChange={(v) =>
                setPreferredSystem(v as "Ayurvedic Medicine" | "Allopathic / Modern Medicine")
              }
            >
              <SelectTrigger id="pref-system">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Ayurvedic Medicine">Ayurvedic Medicine</SelectItem>
                <SelectItem value="Allopathic / Modern Medicine">
                  Allopathic / Modern Medicine
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pref-reason">Reason for request *</Label>
            <Textarea
              id="pref-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Interested in complementary Ayurvedic diet and lifestyle guidance alongside my current care."
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pref-comments">Additional comments (optional)</Label>
            <Textarea
              id="pref-comments"
              rows={2}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Any preferences, questions, or concerns for your doctor."
            />
          </div>
          {error && <p className="text-xs font-medium text-danger">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="bg-ayurveda text-white hover:bg-ayurveda/90">
              <MessageSquarePlus className="h-4 w-4" />
              Submit Request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PatientTreatmentRequestsList() {
  const { state, activeUser, treatmentRequests } = useCare();
  const ownRequests = treatmentRequests.filter(
    (req) =>
      req.patientId === activeUser.id ||
      req.patientName.toLowerCase() === state.patient.name.toLowerCase(),
  );
  if (ownRequests.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Leaf className="h-4 w-4 text-ayurveda" />
          Your treatment preference requests
        </CardTitle>
        <CardDescription>
          Track doctor review status. Original prescriptions stay intact until your clinician
          updates them.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {ownRequests.map((req) => (
          <div key={req.id} className="rounded-xl border border-border p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{req.preferredSystem}</p>
                <p className="text-xs text-muted-foreground">
                  Prescription: {req.currentPrescriptionSummary} · Assigned:{" "}
                  {req.assignedDoctorName}
                </p>
              </div>
              <StatusBadge status={req.status} />
            </div>
            <p className="mt-2 text-muted-foreground">{req.reason}</p>
            {req.doctorClinicalNotes && (
              <div className="mt-2 rounded-lg bg-muted/50 p-2.5 text-xs">
                <span className="font-semibold">
                  Doctor notes ({req.reviewedByDoctorName || req.assignedDoctorName}):{" "}
                </span>
                {req.doctorClinicalNotes}
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function DoctorTreatmentRequestsPanel() {
  const { treatmentRequests, decideTreatmentRequest, allDoctors, activeDoctorProfile } = useCare();
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [selectedPractitioner, setSelectedPractitioner] = useState<string>(
    allDoctors.find((d) => d.system === "Ayurveda")?.id ?? "kavya",
  );
  const ayurvedaDoctors = allDoctors.filter((d) => d.system === "Ayurveda");

  const handleAction = (requestId: string, status: TreatmentRequestStatus) => {
    const notes = notesById[requestId] ?? "";
    if (status === "rejected" && notes.trim().length < 4) {
      toast.error("Please add clinical notes explaining why this request is declined.");
      return;
    }
    const res = decideTreatmentRequest({
      requestId,
      status,
      clinicalNotes: notes,
      practitionerId: selectedPractitioner,
    });
    if (res.ok) {
      toast.success(
        status === "approved"
          ? res.referral
            ? "Request approved and referred to Ayurvedic Practitioner. Original modern prescription remains intact."
            : "Request approved. Original prescription remains intact."
          : status === "rejected"
            ? "Request declined with clinical notes saved."
            : status === "consultation_requested"
              ? "Marked for further consultation. Patient notified."
              : "Request marked under review.",
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Treatment Preference Requests"
        subtitle={`Review patient requests for Ayurvedic or modern medicine consultations (${activeDoctorProfile?.name ?? "Doctor"}). Existing prescriptions are never automatically replaced.`}
      />

      {treatmentRequests.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Leaf className="mx-auto h-10 w-10 text-muted-foreground/50" />
            <p className="mt-3 font-medium">No patient treatment preference requests yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              When a patient clicks &ldquo;Request Ayurvedic Treatment&rdquo; on a prescription, it
              will appear here for your clinical review.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {treatmentRequests.map((req) => (
            <Card key={req.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">
                      {req.patientName} — {req.preferredSystem}
                    </CardTitle>
                    <CardDescription>
                      Current Rx: {req.currentPrescriptionSummary} · Requested{" "}
                      {new Date(req.createdAt).toLocaleString("en-IN")}
                    </CardDescription>
                  </div>
                  <StatusBadge status={req.status} />
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 rounded-xl bg-muted/40 p-3 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Patient reason</p>
                    <p className="mt-0.5">{req.reason}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Additional comments</p>
                    <p className="mt-0.5">{req.comments || "None provided"}</p>
                  </div>
                </div>

                {req.status !== "approved" && req.status !== "rejected" && (
                  <>
                    {req.preferredSystem === "Ayurvedic Medicine" && ayurvedaDoctors.length > 0 && (
                      <div className="max-w-sm space-y-1.5">
                        <Label>Refer to Ayurvedic Practitioner (on approve)</Label>
                        <Select
                          value={selectedPractitioner}
                          onValueChange={setSelectedPractitioner}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ayurvedaDoctors.map((d) => (
                              <SelectItem key={d.id} value={d.id}>
                                {d.name} · {d.department}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label htmlFor={`notes-${req.id}`}>Clinical notes</Label>
                      <Textarea
                        id={`notes-${req.id}`}
                        rows={2}
                        value={notesById[req.id] ?? req.doctorClinicalNotes}
                        onChange={(e) =>
                          setNotesById((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Add safety guidance, interaction reminders, or consultation notes..."
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleAction(req.id, "under_review")}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Review Request
                      </Button>
                      <Button
                        size="sm"
                        className="bg-ayurveda text-white hover:bg-ayurveda/90"
                        onClick={() => handleAction(req.id, "approved")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve & Refer
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleAction(req.id, "consultation_requested")}
                      >
                        Request Further Consultation
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleAction(req.id, "rejected")}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  </>
                )}

                {(req.status === "approved" || req.status === "rejected") && (
                  <div className="rounded-xl border border-border p-3 text-sm">
                    <p className="text-xs font-medium text-muted-foreground">
                      Reviewed by{" "}
                      {req.reviewedByDoctorName || activeDoctorProfile?.name || "Doctor"}
                    </p>
                    <p className="mt-1">{req.doctorClinicalNotes || "No clinical notes added."}</p>
                    {req.referralId && (
                      <p className="mt-1 text-xs text-ayurveda">
                        Referral ID: {req.referralId} sent to Ayurvedic Practitioner portal.
                      </p>
                    )}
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
