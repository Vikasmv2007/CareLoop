import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Compass,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useCare } from "@/lib/careloop/store";
import {
  doctors,
  formatLocalIsoDate,
  isPastIsoDate,
  scoreMissedVisitRisk,
} from "@/lib/careloop/data";
import { triageBackendWalkin } from "@/lib/careloop/api";
import { evaluateWalkinSymptoms, type TriageUrgency } from "@/lib/careloop/walkin-symptom-triage";
import {
  calculateDistanceKm,
  formatDistance,
  type Coordinates,
  type NearbyHospitalItem,
  type NearbyHospitalsApiResponse,
} from "@/lib/careloop/nearby-hospitals";
import { PageHeading, Section, Field, Note, Status, Go } from "./shared";
export function RegisterView() {
  const { state, dispatch, t } = useCare();
  const [name, setName] = useState(state.walkinGuestName);
  const [identity, setIdentity] = useState("");
  const [consent, setConsent] = useState(state.walkinRegistered);
  return (
    <>
      <PageHeading title={t("register")} subtitle={t("registerSub")} />
      <Section title={t("identity")}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!consent) return;
            dispatch({ type: "register", name });
            toast.success(t("verified"));
          }}
        >
          <div className="form-grid">
            <Field label={t("patientName")}>
              <input required value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={t("identity")}>
              <input
                required
                placeholder={t("fakeIdentityPlaceholder")}
                value={identity}
                onChange={(e) => setIdentity(e.target.value)}
              />
            </Field>
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            {t("identityConsent")}
          </label>
          <Button type="submit" disabled={!consent}>
            <ShieldCheck />
            {t("verifyIdentity")}
          </Button>
        </form>
        {state.walkinRegistered && (
          <Note>
            {t("verified")} · {state.walkinGuestName || "Guest"}{" "}
            <Go view="teleconsult">{t("bookTele")}</Go>
          </Note>
        )}
      </Section>
    </>
  );
}
export function TeleconsultView() {
  const { state, saveAppointment, t } = useCare();
  const todayIso = formatLocalIsoDate(0);
  const [doctor, setDoctor] = useState("meera");
  const [date, setDate] = useState(() => formatLocalIsoDate(0));
  const [slot, setSlot] = useState("03:00 PM");
  const [booked, setBooked] = useState(false);
  const [teleError, setTeleError] = useState("");
  const [teleErrorField, setTeleErrorField] = useState<"date" | "slot" | "general" | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const guestName = state.walkinGuestName || "Walk-in demo patient";
  const isSlotTaken = (s: string) =>
    state.appointments.some(
      (a) => a.doctorId === doctor && a.date === date && a.slot === s && a.status === "confirmed",
    );
  async function handleTeleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!state.walkinRegistered || submitting) return;
    setTeleError("");
    setTeleErrorField(null);
    if (!date || isPastIsoDate(date)) {
      setTeleError(t("pastDateBlocked"));
      setTeleErrorField("date");
      toast.error(t("pastDateBlocked"));
      document.getElementById("tele-date-input")?.focus();
      return;
    }
    if (isSlotTaken(slot)) {
      setTeleError(t("slotUnavailable"));
      setTeleErrorField("slot");
      toast.error(t("slotUnavailable"));
      document.getElementById("tele-slot-select")?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const assessed = scoreMissedVisitRisk({
        priorMissedVisits: 0,
        remindersEnabled: state.consent.reminders,
        mode: "Teleconsult",
        distanceKm: 5,
        leadDays: 0,
      });
      const res = saveAppointment({
        id: crypto.randomUUID(),
        patient: guestName,
        doctorId: doctor,
        date,
        slot,
        status: "confirmed",
        mode: "Teleconsult",
        risk: assessed.score,
        reasons: assessed.topReasons,
      });
      if (!res.ok) {
        const errMsg = res.error ?? t("bookingSaveFailed");
        setTeleError(errMsg);
        setTeleErrorField(
          res.code === "pastDate" ? "date" : res.code === "slotUnavailable" ? "slot" : "general",
        );
        toast.error(errMsg);
        return;
      }
      if (res.pendingSync) {
        await res.pendingSync;
      }
      setBooked(true);
      toast.success(t("bookedToast"));
    } catch {
      setTeleError(t("bookingSaveFailed"));
      setTeleErrorField("general");
      toast.error(t("bookingSaveFailed"));
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <>
      <PageHeading title={t("teleconsult")} subtitle={t("teleSub")} />
      <div className="two-columns">
        <Section title={t("book")}>
          <form noValidate onSubmit={(e) => void handleTeleSubmit(e)}>
            <div className="view-stack">
              <Field label={t("chooseDoctor")}>
                <select
                  value={doctor}
                  onChange={(e) => {
                    setDoctor(e.target.value);
                    setTeleError("");
                    setTeleErrorField(null);
                  }}
                >
                  {doctors
                    .filter((d) => d.system === "Allopathy")
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · {d.department}
                      </option>
                    ))}
                </select>
              </Field>
              <div className="form-grid">
                <Field label={t("date")}>
                  <input
                    id="tele-date-input"
                    type="date"
                    min={todayIso}
                    required
                    aria-required="true"
                    aria-invalid={teleErrorField === "date"}
                    aria-describedby={teleErrorField === "date" ? "tele-form-error" : undefined}
                    value={date}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setDate(nextDate);
                      if (teleError && (!nextDate || !isPastIsoDate(nextDate))) {
                        setTeleError("");
                        setTeleErrorField(null);
                      }
                    }}
                  />
                </Field>
                <Field label={t("slot")}>
                  <select
                    id="tele-slot-select"
                    value={slot}
                    aria-required="true"
                    aria-invalid={teleErrorField === "slot"}
                    aria-describedby={teleErrorField === "slot" ? "tele-form-error" : undefined}
                    onChange={(e) => {
                      setSlot(e.target.value);
                      if (teleErrorField === "slot") {
                        setTeleError("");
                        setTeleErrorField(null);
                      }
                    }}
                  >
                    {["03:00 PM", "03:30 PM", "04:00 PM"].map((s) => {
                      const taken = isSlotTaken(s);
                      return (
                        <option key={s} value={s} disabled={taken}>
                          {s}
                          {taken ? ` — ${t("bookedSlotTag")}` : ""}
                        </option>
                      );
                    })}
                  </select>
                </Field>
              </div>
              {teleError && (
                <p id="tele-form-error" role="alert" aria-live="assertive" className="field-error">
                  {teleError}
                </p>
              )}
              <Button disabled={!state.walkinRegistered || submitting} type="submit">
                <CalendarDays />
                {submitting ? t("bookingInProgress") : t("bookTele")}
              </Button>
            </div>
          </form>
          {!state.walkinRegistered && (
            <Note>
              {t("registrationNeeded")} <Go view="register">{t("register")}</Go>
            </Note>
          )}
          {booked && (
            <Note>
              {t("bookedToast")} ({guestName}) <Go view="consult">{t("consult")}</Go>
            </Note>
          )}
        </Section>
        <Section title={t("prePayment")}>
          <div className="view-stack">
            <div>
              <h3>{t("mode")}</h3>
              <p className="muted-copy mt-2">{t("consultMode")}</p>
            </div>
            <p className="muted-copy">{t("prescriptionPossible")}</p>
            <p className="muted-copy">{t("refund")}</p>
            <Note>{t("fee")}</Note>
          </div>
        </Section>
      </div>
    </>
  );
}
export function ConsultView() {
  const { state, dispatch, t } = useCare();
  const [pharmacy, setPharmacy] = useState("Janatha Pharmacy");
  const [custom, setCustom] = useState("");
  const [shared, setShared] = useState(false);
  return (
    <>
      <PageHeading title={t("consult")} subtitle={t("consultSub")} />
      {!state.walkinRegistered ? (
        <Note>
          {t("registrationNeeded")} <Go view="register">{t("register")}</Go>
        </Note>
      ) : (
        <div className="two-columns">
          <Section
            title="Assigned Registered Doctor"
            action={<Status>{t("registeredDoctor")}</Status>}
          >
            <div className="chat-area">
              <div className="chat-bubble">{t("consultIntro")}</div>
              <div className="chat-bubble chat-user">{t("consultAnswer")}</div>
              {state.consultComplete && <div className="chat-bubble">{t("doctorIssue")}</div>}
            </div>
            <Button disabled={state.consultComplete} onClick={() => dispatch({ type: "consult" })}>
              <Stethoscope />
              {t("completeConsult")}
            </Button>
          </Section>
          {state.consultComplete && (
            <Section title={t("eprescription")}>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t("drug")}</th>
                      <th>{t("dose")}</th>
                      <th>{t("frequency")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Vitamin D3</td>
                      <td>60,000 IU</td>
                      <td>{t("onceWeekly")}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="small-copy mt-3">{t("doctorIssuedNote")}</p>
              <div className="mt-5">
                <Field label={t("choosePharmacy")}>
                  <select
                    value={pharmacy}
                    onChange={(e) => {
                      setPharmacy(e.target.value);
                      setShared(false);
                    }}
                  >
                    <option>Janatha Pharmacy</option>
                    <option>Apollo Pharmacy, Jayanagar</option>
                    <option>MedPlus, JP Nagar</option>
                    <option value="other">{t("otherPharmacy")}</option>
                  </select>
                </Field>
                {pharmacy === "other" && (
                  <div className="mt-4">
                    <Field label={t("pharmacyName")}>
                      <input
                        value={custom}
                        onChange={(e) => {
                          setCustom(e.target.value);
                          setShared(false);
                        }}
                      />
                    </Field>
                  </div>
                )}
              </div>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={state.consent.pharmacy}
                  onChange={(e) =>
                    dispatch({ type: "consent", key: "pharmacy", value: e.target.checked })
                  }
                />
                {t("pharmacyConsent")}
              </label>
              <Button
                disabled={!state.consent.pharmacy || (pharmacy === "other" && !custom.trim())}
                onClick={() => {
                  dispatch({
                    type: "log",
                    message: `Consented mock prescription handoff to ${pharmacy === "other" ? custom : pharmacy}`,
                  });
                  setShared(true);
                  toast.success(t("sharedToast"));
                }}
              >
                <Send />
                {t("sharePrescription")}
              </Button>
              {shared && <Note>{t("sharedToast")}</Note>}
              {!state.consent.pharmacy && <Note>{t("handoffOff")}</Note>}
            </Section>
          )}
        </div>
      )}
    </>
  );
}
interface SymptomChatMessage {
  id: string;
  user: boolean;
  text: string;
  department?: string | null;
  urgency?: TriageUrgency;
  emergency?: boolean;
  refused?: boolean;
  canTeleconsult?: boolean;
  prepareChecklist?: string | null;
  redFlags?: string | null;
  followUpQuestion?: string | null;
  matchedSymptoms?: string[];
  source?: string;
}

const SYMPTOM_QUICK_PROMPTS = {
  en: [
    "I have fever and body ache since 2 days",
    "Cough and sore throat",
    "Knee pain and swelling",
    "Stomach pain and acidity",
    "Itchy skin rash",
    "Headache and dizziness",
    "Severe chest pain and can't breathe",
  ],
  kn: [
    "2 ದಿನಗಳಿಂದ ಜ್ವರ ಮತ್ತು ಮೈ ಕೈ ನೋವು",
    "ಕೆಮ್ಮು ಮತ್ತು ಗಂಟಲು ನೋವು",
    "ಮಂಡಿ ನೋವು ಮತ್ತು ಊತ",
    "ಹೊಟ್ಟೆ ನೋವು ಮತ್ತು ಅಸಿಡಿಟಿ",
    "ಚರ್ಮದ ತುರಿಕೆ ಮತ್ತು ದದ್ದು",
    "ತಲೆನೋವು ಮತ್ತು ತಲೆತಿರುಗುವಿಕೆ",
  ],
  hi: [
    "2 दिन से बुखार और शरीर दर्द",
    "खांसी और गले में दर्द",
    "घुटने में दर्द और सूजन",
    "पेट दर्द और गैस",
    "त्वचा पर खुजली और दाने",
    "सिरदर्द और चक्कर",
  ],
} as const;

export function WalkinSymptomChatView() {
  const { state, dispatch, t, language, sessionMode } = useCare();
  const [messages, setMessages] = useState<SymptomChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [lastDepartmentId, setLastDepartmentId] = useState<string | null>(null);
  const [lastSymptoms, setLastSymptoms] = useState<string[]>([]);
  const chatLogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = chatLogRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, sending]);

  async function sendSymptomMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    const userMsg: SymptomChatMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      user: true,
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const local = evaluateWalkinSymptoms({
        userText: trimmed,
        language,
        previousDepartmentId: lastDepartmentId,
        previousSymptoms: lastSymptoms,
      });

      let finalAnswer = local.answer;
      let finalDepartment = local.department || null;
      let finalSource = local.source;
      let finalEmergency = local.emergency;
      const finalRefused = local.refused;
      const finalUrgency = local.urgency;

      if (sessionMode === "backend" && !local.blockedAttack && !local.refused) {
        try {
          const remote = await triageBackendWalkin(trimmed);
          finalEmergency = local.emergency || remote.emergency;
          if (!local.emergency && remote.suggestedDepartment) {
            finalDepartment = remote.suggestedDepartment;
            finalAnswer = `${remote.guidance} ${local.answer}`;
            finalSource = "Walk-in triage service + safety rules";
          }
        } catch {
          // Keep deterministic local triage result when backend is unreachable
        }
      }

      if (local.departmentId && !local.emergency && !local.refused) {
        setLastDepartmentId(local.departmentId);
        if (local.matchedSymptoms.length > 0) {
          setLastSymptoms(local.matchedSymptoms);
        }
      } else if (local.emergency) {
        setLastDepartmentId("emergency");
      }

      const botMsg: SymptomChatMessage = {
        id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user: false,
        text: finalAnswer,
        department: finalDepartment,
        urgency: finalEmergency ? "emergency" : finalUrgency,
        emergency: finalEmergency,
        refused: finalRefused,
        canTeleconsult: local.canTeleconsult && !finalEmergency,
        prepareChecklist: local.prepareChecklist,
        redFlags: local.redFlags,
        followUpQuestion: local.followUpQuestion,
        matchedSymptoms: local.matchedSymptoms,
        source: finalSource,
      };
      setMessages((prev) => [...prev, botMsg]);

      dispatch({
        type: "log",
        message: finalEmergency
          ? "Walk-in emergency-care warning (112) shown; no diagnosis"
          : finalRefused
            ? "Walk-in symptom chat enforced no-diagnosis safety boundary"
            : `Walk-in symptom chat routed to ${finalDepartment || "General Medicine"}`,
      });
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function handleClear() {
    setMessages([]);
    setLastDepartmentId(null);
    setLastSymptoms([]);
    setInput("");
    inputRef.current?.focus();
  }

  const quickPrompts = SYMPTOM_QUICK_PROMPTS[language] ?? SYMPTOM_QUICK_PROMPTS.en;

  return (
    <>
      <PageHeading
        title={t("symptoms")}
        subtitle={t("symptomSub")}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Go view="hospitals">{t("hospitals")}</Go>
            <Go view="teleconsult">{t("teleconsult")}</Go>
          </div>
        }
      />
      <Section
        title={t("symptoms")}
        action={
          <div className="flex items-center gap-2">
            <Status>{t("automatedLabel")}</Status>
            {messages.length > 0 && (
              <Button variant="outline" size="sm" onClick={handleClear}>
                <RotateCcw className="h-3.5 w-3.5" />
                Clear
              </Button>
            )}
          </div>
        }
      >
        <Note>{t("safety")}</Note>

        <div className="mt-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            {language === "kn"
              ? "ತ್ವರಿತ ಉದಾಹರಣೆಗಳು (ಟ್ಯಾಪ್ ಮಾಡಿ):"
              : language === "hi"
                ? "त्वरित उदाहरण (टैप करें):"
                : "Quick symptom examples:"}
          </p>
          <div className="flex flex-wrap gap-2">
            {quickPrompts.map((prompt) => (
              <Button
                key={prompt}
                type="button"
                variant="outline"
                size="sm"
                className="h-auto whitespace-normal py-1.5 text-left text-xs"
                disabled={sending}
                onClick={() => void sendSymptomMessage(prompt)}
              >
                {prompt}
              </Button>
            ))}
          </div>
        </div>

        <div
          ref={chatLogRef}
          className="chat-area mt-4 max-h-[360px] overflow-y-auto"
          role="log"
          aria-live="polite"
          aria-label={t("symptoms")}
        >
          {messages.length === 0 && (
            <div className="chat-bubble">
              <p className="font-medium text-foreground">{t("symptomSub")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {language === "kn"
                  ? "ನಿಮ್ಮ ಲಕ್ಷಣಗಳನ್ನು (ಉದಾ: ಜ್ವರ, ಕೆಮ್ಮು, ಮಂಡಿ ನೋವು, ತಲೆನೋವು, ಚರ್ಮದ ದದ್ದು) ಬರೆಯಿರಿ. ನಾನು ಸರಿಯಾದ ವಿಭಾಗವನ್ನು ಮತ್ತು ಭೇಟಿಗೆ ಏನು ತರಬೇಕು ಎಂಬುದನ್ನು ಸೂಚಿಸುತ್ತೇನೆ."
                  : language === "hi"
                    ? "अपने लक्षण लिखें (जैसे बुखार, खांसी, घुटने का दर्द, सिरदर्द, त्वचा पर दाने)। मैं सही विभाग और साथ लाने वाली चीज़ें सुझाऊँगा।"
                    : "Describe how you feel (e.g. fever, cough, knee pain, headache, stomach pain, or skin rash). I'll suggest the best department, what to bring, and red-flag warnings to watch for."}
              </p>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`chat-bubble ${m.user ? "chat-user" : ""} ${m.emergency ? "chat-emergency" : ""}`}
            >
              {!m.user && (
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  {m.emergency ? (
                    <Status tone="red">Emergency 112</Status>
                  ) : m.refused ? (
                    <Status tone="amber">{t("humanHelp")} · Safety boundary</Status>
                  ) : m.urgency === "urgent" ? (
                    <Status tone="amber">Prompt review suggested</Status>
                  ) : m.department ? (
                    <Status tone="green">Suggested department</Status>
                  ) : null}
                  {m.department && !m.refused && (
                    <span className="text-sm font-semibold text-foreground">{m.department}</span>
                  )}
                </div>
              )}

              <p className="leading-relaxed">{m.text}</p>

              {!m.user && m.matchedSymptoms && m.matchedSymptoms.length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  <strong>Matched terms:</strong> {m.matchedSymptoms.join(", ")}
                </p>
              )}

              {!m.user && m.prepareChecklist && (
                <div className="mt-2.5 rounded-md border border-border bg-secondary/40 p-2.5 text-xs text-foreground">
                  <strong>What to prepare:</strong> {m.prepareChecklist}
                </div>
              )}

              {!m.user && m.redFlags && !m.emergency && (
                <div className="mt-2 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-2.5 text-xs text-foreground">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                  <span>
                    <strong>Seek emergency care (112):</strong> {m.redFlags}
                  </span>
                </div>
              )}

              {!m.user && m.followUpQuestion && !m.emergency && (
                <div className="mt-2.5 space-y-2 border-t border-border pt-2.5 text-xs">
                  <p className="font-medium text-foreground">{m.followUpQuestion}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {["Mild, today", "Moderate, 2 days", "Severe, 3 days"].map((reply) => (
                      <Button
                        key={reply}
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        disabled={sending}
                        onClick={() => void sendSymptomMessage(reply)}
                      >
                        {reply}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {!m.user && (m.emergency || m.canTeleconsult) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {m.emergency ? (
                    <a
                      href="tel:112"
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-destructive px-3 text-xs font-semibold text-destructive-foreground transition-colors hover:bg-destructive/90"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call 112
                    </a>
                  ) : null}
                  <Go view="hospitals">{t("hospitals")}</Go>
                  {m.canTeleconsult && !m.emergency && (
                    <Go view="teleconsult">{t("teleconsult")}</Go>
                  )}
                </div>
              )}

              {!m.user && m.source && (
                <p className="mt-2.5 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                  Source: {m.source}
                </p>
              )}
            </div>
          ))}

          {sending && (
            <div className="chat-bubble flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Checking department routing…
            </div>
          )}
        </div>

        <form
          className="chat-form mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            void sendSymptomMessage(input);
          }}
        >
          <input
            ref={inputRef}
            className="care-input"
            aria-label={t("symptomPlaceholder")}
            placeholder={t("symptomPlaceholder")}
            value={input}
            disabled={sending}
            onChange={(e) => setInput(e.target.value)}
          />
          <Button disabled={!input.trim() || sending} type="submit" aria-label={t("send")}>
            <Send />
            {t("send")}
          </Button>
        </form>
      </Section>

      <Note>
        {t("humanHelp")}: {state.patient.phone || "+91 80 0000 0100 (demo)"}
      </Note>
    </>
  );
}

function HospitalRadarMap({
  hospitals,
  selectedId,
  onSelect,
  locationLabel,
}: {
  hospitals: NearbyHospitalItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  locationLabel: string;
}) {
  const maxDistance = useMemo(() => {
    const farthest = hospitals.reduce((acc, h) => Math.max(acc, h.distanceKm), 1);
    return Math.max(1, Math.ceil(farthest));
  }, [hospitals]);

  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const maxRadiusPx = 108;

  return (
    <div
      className="flex flex-col items-center rounded-xl border border-border bg-secondary/30 p-4"
      data-testid="nearby-hospitals-radar"
    >
      <div className="mb-2 flex w-full items-center justify-between text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <Compass className="h-3.5 w-3.5 text-primary" />
          Relative map
        </span>
        <span className="truncate max-w-[160px]" title={locationLabel}>
          0 – {maxDistance} km
        </span>
      </div>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-[260px] w-[260px] max-w-full"
        role="img"
        aria-label={`Map showing ${hospitals.length} nearby hospitals around ${locationLabel}`}
      >
        {[0.33, 0.66, 1].map((ratio) => (
          <g key={ratio}>
            <circle
              cx={cx}
              cy={cy}
              r={maxRadiusPx * ratio}
              fill="none"
              stroke="currentColor"
              className="text-border"
              strokeDasharray={ratio === 1 ? undefined : "4 4"}
              strokeWidth={1}
            />
            <text
              x={cx + 4}
              y={cy - maxRadiusPx * ratio + 11}
              className="fill-muted-foreground text-[9px]"
            >
              {formatDistance(maxDistance * ratio)}
            </text>
          </g>
        ))}
        <line
          x1={cx}
          y1={cy - maxRadiusPx - 8}
          x2={cx}
          y2={cy + maxRadiusPx + 8}
          stroke="currentColor"
          className="text-border/60"
          strokeWidth={1}
        />
        <line
          x1={cx - maxRadiusPx - 8}
          y1={cy}
          x2={cx + maxRadiusPx + 8}
          y2={cy}
          stroke="currentColor"
          className="text-border/60"
          strokeWidth={1}
        />
        <text
          x={cx}
          y={cy - maxRadiusPx - 14}
          textAnchor="middle"
          className="fill-muted-foreground text-[10px] font-semibold"
        >
          N
        </text>
        <text
          x={cx}
          y={cy + maxRadiusPx + 22}
          textAnchor="middle"
          className="fill-muted-foreground text-[10px] font-semibold"
        >
          S
        </text>
        <text
          x={cx + maxRadiusPx + 15}
          y={cy + 3}
          textAnchor="middle"
          className="fill-muted-foreground text-[10px] font-semibold"
        >
          E
        </text>
        <text
          x={cx - maxRadiusPx - 15}
          y={cy + 3}
          textAnchor="middle"
          className="fill-muted-foreground text-[10px] font-semibold"
        >
          W
        </text>

        {hospitals.map((h, idx) => {
          const rad = ((h.bearingDeg - 90) * Math.PI) / 180;
          const distRatio = Math.min(1, Math.max(0.16, h.distanceKm / maxDistance));
          const x = cx + Math.cos(rad) * maxRadiusPx * distRatio;
          const y = cy + Math.sin(rad) * maxRadiusPx * distRatio;
          const isSelected = selectedId === h.id;
          return (
            <g
              key={h.id}
              onClick={() => onSelect(h.id)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`${idx + 1}. ${h.name}, ${formatDistance(h.distanceKm)}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(h.id);
                }
              }}
            >
              {isSelected && (
                <circle
                  cx={x}
                  cy={y}
                  r={14}
                  className={h.emergency ? "fill-destructive/20" : "fill-primary/20"}
                />
              )}
              <circle
                cx={x}
                cy={y}
                r={isSelected ? 10 : 8.5}
                className={
                  h.emergency ? "fill-destructive stroke-card" : "fill-primary stroke-card"
                }
                strokeWidth={2}
              />
              <text
                x={x}
                y={y + 3.5}
                textAnchor="middle"
                className={`text-[9.5px] font-bold pointer-events-none ${
                  h.emergency ? "fill-destructive-foreground" : "fill-primary-foreground"
                }`}
              >
                {idx + 1}
              </text>
            </g>
          );
        })}

        <circle cx={cx} cy={cy} r={10} className="fill-info/25" />
        <circle cx={cx} cy={cy} r={5.5} className="fill-info stroke-card" strokeWidth={2} />
      </svg>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-info" /> You
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-destructive" /> Emergency
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-primary" /> Hospital / Clinic
        </span>
      </div>
    </div>
  );
}

export function HospitalsView() {
  const { t, dispatch } = useCare();
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [locationLabel, setLocationLabel] = useState<string>("");
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [effectiveRadiusKm, setEffectiveRadiusKm] = useState<number>(5);
  const [filterMode, setFilterMode] = useState<"all" | "emergency">("all");
  const [hospitals, setHospitals] = useState<NearbyHospitalItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [watching, setWatching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [areaQuery, setAreaQuery] = useState<string>("");
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastFetchedCoordsRef = useRef<Coordinates | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setWatching(false);
  }, []);

  useEffect(() => {
    return () => {
      stopWatching();
    };
  }, [stopWatching]);

  const fetchByCoords = useCallback(
    async (target: Coordinates, radius: number) => {
      setLoadingList(true);
      setErrorMsg("");
      try {
        const res = await fetch(
          `/careloop-nearby-hospitals?lat=${encodeURIComponent(String(target.lat))}&lng=${encodeURIComponent(String(target.lng))}&radiusKm=${encodeURIComponent(String(radius))}`,
        );
        const data = (await res.json()) as NearbyHospitalsApiResponse;
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Could not load nearby hospitals.");
        }
        lastFetchedCoordsRef.current = target;
        setCoords(target);
        setLocationLabel(data.locationLabel);
        setEffectiveRadiusKm(data.radiusKm);
        setHospitals(data.hospitals);
        setSelectedId(data.hospitals[0]?.id ?? null);
        setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        dispatch({
          type: "log",
          message: `Walk-in located ${data.hospitals.length} nearby hospital(s) near ${data.locationLabel}`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not load nearby hospitals.";
        setErrorMsg(msg);
      } finally {
        setLoadingList(false);
      }
    },
    [dispatch],
  );

  const fetchByAreaQuery = useCallback(
    async (query: string, radius: number) => {
      const cleaned = query.trim();
      if (cleaned.length < 2) {
        setErrorMsg("Enter an area, neighborhood, city, or pincode.");
        searchInputRef.current?.focus();
        return;
      }
      stopWatching();
      setLoadingList(true);
      setErrorMsg("");
      setAccuracyMeters(null);
      try {
        const res = await fetch(
          `/careloop-nearby-hospitals?q=${encodeURIComponent(cleaned)}&radiusKm=${encodeURIComponent(String(radius))}`,
        );
        const data = (await res.json()) as NearbyHospitalsApiResponse;
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Could not find hospitals for that area.");
        }
        lastFetchedCoordsRef.current = data.center;
        setCoords(data.center);
        setLocationLabel(data.locationLabel);
        setEffectiveRadiusKm(data.radiusKm);
        setHospitals(data.hospitals);
        setSelectedId(data.hospitals[0]?.id ?? null);
        setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        toast.success(`Showing hospitals near ${data.locationLabel}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not search that area.";
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoadingList(false);
      }
    },
    [stopWatching],
  );

  const handleGeoError = useCallback((err: GeolocationPositionError) => {
    setLocating(false);
    let message = "Unable to read your location. Search your area or city below instead.";
    if (err.code === 1) {
      message =
        "Location permission was blocked. Allow location in your browser settings or search your area/city below.";
    } else if (err.code === 2) {
      message =
        "Your current location is unavailable right now. Please try again or search your area/city below.";
    } else if (err.code === 3) {
      message = "Location request timed out. Please retry or type your area/city below.";
    }
    setErrorMsg(message);
    searchInputRef.current?.focus();
  }, []);

  const trackCurrentLocation = useCallback(
    (startLiveWatch = false) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        setErrorMsg(
          "Geolocation is not supported in this browser. Search your area or city below instead.",
        );
        searchInputRef.current?.focus();
        return;
      }

      setLocating(true);
      setErrorMsg("");

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocating(false);
          const next: Coordinates = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          setAccuracyMeters(Math.round(pos.coords.accuracy));
          void fetchByCoords(next, radiusKm);
        },
        (err) => handleGeoError(err),
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 20000,
        },
      );

      if (startLiveWatch) {
        stopWatching();
        const id = navigator.geolocation.watchPosition(
          (pos) => {
            const next: Coordinates = {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            };
            setAccuracyMeters(Math.round(pos.coords.accuracy));
            const prev = lastFetchedCoordsRef.current;
            if (!prev || calculateDistanceKm(prev, next) >= 0.25) {
              void fetchByCoords(next, radiusKm);
            }
          },
          (err) => {
            stopWatching();
            handleGeoError(err);
          },
          {
            enableHighAccuracy: true,
            maximumAge: 10000,
            timeout: 15000,
          },
        );
        watchIdRef.current = id;
        setWatching(true);
      }
    },
    [fetchByCoords, handleGeoError, radiusKm, stopWatching],
  );

  // If browser already granted geolocation permission, auto-locate immediately on open.
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return;
    let active = true;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (active && status.state === "granted") {
          trackCurrentLocation(false);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleHospitals = useMemo(
    () => (filterMode === "emergency" ? hospitals.filter((h) => h.emergency) : hospitals),
    [filterMode, hospitals],
  );

  return (
    <>
      <PageHeading
        title={t("hospitals")}
        subtitle="Track your live location or search an area to find real nearby hospitals with directions. For emergencies, call 112."
      />

      <Section
        title="Your location"
        action={
          coords ? (
            <Status tone={watching ? "green" : "neutral"}>
              {watching ? "Live tracking on" : "Location fixed"}
            </Status>
          ) : (
            <Status tone="neutral">Waiting for location</Status>
          )
        }
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            disabled={locating || loadingList}
            onClick={() => trackCurrentLocation(true)}
          >
            {locating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LocateFixed className="h-4 w-4" />
            )}
            {locating ? "Tracking location…" : watching ? "Refresh location" : "Track my location"}
          </Button>
          {watching && (
            <Button type="button" variant="outline" onClick={stopWatching}>
              Stop live tracking
            </Button>
          )}
          {coords && (
            <Button
              type="button"
              variant="outline"
              disabled={loadingList}
              onClick={() => void fetchByCoords(coords, radiusKm)}
            >
              <RefreshCw className={`h-4 w-4 ${loadingList ? "animate-spin" : ""}`} />
              Refresh list
            </Button>
          )}
        </div>

        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            void fetchByAreaQuery(areaQuery, radiusKm);
          }}
        >
          <input
            ref={searchInputRef}
            className="care-input flex-1"
            aria-label="Search area, city, or pincode"
            placeholder="Or enter area / city / pincode (e.g. Jayanagar, Bengaluru)"
            value={areaQuery}
            onChange={(e) => setAreaQuery(e.target.value)}
          />
          <Button type="submit" variant="outline" disabled={loadingList || !areaQuery.trim()}>
            <Search className="h-4 w-4" />
            Find hospitals
          </Button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-muted-foreground mr-1">Radius:</span>
            {[5, 10, 20].map((r) => (
              <Button
                key={r}
                type="button"
                size="sm"
                variant={radiusKm === r ? "default" : "outline"}
                className="h-7 px-2.5 text-xs"
                onClick={() => {
                  setRadiusKm(r);
                  if (coords) {
                    void fetchByCoords(coords, r);
                  }
                }}
              >
                {r} km
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-muted-foreground mr-1">Show:</span>
            <Button
              type="button"
              size="sm"
              variant={filterMode === "all" ? "default" : "outline"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setFilterMode("all")}
            >
              All ({hospitals.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filterMode === "emergency" ? "default" : "outline"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setFilterMode("emergency")}
            >
              Emergency ({hospitals.filter((h) => h.emergency).length})
            </Button>
          </div>
        </div>

        {coords && (
          <p className="mt-3 text-xs text-muted-foreground">
            <strong className="text-foreground">{locationLabel || "Current coordinates"}</strong> ·{" "}
            {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
            {accuracyMeters !== null ? ` · ±${accuracyMeters} m` : ""}
            {effectiveRadiusKm > radiusKm
              ? ` · Expanded to ${effectiveRadiusKm} km for results`
              : ""}
            {lastUpdated ? ` · Updated ${lastUpdated}` : ""}
          </p>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-foreground"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <span>{errorMsg}</span>
          </div>
        )}
      </Section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_310px]">
        <Section
          title={
            loadingList
              ? "Finding nearby hospitals…"
              : `${t("hospitals")}${visibleHospitals.length > 0 ? ` (${visibleHospitals.length})` : ""}`
          }
          action={
            <a
              href="tel:112"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-destructive px-3 text-xs font-semibold text-destructive-foreground transition-colors hover:bg-destructive/90"
            >
              <Phone className="h-3.5 w-3.5" />
              Call 112
            </a>
          }
        >
          {loadingList && (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Searching real hospitals near your location…
            </div>
          )}

          {!loadingList && !coords && (
            <div className="py-8 text-center">
              <MapPin className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">
                Share your location to see hospitals near you
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Tap <strong>Track my location</strong> above, or enter your city / area / pincode.
              </p>
            </div>
          )}

          {!loadingList && coords && visibleHospitals.length === 0 && (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-foreground">
                {filterMode === "emergency"
                  ? "No hospitals tagged as Emergency within this radius."
                  : "No hospitals found in this radius."}
              </p>
              <div className="mt-3 flex justify-center gap-2">
                {filterMode === "emergency" && (
                  <Button variant="outline" size="sm" onClick={() => setFilterMode("all")}>
                    Show all facilities
                  </Button>
                )}
                {radiusKm < 20 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setRadiusKm(20);
                      void fetchByCoords(coords, 20);
                    }}
                  >
                    Expand to 20 km
                  </Button>
                )}
              </div>
            </div>
          )}

          {!loadingList &&
            visibleHospitals.map((h, idx) => {
              const isSelected = selectedId === h.id;
              return (
                <div
                  key={h.id}
                  data-testid="nearby-hospital-row"
                  data-selected={isSelected ? "true" : "false"}
                  className={`list-row rounded-lg px-2 transition-colors ${
                    isSelected ? "bg-secondary/60" : "hover:bg-secondary/30"
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`Highlight ${h.name} on map`}
                    onClick={() => setSelectedId(h.id)}
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold cursor-pointer transition-transform hover:scale-105 ${
                      h.emergency
                        ? "bg-destructive text-destructive-foreground"
                        : "bg-primary text-primary-foreground"
                    }`}
                  >
                    {idx + 1}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedId(h.id)}
                        className="truncate text-left font-semibold text-foreground hover:underline cursor-pointer"
                      >
                        {h.name}
                      </button>
                      <Status tone={h.emergency ? "red" : "neutral"}>
                        {h.emergency
                          ? "Emergency"
                          : h.category === "clinic"
                            ? "Clinic"
                            : "Hospital"}
                      </Status>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{h.address}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatDistance(h.distanceKm)} away
                      </span>
                      {h.openingHours && (
                        <span className="text-muted-foreground">{h.openingHours}</span>
                      )}
                      {h.phone && (
                        <a
                          href={`tel:${h.phone}`}
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          <Phone className="h-3 w-3" />
                          {h.phone}
                        </a>
                      )}
                    </div>
                  </div>
                  <a
                    href={h.directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    Directions
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              );
            })}
        </Section>

        <div className="space-y-4">
          {coords && visibleHospitals.length > 0 && (
            <HospitalRadarMap
              hospitals={visibleHospitals}
              selectedId={selectedId}
              onSelect={setSelectedId}
              locationLabel={locationLabel || "your location"}
            />
          )}
          <Note>
            For a medical emergency, call <strong>112</strong> immediately instead of waiting.
            Facility data comes from OpenStreetMap (distance is straight-line).
          </Note>
        </div>
      </div>
    </>
  );
}
