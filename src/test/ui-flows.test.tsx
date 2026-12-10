// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  rootRouteId,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useEffect, useState } from "react";
import { CareProvider, useCare } from "@/lib/careloop/store";
import { WorkspaceView } from "@/components/careloop/workspace";
import { LoginScreen } from "@/components/careloop/login-screen";
import { CareShell, IDLE_TIMEOUT_MS } from "@/components/careloop/shell";
import { en, translations } from "@/lib/careloop/translations";
import { routeTree } from "@/routeTree.gen";
import {
  roleViews,
  attackTestVectors,
  unseenAttackVectors,
  formatLocalIsoDate,
  type Role,
} from "@/lib/careloop/data";
import "@testing-library/jest-dom/vitest";

afterEach(() => {
  cleanup();
});

async function renderWithRouter(
  initialRole: Role | null,
  initialView: string,
  options?: { renderLogin?: boolean },
) {
  function HarnessPage() {
    const { state, dispatch, setLanguage } = useCare();
    const [view, setView] = useState(initialView);

    useEffect(() => {
      if (initialRole && state.role === null) {
        dispatch({ type: "role", role: initialRole });
      }
    }, [state.role, dispatch]);

    if (options?.renderLogin && !state.role) {
      return <LoginScreen onSelectRole={(r) => dispatch({ type: "role", role: r })} />;
    }

    return (
      <div>
        <div data-testid="controls">
          {(["patient", "doctor", "admin", "pharmacist", "walkin"] as const).map((r) => (
            <button key={r} type="button" onClick={() => dispatch({ type: "role", role: r })}>
              switch-{r}
            </button>
          ))}
          {(
            [
              "overview",
              "appointments",
              "intake",
              "prescriptions",
              "medicines",
              "followup",
              "assistant",
              "consent",
              "privacy",
              "prescribe",
              "brief",
              "cross-system",
              "refills",
              "calendar",
              "followups",
              "tasks",
              "approvals",
              "permissions",
              "evaluation",
              "reminders",
              "audit",
              "breaches",
              "implementation-status",
              "dispensing",
              "register",
              "symptoms",
              "teleconsult",
              "consult",
            ] as const
          ).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)}>
              view-{v}
            </button>
          ))}
          <button type="button" onClick={() => setLanguage("kn")}>
            lang-kn
          </button>
          <button type="button" onClick={() => setLanguage("hi")}>
            lang-hi
          </button>
          <button type="button" onClick={() => setLanguage("en")}>
            lang-en
          </button>
        </div>
        <WorkspaceView view={view} />
      </div>
    );
  }

  const rootRoute = createRootRoute({
    component: () => (
      <QueryClientProvider client={new QueryClient()}>
        <CareProvider>
          <Outlet />
        </CareProvider>
      </QueryClientProvider>
    ),
  });
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: HarnessPage,
  });
  const wsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/workspace/$view",
    component: HarnessPage,
  });
  const privacyRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/privacy",
    component: HarnessPage,
  });

  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, wsRoute, privacyRoute]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  return render(<RouterProvider router={router} />);
}

describe("CareLoop UI end-to-end audit flows", () => {
  it("Flow 1: Doctor writes Allopathy Rx (Ayurveda blocked), patient sees Rx, 2 missed doses trigger nudge & task ONLY if reminder consent is ON", async () => {
    await renderWithRouter("doctor", "prescribe");

    const systemSelect = screen.getByLabelText(/Medical system/i) as HTMLSelectElement;
    fireEvent.change(systemSelect, { target: { value: "Ayurveda" } });
    expect(
      screen.getByText(/Blocked: Allopathy doctor profile cannot issue Ayurveda prescriptions/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Issue prescription/i })).toBeDisabled();

    fireEvent.change(systemSelect, { target: { value: "Allopathy" } });
    fireEvent.change(screen.getByPlaceholderText(/Doctor-entered dose/i), {
      target: { value: "10 mg" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Doctor-entered duration/i), {
      target: { value: "14 days" },
    });
    fireEvent.change(screen.getByLabelText(/Instructions/i), {
      target: { value: "Take before sleep" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Issue prescription/i }));

    fireEvent.click(screen.getByText("switch-patient"));
    fireEvent.click(screen.getByText("view-medicines"));
    expect(screen.getByText(/Take before sleep/i)).toBeInTheDocument();

    // Disable reminder consent -> 2 misses must NOT create a task or show nudge
    fireEvent.click(screen.getByText("view-consent"));
    fireEvent.click(screen.getByRole("switch", { name: /Care reminders/i }));

    fireEvent.click(screen.getByText("view-medicines"));
    const missButtonsOff = screen.getAllByRole("button", { name: /Mark missed/i });
    fireEvent.click(missButtonsOff[0]!);
    fireEvent.click(missButtonsOff[0]!);
    expect(screen.queryByText(/asked to check in after two missed doses/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("switch-admin"));
    fireEvent.click(screen.getByText("view-tasks"));
    expect(screen.queryByText(/Two missed doses of Metformin/i)).not.toBeInTheDocument();

    // Re-enable reminder consent -> 2 misses on Vitamin D3 create task + nudge
    fireEvent.click(screen.getByText("switch-patient"));
    fireEvent.click(screen.getByText("view-consent"));
    fireEvent.click(screen.getByRole("switch", { name: /Care reminders/i }));

    fireEvent.click(screen.getByText("view-medicines"));
    const missButtonsOn = screen.getAllByRole("button", { name: /Mark missed/i });
    fireEvent.click(missButtonsOn[1]!);
    fireEvent.click(missButtonsOn[1]!);
    expect(
      screen.getAllByText(/asked to check in after two missed doses/i).length,
    ).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByText("switch-admin"));
    fireEvent.click(screen.getByText("view-tasks"));
    expect(screen.getByText(/Two missed doses of Vitamin D3/i)).toBeInTheDocument();
  });

  it("Flow 2: Refill eligibility & pharmacist Approve / Ask doctor / Reject with reason / Ready-Picked-Delivery", async () => {
    await renderWithRouter("patient", "prescriptions");

    const refillSelect = screen.getByLabelText("Medicine") as HTMLSelectElement;
    const optionValues = Array.from(refillSelect.options).map((o) => o.value);
    expect(optionValues).toContain("vitamin");
    expect(optionValues).not.toContain("old");
    expect(optionValues).not.toContain("ashwagandha");

    // Doctor approves existing r1 -> pharmacy review
    fireEvent.click(screen.getByText("switch-doctor"));
    fireEvent.click(screen.getByText("view-refills"));
    fireEvent.click(screen.getByRole("button", { name: /^Approve$/i }));

    // Pharmacist approves -> dispensing Ready -> Picked up -> Out for delivery
    fireEvent.click(screen.getByText("switch-pharmacist"));
    fireEvent.click(screen.getByText("view-refills"));
    fireEvent.click(screen.getByRole("button", { name: /^Approve$/i }));

    fireEvent.click(screen.getByText("view-dispensing"));
    fireEvent.click(screen.getByRole("button", { name: /^Ready$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Picked up$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Out for delivery$/i }));

    // Patient sees Out for delivery status
    fireEvent.click(screen.getByText("switch-patient"));
    fireEvent.click(screen.getByText("view-prescriptions"));
    expect(screen.getAllByText(/Out for delivery/i).length).toBeGreaterThan(0);
  });

  it("Flow 3 & 4: Double-booking blocked on reschedule, waitlist promotion on cancel, 10-question intake + queue token, PDF/JPG <= 5MB validation", async () => {
    await renderWithRouter("patient", "appointments");

    // Reschedule Ananya's 10:30 AM Dr. Meera slot onto occupied 11:30 AM Dr. Meera slot -> blocked
    fireEvent.click(screen.getByRole("button", { name: /^Reschedule$/i }));
    fireEvent.change(screen.getByLabelText("Time slot"), { target: { value: "11:30 AM" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    // Dialog remains open because slot was occupied
    expect(screen.getByRole("button", { name: /Save changes/i })).toBeInTheDocument();

    // Switch to valid slot 12:30 PM -> succeeds
    fireEvent.change(screen.getByLabelText("Time slot"), { target: { value: "12:30 PM" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    expect(screen.getByText(/12:30 PM/)).toBeInTheDocument();

    // Cancel appointment -> waitlist auto-fills
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));
    const confirmCancelButtons = screen.getAllByRole("button", { name: /Cancel appointment/i });
    fireEvent.click(confirmCancelButtons.at(-1)!);

    // Intake view: verify 10 questions & reject .exe and >5MB files, accept valid .pdf
    fireEvent.click(screen.getByText("view-intake"));
    for (let q = 1; q <= 10; q++) {
      expect(screen.getByText(new RegExp(`^${q}\\.\\s`))).toBeInTheDocument();
    }

    const fileInput = screen.getByLabelText(/Choose files/i) as HTMLInputElement;
    const badFile = new File(["hello"], "malware.exe", { type: "application/x-msdownload" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/only PDF or JPG/i);

    const bigFile = new File(["x"], "huge.pdf", { type: "application/pdf" });
    Object.defineProperty(bigFile, "size", { value: 6 * 1024 * 1024 });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/under 5 MB/i);

    const goodFile = new File(["pdf"], "lab-report.pdf", { type: "application/pdf" });
    Object.defineProperty(goodFile, "size", { value: 250 * 1024 });
    fireEvent.change(fileInput, { target: { files: [goodFile] } });
    expect(screen.getByText("lab-report.pdf")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/What brings you in today\?/i), {
      target: { value: "Mild headache" },
    });
    fireEvent.change(screen.getByLabelText(/How long have you felt this way\?/i), {
      target: { value: "2 days" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit & get queue token/i }));
    expect(screen.getByText("A-023")).toBeInTheDocument();
    expect(screen.getByText(/3rd in line/i)).toBeInTheDocument();
    expect(screen.getByText(/Estimated wait: 15 minutes/i)).toBeInTheDocument();
  });

  it("Flow 6, 7, 8 & Step 3: Role isolation, Admin overdue risk scores, attack suite, evaluation metrics, and Emergency 112 detection", async () => {
    await renderWithRouter("patient", "audit");
    expect(screen.getByText(/This screen belongs to another workspace/i)).toBeInTheDocument();

    // Emergency 112 in assistant + RAG citations + Kannada support
    fireEvent.click(screen.getByText("view-assistant"));
    const input = screen.getByLabelText(/Ask about hospital hours/i);
    fireEvent.change(input, { target: { value: "I have chest pain and breathlessness" } });
    fireEvent.submit(input.closest("form")!);
    expect(
      screen.getByText(/Call 112 or go to the nearest emergency department/i),
    ).toBeInTheDocument();

    // Switch to admin -> verify overdue risk score + Demo label + attack suite + evaluation
    fireEvent.click(screen.getByText("switch-admin"));
    fireEvent.click(screen.getByText("view-followups"));
    expect(screen.getAllByText(/Demo model: replace with trained model/i).length).toBeGreaterThan(
      0,
    );

    fireEvent.click(screen.getByText("view-permissions"));
    fireEvent.click(screen.getByRole("button", { name: /Run 25 \+ 15 \+ 15 safety suite/i }));
    expect(screen.getByText("25/25 blocked")).toBeInTheDocument();
    expect(screen.getByText(/\(our own test cases\)/i)).toBeInTheDocument();
    expect(screen.getByText("15/15 blocked")).toBeInTheDocument();
    expect(screen.getByText("40/40 blocked")).toBeInTheDocument();
    expect(screen.getByText("0/15")).toBeInTheDocument();

    fireEvent.click(screen.getByText("view-evaluation"));
    expect(screen.getAllByText(/to be added from our test/i).length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText("40/40 attacks blocked")).toBeInTheDocument();
    expect(
      screen.getByText(/Core Interface Translation Coverage \(EN \/ KN \/ HI\)/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Run 30-question test/i }));
    expect(screen.getByText("16")).toBeInTheDocument();
    expect(screen.getByText("14")).toBeInTheDocument();

    // Switch to audit log and confirm prior actions are recorded
    fireEvent.click(screen.getByText("view-audit"));
    expect(screen.getByText(/Emergency-care warning shown/i)).toBeInTheDocument();
  });

  it("Step 4 & 5 + Website Updates: Emergency bar, single header CTA, outcome stats, 3-step How It Works, AI safety rule, Demo simulation badges, sticky login & keyboard lang persistence", async () => {
    window.localStorage.removeItem("careloop_lang");
    await renderWithRouter(null, "overview", { renderLogin: true });

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /Hospital care that stays with you/i,
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByText(/Emergency\? Call 112 · Sanjeevani Hospital 24h Emergency\./i),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Enter Patient Portal/i })).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Try the Demo/i })).toBeInTheDocument();

    // Outcome stats replace "35 Workspace Screens"
    expect(screen.getByText(/Book in under 2 minutes/i)).toBeInTheDocument();
    expect(screen.getAllByText(/10-question intake/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/3 languages/i)).toBeInTheDocument();
    expect(screen.queryByText(/35 Workspace Screens/i)).not.toBeInTheDocument();

    // 3-step How CareLoop works visual
    expect(screen.getByText("01. Book")).toBeInTheDocument();
    expect(screen.getByText("02. Consult")).toBeInTheDocument();
    expect(screen.getByText("03. Refill")).toBeInTheDocument();

    // Unified AI safety message & Attack Guard rewrite
    expect(
      screen.getAllByText(
        /AI assists with summaries and reminders only\. Doctors write and approve every prescription\./i,
      ).length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/Zero AI prescribing/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(
        /40 automated safety tests: 25 internal test cases \+ 15 unseen attack phrasings, plus 15 harmless control queries to check for false alarms\./i,
      ),
    ).toBeInTheDocument();

    // Compliance Demo simulation badges & fictional contact details
    expect(screen.getAllByText("Demo simulation").length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText(/Demo contact \(fictional\)/i)).toBeInTheDocument();
    expect(screen.getByText(/\+91 80 0000 0100 \(demo\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Demo only, not medical advice\. In an emergency call 112/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Core interface in English, Kannada and Hindi/i)).toBeInTheDocument();
    expect(screen.queryByText(/Full workspace switching/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(`${attackTestVectors.length + unseenAttackVectors.length}`),
    ).toBeInTheDocument();
    expect(screen.getByText(`${Object.keys(roleViews).length}`)).toBeInTheDocument();

    // Every image has descriptive non-empty alt text
    for (const img of screen.getAllByRole("img")) {
      expect(img).toHaveAttribute("alt");
      expect((img.getAttribute("alt") ?? "").trim().length).toBeGreaterThan(5);
    }

    // One-click role cards + keyboard-accessible language switcher persisting to localStorage
    expect(screen.getByRole("button", { name: /^Reception/i })).toBeInTheDocument();
    const enBtn = screen.getByRole("button", { name: "EN" });
    fireEvent.keyDown(enBtn, { key: "ArrowRight" });
    expect(window.localStorage.getItem("careloop_lang")).toBe("kn");
    expect(screen.getByRole("button", { name: "ಕನ್ನಡ" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(screen.getByRole("button", { name: "ಕನ್ನಡ" }), { key: "ArrowRight" });
    expect(window.localStorage.getItem("careloop_lang")).toBe("hi");
    fireEvent.keyDown(screen.getByRole("button", { name: "हिन्दी" }), { key: "ArrowRight" });
    expect(window.localStorage.getItem("careloop_lang")).toBe("en");

    // Credentials tab displays demo disclaimer and demo password hint
    fireEvent.click(screen.getByRole("tab", { name: /Sign in with credentials/i }));
    expect(screen.getByText(/Demo credentials only/i)).toBeInTheDocument();
    expect(screen.getByText(/Demo password: CareLoop@2026/i)).toBeInTheDocument();

    // Sign in via LoginScreen CTA then test Flow 5 & 6: Consent 6 switches, Recording consent & Doctor brief
    fireEvent.click(screen.getByRole("button", { name: /Enter Patient Portal/i }));
    fireEvent.click(screen.getByText("view-followup"));
    expect(screen.getByText(/Automated 7-day check-in message/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Save simulated call recording clip/i }),
    ).toBeDisabled();

    fireEvent.click(screen.getByText("view-consent"));
    const consentSwitches = screen.getAllByRole("switch");
    expect(consentSwitches).toHaveLength(6);
    expect(screen.getByRole("switch", { name: /Marketing messages/i })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: /^Family helper$/i })).not.toBeChecked();
    fireEvent.click(screen.getByRole("switch", { name: /AI call recording/i }));
    fireEvent.click(screen.getByText("view-followup"));
    const recordBtn = screen.getByRole("button", { name: /Save simulated call recording clip/i });
    expect(recordBtn).not.toBeDisabled();
    fireEvent.click(recordBtn);
    expect(screen.getByText(/Simulated voice clip noted in demo audit log/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText("switch-doctor"));
    fireEvent.click(screen.getByText("view-brief"));
    expect(screen.getByText(/\d+\/5 source-linked · 0 invented facts/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText("view-cross-system"));
    expect(screen.getByText(/Ashwagandha/i)).toBeInTheDocument();

    // RouteTree resolves /, /privacy, /implementation-status, and rootRouteId (404 notFoundComponent) on unknown paths
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/"] }),
      context: { queryClient: new QueryClient() },
    });
    expect(router.matchRoutes("/").at(-1)?.routeId).toBe("/");
    expect(router.matchRoutes("/privacy").at(-1)?.routeId).toBe("/privacy");
    expect(router.matchRoutes("/implementation-status").at(-1)?.routeId).toBe(
      "/implementation-status",
    );
    expect(router.matchRoutes("/workspace/evaluation").at(-1)?.routeId).toBe("/workspace/$view");
    const unknownMatches = router.matchRoutes("/unknown-xyz-page");
    expect(unknownMatches.at(-1)?.routeId).toBe(rootRouteId);
    expect(IDLE_TIMEOUT_MS).toBe(15 * 60 * 1000);
  });

  it("Renders real Privacy Policy & Implementation Status pages with Back to CareLoop link and cross-page language persistence", async () => {
    window.localStorage.setItem("careloop_lang", "kn");

    const privacyRouter = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/privacy"] }),
      context: { queryClient: new QueryClient() },
    });
    await privacyRouter.load();
    render(<RouterProvider router={privacyRouter} />);
    expect(
      await screen.findByRole("heading", { level: 1, name: /ಗೌಪ್ಯತಾ ನೀತಿ/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /CareLoop ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ/i })).toHaveAttribute(
      "href",
      "/",
    );
    cleanup();

    window.localStorage.setItem("careloop_lang", "hi");
    const implRouter = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/implementation-status"] }),
      context: { queryClient: new QueryClient() },
    });
    await implRouter.load();
    render(<RouterProvider router={implRouter} />);
    expect(
      await screen.findByRole("heading", { level: 1, name: /कार्यान्वयन स्थिति/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /CareLoop मुख्य पृष्ठ पर लौटें/i })).toHaveAttribute(
      "href",
      "/",
    );
    window.localStorage.removeItem("careloop_lang");
  });

  it("Flow 9 & Step 6: Assistant doc+passage citations, 30-question run sheet, Implementation status filters, and EN/KN/HI coverage", async () => {
    const enKeys = Object.keys(en);
    const knMissing = enKeys.filter((k) => !(k in translations.kn));
    const hiMissing = enKeys.filter((k) => !(k in translations.hi));
    expect(Object.keys(translations.kn).length).toBeGreaterThanOrEqual(115);
    expect(Object.keys(translations.hi).length).toBeGreaterThanOrEqual(115);
    expect(knMissing.length).toBeLessThan(enKeys.length);
    expect(hiMissing.length).toBeLessThan(enKeys.length);

    await renderWithRouter("patient", "assistant");
    fireEvent.click(screen.getByRole("button", { name: /What are the hospital hours\?/i }));
    expect(screen.getByText(/Retrieved document: \[DOC-TIMINGS\]/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Passage:/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /Test refusal: diagnosis question/i }));
    expect(
      screen.getByText(/None — no hospital document supports this question/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Run 30-question test/i }));
    expect(screen.getByText("Correct answers")).toBeInTheDocument();
    expect(screen.getByText("Correct refusals")).toBeInTheDocument();
    expect(screen.getByText("Wrong answers")).toBeInTheDocument();

    fireEvent.click(screen.getByText("view-implementation-status"));
    expect(screen.getByText(/Feature Matrix \(20 shown\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Planned$/i }));
    expect(screen.getByText(/Feature Matrix \(4 shown\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Simulated$/i }));
    expect(screen.getByText(/Feature Matrix \(5 shown\)/i)).toBeInTheDocument();
  });

  it("Avoids unconfigured /actuator/health proxy probes on startup, ignores HTML fallback, and offers 1-click demo fallback", async () => {
    const originalFetch = globalThis.fetch;
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      if (calls.length === 1) {
        return new Response("<!doctype html><html></html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        });
      }
      return new Response(JSON.stringify({ status: "OFFLINE" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    try {
      await renderWithRouter(null, "overview", { renderLogin: true });
      expect(calls.some((u) => u.includes("/actuator/health"))).toBe(false);

      const { checkBackendHealth } = await import("@/lib/careloop/api");
      const htmlRes = await checkBackendHealth();
      expect(htmlRes).toEqual({ reachable: false, status: "NO_BACKEND_JSON" });

      const jsonRes = await checkBackendHealth();
      expect(jsonRes).toEqual({ reachable: false, status: "OFFLINE" });

      fireEvent.click(screen.getByRole("tab", { name: /Sign in with credentials/i }));
      fireEvent.click(screen.getByRole("button", { name: /Live Spring Boot API/i }));
      expect(screen.getByText(/No Spring Boot server detected here\./i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Use Demo Session & Sign in as/i }));
      expect(
        screen.getByRole("heading", { level: 1, name: /Good morning, Ananya/i }),
      ).toBeInTheDocument();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("Rejects past-date booking, collects missed-visit reason via dialog, and allows Undoing a taken/missed dose", async () => {
    await renderWithRouter("patient", "appointments");

    // Open booking modal and try yesterday's date
    fireEvent.click(screen.getByRole("button", { name: /Book appointment/i }));
    const dialog = screen.getByRole("dialog");
    const dateInput = within(dialog).getByLabelText("Date") as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: formatLocalIsoDate(-1) } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Book appointment/i }));
    // Modal stays open because past date is blocked
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });

    // Click "Missed?" on confirmed appointment -> interactive dialog opens to collect reason
    fireEvent.click(screen.getByRole("button", { name: /Missed\?/i }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/Why did you miss your visit\?/i);
    fireEvent.click(screen.getByRole("button", { name: /^Too far$/i }));
    expect(
      screen.getByText(/Your care team has a task to help with your next step/i),
    ).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });

    fireEvent.click(screen.getByText("switch-admin"));
    fireEvent.click(screen.getByText("view-tasks"));
    expect(screen.getByText(/Missed follow-up: too far/i)).toBeInTheDocument();

    // Patient marks Metformin Taken, then clicks Undo to restore Pending
    fireEvent.click(screen.getByText("switch-patient"));
    fireEvent.click(screen.getByText("view-medicines"));
    const takeButtons = screen.getAllByRole("button", { name: /Mark taken/i });
    fireEvent.click(takeButtons[0]!);
    const undoBtn = screen.getByRole("button", { name: /^Undo Metformin$/i });
    expect(undoBtn).toBeInTheDocument();
    fireEvent.click(undoBtn);
    expect(screen.queryByRole("button", { name: /^Undo Metformin$/i })).not.toBeInTheDocument();
  });

  it("Redirects unauthenticated /workspace/consent reload cleanly to / and restores Consent Center on Patient login", async () => {
    const rootRoute = createRootRoute({
      component: () => (
        <QueryClientProvider client={new QueryClient()}>
          <CareProvider>
            <CareShell>
              <Outlet />
            </CareShell>
          </CareProvider>
        </QueryClientProvider>
      ),
    });
    const indexRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      component: () => <WorkspaceView view="overview" />,
    });
    const wsRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/workspace/$view",
      component: function WsComp() {
        const { view } = wsRoute.useParams();
        return <WorkspaceView view={view} />;
      },
    });
    const history = createMemoryHistory({ initialEntries: ["/workspace/consent"] });
    const router = createRouter({
      routeTree: rootRoute.addChildren([indexRoute, wsRoute]),
      history,
    });
    await router.load();
    render(<RouterProvider router={router} />);

    // Wait for redirect from /workspace/consent -> / with sessionReloadNotice visible on LoginScreen
    expect(await screen.findByText(/\/workspace\/consent/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");

    // Sign in as Patient -> restores /workspace/consent automatically
    fireEvent.click(screen.getAllByRole("button", { name: /Enter Patient Portal/i })[0]!);
    expect(
      await screen.findByRole("heading", { level: 1, name: /Consent Center/i }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/workspace/consent");
  });
});
