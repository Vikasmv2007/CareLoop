import { Download, Printer, ShieldCheck, Stethoscope, Leaf } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DigitalPrescription } from "@/lib/careloop/clinical-records";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPrescriptionHtml(rx: DigitalPrescription): string {
  const isDemoSample = rx.prescriptionNumber.includes("DEMO") || rx.id.startsWith("rx-seed-");
  const statusLabel = isDemoSample ? "Sample Demo · Approved (fictional)" : rx.approvalStatus;
  const rows = rx.items
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(item.medicineName)}</strong>${item.medicineType ? `<br/><span style="color:#64748b;font-size:11px">${escapeHtml(item.medicineType)}</span>` : ""}</td>
        <td>${escapeHtml(item.strength || "—")}</td>
        <td>${escapeHtml(item.dosage)}</td>
        <td>${escapeHtml(item.frequency)}</td>
        <td>${escapeHtml(item.route || "Oral")}</td>
        <td>${escapeHtml(item.duration)}</td>
        <td>${escapeHtml(item.quantity || "—")}</td>
        <td>${escapeHtml(item.foodTiming || "—")}${item.instructions ? `<br/><span style="color:#475569;font-size:11px">${escapeHtml(item.instructions)}</span>` : ""}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>CareLoop Prescription ${escapeHtml(rx.prescriptionNumber)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid ${rx.system === "Ayurveda" ? "#3f6f54" : "#1d5fa7"}; padding-bottom: 16px; margin-bottom: 20px; }
  .brand { font-size: 22px; font-weight: 700; color: ${rx.system === "Ayurveda" ? "#2f5741" : "#1d5fa7"}; }
  .meta { font-size: 12px; color: #475569; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px 24px; background: #f8fafc; padding: 14px 16px; border-radius: 10px; margin-bottom: 18px; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 12px; }
  th { background: #f1f5f9; text-align: left; padding: 8px; border: 1px solid #cbd5e1; font-weight: 600; }
  td { padding: 8px; border: 1px solid #cbd5e1; vertical-align: top; }
  .section { margin-top: 16px; font-size: 13px; }
  .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; background: ${rx.status === "finalized" ? "#dcfce7" : "#fef3c7"}; color: ${rx.status === "finalized" ? "#166534" : "#92400e"}; }
  .footer { margin-top: 32px; padding-top: 14px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 12px; color: #475569; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">CareLoop Clinic · ${escapeHtml(rx.system)}</div>
      <div class="meta">Digital Prescription · ${escapeHtml(rx.prescriptionNumber)}</div>
    </div>
    <div style="text-align:right">
      <div style="font-weight:700">${escapeHtml(rx.doctorName)}</div>
      <div class="meta">${escapeHtml(rx.doctorQualifications || (rx.system === "Ayurveda" ? "Registered Ayurvedic Practitioner" : "Registered Medical Practitioner"))}</div>
      ${rx.doctorRegistrationNumber ? `<div class="meta">Reg. No: ${escapeHtml(rx.doctorRegistrationNumber)}</div>` : ""}
    </div>
  </div>
  <div class="grid">
    <div><strong>Patient:</strong> ${escapeHtml(rx.patientName)}</div>
    <div><strong>Patient ID:</strong> ${escapeHtml(rx.patientId)}</div>
    <div><strong>Age / Gender:</strong> ${rx.patientAge} yrs${rx.patientGender ? ` · ${escapeHtml(rx.patientGender)}` : ""}</div>
    <div><strong>Consultation Date:</strong> ${escapeHtml(rx.consultationDate)}</div>
    <div><strong>Diagnosis / Assessment:</strong> ${escapeHtml(rx.diagnosis)}</div>
    <div><strong>Status:</strong> <span class="badge">${escapeHtml(statusLabel)}</span></div>
  </div>
  <table>
    <thead>
      <tr><th>#</th><th>Medicine / Formulation</th><th>Strength</th><th>Dosage</th><th>Frequency</th><th>Route</th><th>Duration</th><th>Qty</th><th>Timing & Notes</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  ${rx.clinicalNotes ? `<div class="section"><strong>Clinical Notes:</strong> ${escapeHtml(rx.clinicalNotes)}</div>` : ""}
  ${rx.dietaryInstructions ? `<div class="section"><strong>Dietary & Lifestyle Instructions (Pathya):</strong> ${escapeHtml(rx.dietaryInstructions)}</div>` : ""}
  ${rx.precautions ? `<div class="section"><strong>Precautions:</strong> ${escapeHtml(rx.precautions)}</div>` : ""}
  <div class="section"><strong>Follow-up:</strong> ${escapeHtml(rx.followUpDate || "As advised")} ${rx.followUpInstructions ? `· ${escapeHtml(rx.followUpInstructions)}` : ""}</div>
  <div class="footer">
    <div>${isDemoSample ? "Sample demo record — fictional data only, not a real clinical approval." : "Clinician-issued CareLoop record. Verify medicines with pharmacist before use."}</div>
    <div>${isDemoSample ? "Sample clinician:" : "Signed:"} <strong>${escapeHtml(rx.doctorName)}</strong></div>
  </div>
</body>
</html>`;
}

export function PrescriptionDocument({
  prescription,
  showActions = true,
  compact = false,
}: {
  prescription: DigitalPrescription;
  showActions?: boolean;
  compact?: boolean;
}) {
  const isAyurveda = prescription.system === "Ayurveda";
  const isDemoSample =
    prescription.prescriptionNumber.includes("DEMO") || prescription.id.startsWith("rx-seed-");
  const statusLabel = isDemoSample ? "Sample Demo · Fictional Record" : prescription.approvalStatus;

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    const html = buildPrescriptionHtml(prescription);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${prescription.prescriptionNumber}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className={`rounded-2xl border bg-card text-foreground shadow-sm print:shadow-none print:border-border ${
        compact ? "p-4" : "p-6"
      }`}
    >
      <div
        className={`flex flex-wrap items-start justify-between gap-4 border-b pb-4 ${
          isAyurveda ? "border-ayurveda/40" : "border-primary/30"
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                isAyurveda ? "bg-ayurveda-soft text-ayurveda" : "bg-primary/10 text-primary"
              }`}
            >
              {isAyurveda ? <Leaf className="h-4 w-4" /> : <Stethoscope className="h-4 w-4" />}
            </span>
            <div>
              <h3 className="text-base font-semibold">
                CareLoop Clinic · {isAyurveda ? "Ayurvedic" : "Modern Medicine"} Prescription
              </h3>
              <p className="text-xs text-muted-foreground">
                Rx No: {prescription.prescriptionNumber} · Issued {prescription.consultationDate}
                {isDemoSample ? " · Sample demo record (fictional)" : ""}
              </p>
            </div>
          </div>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-sm font-semibold">{prescription.doctorName}</p>
          <p className="text-xs text-muted-foreground">
            {prescription.doctorQualifications ||
              (isAyurveda
                ? "Registered Ayurvedic Practitioner"
                : "Registered Medical Practitioner")}
          </p>
          {prescription.doctorRegistrationNumber && (
            <p className="text-xs text-muted-foreground">
              Reg. No: {prescription.doctorRegistrationNumber}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-3 rounded-xl bg-muted/40 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">Patient Name</p>
          <p className="font-medium">{prescription.patientName}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Patient ID</p>
          <p className="font-medium">{prescription.patientId}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Age / Gender</p>
          <p className="font-medium">
            {prescription.patientAge} yrs
            {prescription.patientGender ? ` · ${prescription.patientGender}` : ""}
          </p>
        </div>
        <div className="sm:col-span-2">
          <p className="text-xs text-muted-foreground">
            {isAyurveda ? "Ayurvedic Assessment / Diagnosis" : "Diagnosis / Clinical Assessment"}
          </p>
          <p className="font-medium">{prescription.diagnosis}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Approval Status</p>
          <span
            className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              isDemoSample
                ? "bg-muted text-muted-foreground"
                : prescription.status === "finalized"
                  ? "bg-success/15 text-success"
                  : "bg-warning/15 text-warning"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {statusLabel}
          </span>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">
                {isAyurveda ? "Formulation / Medicine" : "Medicine"}
              </th>
              <th className="px-3 py-2 font-medium">Strength</th>
              <th className="px-3 py-2 font-medium">Dosage</th>
              <th className="px-3 py-2 font-medium">Frequency</th>
              <th className="px-3 py-2 font-medium">Route</th>
              <th className="px-3 py-2 font-medium">Duration</th>
              <th className="px-3 py-2 font-medium">Qty</th>
              <th className="px-3 py-2 font-medium">Timing & Instructions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {prescription.items.map((item, idx) => (
              <tr key={item.id}>
                <td className="px-3 py-2.5 text-muted-foreground">{idx + 1}</td>
                <td className="px-3 py-2.5">
                  <p className="font-semibold text-foreground">{item.medicineName}</p>
                  {item.medicineType && (
                    <p className="text-[11px] text-muted-foreground">{item.medicineType}</p>
                  )}
                </td>
                <td className="px-3 py-2.5">{item.strength || "—"}</td>
                <td className="px-3 py-2.5">{item.dosage}</td>
                <td className="px-3 py-2.5">{item.frequency}</td>
                <td className="px-3 py-2.5">{item.route || "Oral"}</td>
                <td className="px-3 py-2.5">{item.duration}</td>
                <td className="px-3 py-2.5">{item.quantity || "—"}</td>
                <td className="px-3 py-2.5">
                  <p className="font-medium">{item.foodTiming || "—"}</p>
                  {item.instructions && (
                    <p className="text-[11px] text-muted-foreground">{item.instructions}</p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        {prescription.clinicalNotes && (
          <div className="rounded-xl border border-border p-3">
            <p className="text-xs font-medium text-muted-foreground">Clinical Notes</p>
            <p className="mt-1">{prescription.clinicalNotes}</p>
          </div>
        )}
        {prescription.dietaryInstructions && (
          <div className="rounded-xl border border-ayurveda/40 bg-ayurveda-soft/40 p-3">
            <p className="text-xs font-medium text-ayurveda">
              Dietary & Lifestyle Instructions (Pathya)
            </p>
            <p className="mt-1">{prescription.dietaryInstructions}</p>
          </div>
        )}
        {prescription.precautions && (
          <div className="rounded-xl border border-warning/30 bg-warning/10 p-3">
            <p className="text-xs font-medium text-warning">Precautions</p>
            <p className="mt-1">{prescription.precautions}</p>
          </div>
        )}
        <div className="rounded-xl border border-border p-3">
          <p className="text-xs font-medium text-muted-foreground">Follow-up Plan</p>
          <p className="mt-1 font-medium">{prescription.followUpDate || "As clinically advised"}</p>
          {prescription.followUpInstructions && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {prescription.followUpInstructions}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
        <p>
          {isDemoSample
            ? "Sample demo prescription (fictional data, not a live approval) · Example clinician: "
            : "Electronically generated by CareLoop · Clinician signature: "}
          <strong className="text-foreground">{prescription.doctorName}</strong>
        </p>
        {showActions && (
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="outline" size="sm" onClick={handleDownload}>
              <Download className="h-3.5 w-3.5" />
              Download copy
            </Button>
            <Button variant="default" size="sm" onClick={handlePrint}>
              <Printer className="h-3.5 w-3.5" />
              Print prescription
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
