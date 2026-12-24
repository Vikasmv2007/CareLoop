import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CareProvider, useCare } from "@/lib/careloop/store";
import { careReducer, initialState, buildFhirBundle } from "@/lib/careloop/data";
import {
  AuditView,
  BreachesView,
  CalendarView,
  OverdueView,
  TasksView,
} from "@/components/careloop/admin-views";
import { EvaluationView } from "@/components/careloop/evaluation-view";
import { Toaster } from "@/components/ui/sonner";
import { useEffect, useRef, useState } from "react";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";

function renderInTestRouter(
  ui: React.ReactElement,
  initialRole: "admin" | "patient" | "doctor" = "admin",
) {
  function Harness() {
    const { dispatch, state } = useCare();
    const initialized = useRef(false);
    useEffect(() => {
      if (initialized.current) return;
      initialized.current = true;
      dispatch({ type: "resetDemo" });
      dispatch({ type: "role", role: initialRole });
    }, [dispatch]);
    if (state.role !== initialRole) return null;
    return (
      <>
        {ui}
        <Toaster />
      </>
    );
  }
  const rootRoute = createRootRoute({
    component: () => (
      <CareProvider>
        <Harness />
      </CareProvider>
    ),
  });
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => null,
  });
  const implRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/implementation-status",
    component: () => null,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, implRoute]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return render(<RouterProvider router={router} />);
}

describe("CareLoop browser follow-up verification", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  function readBlobText(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error ?? new Error("Failed to read blob"));
      reader.readAsText(blob);
    });
  }

  it("1. Downloads a valid FHIR R4 Bundle via DOM-attached anchor and logs audit entry", async () => {
    const capturedBlobs: Blob[] = [];
    let clickedAnchor: { download: string; href: string; attachedDuringClick: boolean } | null =
      null;
    const scheduledRevokes: (() => void)[] = [];

    URL.createObjectURL = vi.fn((blob: Blob) => {
      capturedBlobs.push(blob);
      return "blob:careloop-test-fhir";
    });
    URL.revokeObjectURL = vi.fn();
    const realSetTimeout = window.setTimeout.bind(window);
    vi.spyOn(window, "setTimeout").mockImplementation(((
      cb: TimerHandler,
      ms?: number,
      ...args: unknown[]
    ) => {
      if (ms === 1500 && typeof cb === "function") {
        scheduledRevokes.push(() => cb(...args));
        return 0 as unknown as ReturnType<typeof setTimeout>;
      }
      return realSetTimeout(cb, ms, ...args);
    }) as typeof window.setTimeout);

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clickedAnchor = {
        download: this.download,
        href: this.href,
        attachedDuringClick: document.body.contains(this),
      };
    });

    renderInTestRouter(<AuditView />, "admin");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Download FHIR R4 Bundle/i })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: /Download FHIR R4 Bundle/i }));

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(clickedAnchor).toEqual({
      download: "careloop-admin-fhir-sample.json",
      href: "blob:careloop-test-fhir",
      attachedDuringClick: true,
    });
    // Must NOT revoke synchronously during click
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();

    const parsed = JSON.parse(await readBlobText(capturedBlobs[0]!)) as ReturnType<
      typeof buildFhirBundle
    >;
    expect(parsed.resourceType).toBe("Bundle");
    expect(parsed.type).toBe("collection");
    expect(parsed.id).toBeTruthy();
    expect(parsed.timestamp).toBeTruthy();
    expect(parsed.meta.profile[0]).toContain("DocumentBundle");
    expect(parsed.entry.every((e) => e.fullUrl.startsWith("urn:careloop:"))).toBe(true);
    expect(parsed.entry.some((e) => e.resource.resourceType === "Patient")).toBe(true);
    expect(parsed.entry.some((e) => e.resource.resourceType === "MedicationRequest")).toBe(true);
    expect(parsed.entry.some((e) => e.resource.resourceType === "Appointment")).toBe(true);
    expect(parsed.entry.some((e) => e.resource.resourceType === "Consent")).toBe(true);

    expect(
      screen.getAllByText(/Downloaded careloop-admin-fhir-sample\.json/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Admin exported ABDM FHIR R4 sample bundle/i)).toBeInTheDocument();

    // Deferred revoke runs after the browser initiates the download
    expect(scheduledRevokes).toHaveLength(1);
    scheduledRevokes[0]!();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:careloop-test-fhir");
  });

  it("2. Audits simulated breach recording and reporting with title, role, and timestamp", async () => {
    function Switcher() {
      const [tab, setTab] = useState<"breaches" | "audit">("breaches");
      return (
        <div>
          <button type="button" onClick={() => setTab("breaches")}>
            tab-breaches
          </button>
          <button type="button" onClick={() => setTab("audit")}>
            tab-audit
          </button>
          {tab === "breaches" ? <BreachesView /> : <AuditView />}
        </div>
      );
    }

    renderInTestRouter(<Switcher />, "admin");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Record demo incident/i })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: /Record demo incident/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Mark reported/i }));

    fireEvent.click(screen.getByText("tab-audit"));
    expect(
      await screen.findByText(/Demo breach recorded with 72-hour reporting deadline/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Demo breach marked reported/i)).toBeInTheDocument();
  });

  it("4. Exports valid JSON from EvaluationView with visible confirmation status", async () => {
    const capturedBlobs: Blob[] = [];
    let downloadedName = "";
    URL.createObjectURL = vi.fn((blob: Blob) => {
      capturedBlobs.push(blob);
      return "blob:careloop-eval-json";
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadedName = this.download;
    });

    renderInTestRouter(<EvaluationView />, "admin");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Export JSON/i })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: /Export JSON/i }));
    expect(downloadedName).toBe("careloop-live-evaluation-report.json");
    const json = JSON.parse(await readBlobText(capturedBlobs[0]!)) as Record<string, unknown>;
    expect(json["summary"]).toBeTruthy();
    expect(json["riskModel"]).toBeTruthy();
    expect(json["ragAssistant"]).toBeTruthy();
    expect(
      screen.getAllByText(/Exported careloop-live-evaluation-report\.json/i).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("5. Verifies Missed and Cancel appointment actions including waitlist promotion & audit entries", () => {
    const start = { ...structuredClone(initialState), role: "admin" as const };
    const firstAppt = start.appointments[0]!;
    const firstWaitlisted = start.waitlist[0]!;

    const missed = careReducer(start, { type: "missAppointment", id: firstAppt.id });
    expect(missed.appointments.find((a) => a.id === firstAppt.id)?.status).toBe("missed");
    expect(missed.followup).toBe("missed");
    expect(missed.audit[0]?.action).toMatch(/marked missed/i);

    const cancelled = careReducer(start, { type: "cancel", id: firstAppt.id });
    expect(cancelled.appointments.find((a) => a.id === firstAppt.id)?.status).toBe("cancelled");
    expect(
      cancelled.appointments.some(
        (a) =>
          a.patient === firstWaitlisted &&
          a.date === firstAppt.date &&
          a.slot === firstAppt.slot &&
          a.status === "confirmed",
      ),
    ).toBe(true);
    expect(cancelled.waitlist).toHaveLength(start.waitlist.length - 1);
    expect(cancelled.audit[0]?.action).toContain(firstAppt.patient);
    expect(cancelled.audit[0]?.action).toContain(firstWaitlisted);

    // Double-cancel is a no-op (no extra waitlist promotion or duplicate audit)
    const doubleCancelled = careReducer(cancelled, { type: "cancel", id: firstAppt.id });
    expect(doubleCancelled).toBe(cancelled);
  });

  it("6. Verifies TasksView Mark complete/Reopen and OverdueView Called/Rescheduled", async () => {
    const initialOpen = initialState.tasks.filter((t) => t.status === "open").length;
    renderInTestRouter(<TasksView />, "admin");
    await waitFor(() => expect(screen.getByText(`${initialOpen} open`)).toBeInTheDocument());

    fireEvent.click(screen.getAllByRole("button", { name: /Mark complete/i })[0]!);
    expect(await screen.findByText(`${initialOpen - 1} open`)).toBeInTheDocument();
    expect(screen.getByText("1 completed")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Reopen/i }));
    expect(await screen.findByText(`${initialOpen} open`)).toBeInTheDocument();
    expect(screen.getByText("0 completed")).toBeInTheDocument();
  });

  it("6b. Verifies OverdueView Called toggle (no duplicate count) and Rescheduled disables repeat", async () => {
    renderInTestRouter(<OverdueView />, "admin");
    await waitFor(() => expect(screen.getByText(/0 called/i)).toBeInTheDocument());

    const calledBtn = screen.getByRole("button", { name: /^Called$/i });
    fireEvent.click(calledBtn);
    expect(await screen.findByText(/1 called/i)).toBeInTheDocument();

    // Toggling off clears cleanly without duplicate counting
    fireEvent.click(screen.getByRole("button", { name: /Called/i }));
    expect(await screen.findByText(/0 called/i)).toBeInTheDocument();

    const rescheduleBtn = screen.getByRole("button", { name: /^Rescheduled$/i });
    fireEvent.click(rescheduleBtn);
    expect(await screen.findByText(/1 rescheduled/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Rescheduled ✓/i })).toBeDisabled();
  });

  it("5b. Renders CalendarView without error for disposable appointment testing", async () => {
    renderInTestRouter(<CalendarView />, "admin");
    await waitFor(() => expect(screen.getByText(/^Waitlist$/i)).toBeInTheDocument());
    expect(screen.getAllByRole("button", { name: /Cancel/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /Missed/i }).length).toBeGreaterThan(0);
  });
});
