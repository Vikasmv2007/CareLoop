import { useState } from "react";
import { CalendarDays, ShieldCheck, Stethoscope, MapPin, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useCare } from "@/lib/careloop/store";
import {
  doctors,
  formatLocalIsoDate,
  isPastIsoDate,
  scoreMissedVisitRisk,
} from "@/lib/careloop/data";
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
          <Section title={t("doctorName")} action={<Status>{t("registeredDoctor")}</Status>}>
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
export function HospitalsView() {
  const { t } = useCare();
  return (
    <>
      <PageHeading title={t("hospitals")} subtitle={t("nearbySub")} />
      <Section title={t("hospitals")}>
        {(
          [
            ["hospital1", "address1", "emergency24"],
            ["hospital2", "address2", "emergency24"],
            ["hospital3", "address3", "outpatient"],
          ] as const
        ).map(([name, address, status]) => (
          <div className="list-row" key={name}>
            <span className="icon-tile">
              <MapPin />
            </span>
            <div>
              <h3>{t(name)}</h3>
              <p>{t(address)}</p>
            </div>
            <Status>{t(status)}</Status>
          </div>
        ))}
      </Section>
    </>
  );
}
