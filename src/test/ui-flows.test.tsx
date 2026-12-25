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
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useEffect, useState } from "react";
import { CareProvider, useCare } from "@/lib/careloop/store";
import { ThemeProvider } from "@/lib/careloop/theme";
import { WorkspaceView } from "@/components/careloop/workspace";
import { LoginScreen } from "@/components/careloop/login-screen";
import { CareShell, IDLE_TIMEOUT_MS } from "@/components/careloop/shell";
import { en, translations } from "@/lib/careloop/translations";
import { routeTree } from "@/routeTree.gen";
import {
  roleViews,
  attackTestVectors,
  unseenAttackVectors,
  harmlessMessages,
  formatLocalIsoDate,
  type Role,
} from "@/lib/careloop/data";
import "@testing-library/jest-dom/vitest";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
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
              "billing",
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
        <ThemeProvider>
          <CareProvider>
            <Outlet />
          </CareProvider>
        </ThemeProvider>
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

    // Reschedule Ananya's 10:30 AM Dr. Meera slot: occupied 11:30 AM option is marked Booked & disabled, and blocked if submitted
    fireEvent.click(screen.getByRole("button", { name: /^Reschedule$/i }));
    const occupiedOpt = screen.getByRole("option", { name: /11:30 AM/i });
    expect(occupiedOpt).toBeDisabled();
    expect(occupiedOpt).toHaveTextContent(/Booked/i);

    // Switch to valid slot 12:30 PM -> succeeds
    fireEvent.change(screen.getByLabelText("Time slot"), { target: { value: "12:30 PM" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    expect(screen.getByText(/12:30 PM/)).toBeInTheDocument();

    // Cancel appointment -> waitlist auto-fills
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));
    const confirmCancelButtons = screen.getAllByRole("button", { name: /Cancel appointment/i });
    fireEvent.click(confirmCancelButtons.at(-1)!);

    // Intake view: verify 10 questions & reject .exe, .png, spoofed header and >5MB files, accept valid %PDF-1.4 & allow removing
    fireEvent.click(screen.getByText("view-intake"));
    for (let q = 1; q <= 10; q++) {
      expect(screen.getByText(new RegExp(`^${q}\\.\\s`))).toBeInTheDocument();
    }

    const fileInput = screen.getByLabelText(/Choose files/i) as HTMLInputElement;
    const badFile = new File(["hello"], "malware.exe", { type: "application/x-msdownload" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/only PDF or JPG/i);

    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "scan.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/only PDF or JPG/i);

    const spoofedPdf = new File(["MZ\x90\x00spoof"], "fake.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [spoofedPdf] } });
    expect(await screen.findByText(/only PDF or JPG/i)).toBeInTheDocument();

    const corruptedPdf = new File(["CORRUPTED_BYTES"], "broken.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [corruptedPdf] } });
    expect(await screen.findByText(/invalid or corrupted PDF\/JPG/i)).toBeInTheDocument();

    const bigFile = new File(["%PDF-1.4\n"], "huge.pdf", { type: "application/pdf" });
    Object.defineProperty(bigFile, "size", { value: 6 * 1024 * 1024 });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/under 5 MB/i);

    const goodFile = new File(["%PDF-1.4\n1 0 obj\n"], "lab-report.pdf", {
      type: "application/pdf",
    });
    Object.defineProperty(goodFile, "size", { value: 250 * 1024 });
    fireEvent.change(fileInput, { target: { files: [goodFile] } });
    expect(await screen.findByText("lab-report.pdf")).toBeInTheDocument();

    // Verify uploaded report can be removed and re-attached cleanly
    fireEvent.click(screen.getByRole("button", { name: /Remove file lab-report\.pdf/i }));
    expect(screen.queryByText("lab-report.pdf")).not.toBeInTheDocument();
    fireEvent.change(fileInput, { target: { files: [goodFile] } });
    expect(await screen.findByText("lab-report.pdf")).toBeInTheDocument();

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
    expect(screen.getByText("Run #1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Re-run live suite/i }));
    expect(screen.getByText("Run #2")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/checks passed .* in \d+ ms/i);
    fireEvent.click(screen.getByRole("button", { name: /Run 30-question test/i }));
    expect(screen.getByText(/Sheet run #3/i)).toBeInTheDocument();
    expect(screen.getByText("16")).toBeInTheDocument();
    expect(screen.getByText("14")).toBeInTheDocument();

    // Switch to audit log and confirm prior actions are recorded
    fireEvent.click(screen.getByText("view-audit"));
    expect(screen.getByText(/Emergency-care warning shown/i)).toBeInTheDocument();
  });

  it(
    "Step 4 & 5 + Website Updates: Emergency bar, single header CTA, outcome stats, 3-step How It Works, AI safety rule, Demo simulation badges, sticky login & keyboard lang persistence",
    { timeout: 15000 },
    async () => {
      window.localStorage.removeItem("careloop_lang");
      await renderWithRouter(null, "overview", { renderLogin: true });

      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        /Hospital care that stays with you/i,
      );
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(
        screen.getByText(/Emergency\? Call 112 · 24h Hospital Emergency\./i),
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

      // Unified AI safety message appears ONLY in hero and footer (exactly 2 times)
      expect(
        screen.getAllByText(
          /AI assists with summaries and reminders only\. Doctors write and approve every prescription\./i,
        ),
      ).toHaveLength(2);
      expect(screen.queryByText(/Zero AI prescribing/i)).not.toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: /^6-Switch Consent Center$/i }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/6 · 6-Switch Consent Center/i)).not.toBeInTheDocument();
      expect(
        screen.getByText(
          /55 safety checks: 40 attack tests \(25 internal \+ 15 unseen\) and 15 harmless controls\./i,
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(/40 automated safety tests/i)).not.toBeInTheDocument();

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
        screen.getByText(
          `${attackTestVectors.length + unseenAttackVectors.length + harmlessMessages.length}`,
        ),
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

      // Credentials tab removes fictional demo account hints & prefilled emails and enforces strong credentials
      fireEvent.click(screen.getByRole("tab", { name: /Sign in with credentials/i }));
      expect(screen.queryByText(/Demo credentials only/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/No backend passwords are stored/i)).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue(/ananya\.sharma@careloop\.demo/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Password123!/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/CareLoop@2026/i)).not.toBeInTheDocument();
      const emailField = screen.getByPlaceholderText(/Enter your email ID/i) as HTMLInputElement;
      expect(emailField.value).toBe("");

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

      // Open Edit brief -> empty text blocked -> edit & click Accept brief -> closes editor, keeps updated text, shows accepted status
      fireEvent.click(screen.getByRole("button", { name: /^Edit brief$/i }));
      const briefInput = screen.getByLabelText(/Edit brief/i) as HTMLTextAreaElement;
      fireEvent.change(briefInput, { target: { value: "   " } });
      fireEvent.click(screen.getByRole("button", { name: /^Accept brief$/i }));
      expect(screen.getByText(/Brief text cannot be empty/i)).toBeInTheDocument();

      fireEvent.change(briefInput, {
        target: { value: "Updated doctor brief: review glucose log and sleep." },
      });
      fireEvent.click(screen.getByRole("button", { name: /^Accept brief$/i }));
      expect(screen.queryByLabelText(/Edit brief/i)).not.toBeInTheDocument();
      expect(
        screen.getByText("Updated doctor brief: review glucose log and sleep."),
      ).toBeInTheDocument();
      expect(screen.getByText(/Doctor brief accepted and recorded\./i)).toBeInTheDocument();
      expect(screen.getAllByText("accepted").length).toBeGreaterThanOrEqual(1);

      fireEvent.click(screen.getByRole("button", { name: /^Reject brief$/i }));
      expect(screen.getByText(/Doctor brief rejected and logged\./i)).toBeInTheDocument();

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
    },
  );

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
    expect(screen.getByText(/Feature Matrix \(21 shown\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Planned$/i }));
    expect(screen.getByText(/Feature Matrix \(3 shown\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Simulated$/i }));
    expect(screen.getByText(/Feature Matrix \(4 shown\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Real$/i }));
    expect(screen.getByText(/Feature Matrix \(14 shown\)/i)).toBeInTheDocument();
    expect(screen.getByText(/PDF\/Photo Prescription Extractor/i)).toBeInTheDocument();
  });

  it("Avoids unconfigured /actuator/health proxy probes on startup, ignores HTML fallback, and hides offline backend clutter", async () => {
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
      expect(
        screen.queryByRole("button", { name: /Live Spring Boot API/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/Backend offline/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/No Spring Boot server detected here\./i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Demo credentials only/i)).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue(/ananya\.sharma@careloop\.demo/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Password123!/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Seed pw:/i)).not.toBeInTheDocument();

      // Patient & Walk-in expect Email ID; Doctor, Reception & Pharmacist expect Hospital ID
      expect(screen.getByPlaceholderText(/Enter your email ID/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /^Doctor$/i }));
      expect(screen.getByPlaceholderText(/Enter your hospital ID/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /^Reception$/i }));
      expect(screen.getByPlaceholderText(/Enter your hospital ID/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /^Pharmacist$/i }));
      expect(screen.getByPlaceholderText(/Enter your hospital ID/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /^Walk-in$/i }));
      expect(screen.getByPlaceholderText(/Enter your email ID/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /^Patient$/i }));
      const emailInput = screen.getByPlaceholderText(/Enter your email ID/i) as HTMLInputElement;
      const pwInput = screen.getByPlaceholderText(/Strong password/i) as HTMLInputElement;
      const signInBtn = screen.getByRole("button", { name: /Sign in to workspace/i });

      // Reject invalid email, weak password, repeated runs, and common passwords
      fireEvent.change(emailInput, { target: { value: "invalid-email" } });
      fireEvent.change(pwInput, { target: { value: "123456" } });
      fireEvent.click(signInBtn);
      expect(screen.getByRole("alert")).toHaveTextContent(/valid email ID/i);

      fireEvent.change(emailInput, { target: { value: "patient.care@example.com" } });
      fireEvent.change(pwInput, { target: { value: "CareLoop@2026" } });
      fireEvent.click(signInBtn);
      expect(screen.getByRole("alert")).toHaveTextContent(/unique strong password/i);

      fireEvent.change(pwInput, { target: { value: "AAAbbb111!!!" } });
      fireEvent.click(signInBtn);
      expect(screen.getByRole("alert")).toHaveTextContent(/repeated characters/i);

      // Valid strong credential signs in cleanly
      fireEvent.change(pwInput, { target: { value: "Kaveri!Health#92" } });
      fireEvent.click(signInBtn);
      await waitFor(() => {
        expect(screen.getByRole("heading", { level: 1, name: "Patient Care" })).toBeInTheDocument();
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  }, 20000);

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

  it("Preserves inner workspace URL on unauthenticated load, restores role & workspace across reload, handles 404, and clears session on logout", async () => {
    const createTestRouter = (initialPath: string) => {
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
      return createRouter({
        routeTree: rootRoute.addChildren([indexRoute, wsRoute]),
        history: createMemoryHistory({ initialEntries: [initialPath] }),
      });
    };

    // 1) Unauthenticated /workspace/consent preserves URL and shows LoginScreen
    const unauthRouter = createTestRouter("/workspace/consent");
    await unauthRouter.load();
    render(<RouterProvider router={unauthRouter} />);
    expect(unauthRouter.state.location.pathname).toBe("/workspace/consent");
    fireEvent.click(screen.getAllByRole("button", { name: /Enter Patient Portal/i })[0]!);
    expect(
      await screen.findByRole("heading", { level: 1, name: /Consent Center/i }),
    ).toBeInTheDocument();
    expect(unauthRouter.state.location.pathname).toBe("/workspace/consent");
    expect(window.localStorage.getItem("careloop_demo_role")).toBe("patient");
    cleanup();

    // 2) Simulated browser refresh on /workspace/appointments, /workspace/intake, /workspace/overview
    for (const [path, heading] of [
      ["/workspace/appointments", /Appointments/i],
      ["/workspace/intake", /Pre-Visit Intake/i],
      ["/workspace/overview", /Good morning, Ananya/i],
    ] as const) {
      const r = createTestRouter(path);
      await r.load();
      render(<RouterProvider router={r} />);
      expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
      expect(r.state.location.pathname).toBe(path);
      cleanup();
    }

    // 3) Simulated browser refresh on /workspace/patients as Doctor
    window.localStorage.setItem("careloop_demo_role", "doctor");
    const docRouter = createTestRouter("/workspace/patients");
    await docRouter.load();
    render(<RouterProvider router={docRouter} />);
    expect(
      await screen.findByRole("heading", { level: 1, name: /Patient list/i }),
    ).toBeInTheDocument();
    expect(docRouter.state.location.pathname).toBe("/workspace/patients");

    // 4) Logout clears session from localStorage and returns to LoginScreen
    fireEvent.click(screen.getByRole("button", { name: /Leave demo/i }));
    expect(window.localStorage.getItem("careloop_demo_role")).toBeNull();
    expect(await screen.findByRole("button", { name: /Try the Demo/i })).toBeInTheDocument();
    cleanup();

    // 5) Invalid workspace route shows dedicated 404 message
    window.localStorage.setItem("careloop_demo_role", "patient");
    const badRouter = createTestRouter("/workspace/nonexistent-route-404");
    await badRouter.load();
    render(<RouterProvider router={badRouter} />);
    expect(
      await screen.findByRole("heading", { level: 1, name: /Workspace page not found/i }),
    ).toBeInTheDocument();
  });

  it("Persists consent toggles & history across reload, shows confirmation and error alerts, validates Intake fields with focus management & CareErrorBoundary", async () => {
    // Part A: Consent persistence + save confirmation + aria-describedby + storage error handling
    await renderWithRouter("patient", "consent");
    const remindersSwitch = screen.getByRole("switch", { name: /Care reminders/i });
    const marketingSwitch = screen.getByRole("switch", { name: /Marketing messages/i });
    expect(remindersSwitch).toBeChecked();
    expect(marketingSwitch).not.toBeChecked();
    expect(remindersSwitch).toHaveAttribute("aria-describedby", "consent-desc-reminders");

    fireEvent.click(remindersSwitch);
    expect(remindersSwitch).not.toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent(
      /Your consent preferences have been saved\./i,
    );
    expect(screen.getByText(/Disabled/i)).toBeInTheDocument();
    cleanup();

    // Remount fresh CareProvider -> persisted consent stays OFF & history remains visible
    await renderWithRouter(null, "consent");
    expect(screen.getByRole("switch", { name: /Care reminders/i })).not.toBeChecked();
    expect(screen.getByText(/Consent change history/i)).toBeInTheDocument();

    // Storage write failure displays explicit alert
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    try {
      fireEvent.click(screen.getByRole("switch", { name: /Care reminders/i }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        /Unable to save your preferences\. Please try again\./i,
      );
    } finally {
      Storage.prototype.setItem = origSetItem;
    }

    // Part B: Intake accessible validation summary, focus on first invalid field, field errors, XSS check, and preserved inputs
    fireEvent.click(screen.getByText("view-intake"));
    fireEvent.click(screen.getByRole("button", { name: /Submit & get queue token/i }));
    const summary = await screen.findByRole("alert");
    expect(summary).toHaveTextContent(/Please fix the highlighted fields before submitting/i);

    const symptomInput = screen.getByLabelText(/What brings you in today\?/i);
    expect(symptomInput).toHaveAttribute("aria-invalid", "true");
    expect(symptomInput).toHaveAttribute("aria-required", "true");
    expect(symptomInput).toHaveAttribute("aria-describedby", "err-complaint");
    expect(document.activeElement).toBe(symptomInput);

    fireEvent.change(symptomInput, { target: { value: "<script>alert(1)</script>" } });
    fireEvent.change(screen.getByLabelText(/How long have you felt this way\?/i), {
      target: { value: "2 days" },
    });
    fireEvent.change(screen.getByLabelText(/Callback phone number/i), {
      target: { value: "123" },
    });
    fireEvent.change(screen.getByLabelText(/Visit summary email/i), {
      target: { value: "not-an-email" },
    });
    fireEvent.change(screen.getByLabelText(/Preferred visit date/i), {
      target: { value: formatLocalIsoDate(-2) },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit & get queue token/i }));

    expect(
      screen.getAllByText(/Remove HTML tags or script syntax from this answer/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Enter a valid phone number/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Enter a valid email address/i).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(/Please select today or a future date\./i).length,
    ).toBeGreaterThanOrEqual(1);
    expect((screen.getByLabelText(/Callback phone number/i) as HTMLInputElement).value).toBe("123");

    // Part C: Appointment past-date rejection, clearing on valid date, and persistence across reload
    fireEvent.click(screen.getByText("view-appointments"));
    fireEvent.click(screen.getByRole("button", { name: /Book appointment/i }));
    const dateInput = screen.getByLabelText(/^Date$/i) as HTMLInputElement;
    expect(dateInput.min).toBe(formatLocalIsoDate(0));
    fireEvent.change(dateInput, { target: { value: "2025-12-01" } });
    fireEvent.click(screen.getAllByRole("button", { name: /Book appointment/i }).at(-1)!);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Please select today or a future date\./i,
    );

    // Selecting a valid future date clears the inline error immediately
    const futureDate = formatLocalIsoDate(2);
    fireEvent.change(dateInput, { target: { value: futureDate } });
    expect(screen.queryByText(/Please select today or a future date\./i)).not.toBeInTheDocument();

    // Book valid appointment and verify persistence across reload
    fireEvent.change(screen.getByLabelText(/Time slot/i), { target: { value: "12:30 PM" } });
    fireEvent.click(screen.getAllByRole("button", { name: /Book appointment/i }).at(-1)!);
    expect(await screen.findByRole("status")).toHaveTextContent(/Your appointment is booked\./i);
    cleanup();

    await renderWithRouter(null, "appointments");
    expect(screen.getByText(/12:30 PM/i)).toBeInTheDocument();

    // Part D: CareErrorBoundary catches unexpected UI error and recovers on Try again
    const { CareErrorBoundary } = await import("@/components/careloop/shared");
    let shouldCrash = true;
    function BuggyChild() {
      if (shouldCrash) throw new Error("Simulated component crash");
      return <div>Recovered view</div>;
    }
    cleanup();
    const ebRoot = createRootRoute({
      component: () => (
        <CareProvider>
          <CareErrorBoundary resetKey="test">
            <BuggyChild />
          </CareErrorBoundary>
        </CareProvider>
      ),
    });
    const ebRouter = createRouter({
      routeTree: ebRoot.addChildren([
        createRoute({ getParentRoute: () => ebRoot, path: "/", component: () => null }),
      ]),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await ebRouter.load();
    render(<RouterProvider router={ebRouter} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /This section encountered an unexpected issue/i,
    );
    shouldCrash = false;
    fireEvent.click(screen.getByRole("button", { name: /Try again/i }));
    expect(screen.getByText("Recovered view")).toBeInTheDocument();
  });

  it("Supports interactive CommandPalette, ReceiptPrinter, SwipeTabs, and persistent footer dark-mode SquishSwitch", async () => {
    await renderWithRouter(null, "overview", { renderLogin: true });

    // CommandPalette opens via Search button, filters items, and closes on Escape
    fireEvent.click(screen.getByRole("button", { name: /Search workspaces/i }));
    const dialog = screen.getByRole("dialog", { name: /Workspace and section command search/i });
    expect(dialog).toBeInTheDocument();
    const input = within(dialog).getByRole("textbox");
    fireEvent.change(input, { target: { value: "Pharmacy" } });
    expect(within(dialog).getByText(/Sanjay Desai/i)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /Workspace and section command search/i }),
      ).not.toBeInTheDocument();
    });

    // ReceiptPrinter renders inside Core Outpatient Continuity pharmacy card and replays slip
    expect(screen.getByText(/Pharmacy Handoff Slip/i)).toBeInTheDocument();
    const reprintBtn = screen.getByRole("button", { name: /Replay refill slip preview/i });
    fireEvent.click(reprintBtn);
    expect(screen.getByText(/Verified in pharmacy/i)).toBeInTheDocument();

    // SwipeTabs switches journey stages cleanly
    const consultTab = screen.getByRole("tab", { name: /Consultation/i });
    fireEvent.click(consultTab);
    expect(consultTab).toHaveAttribute("aria-selected", "true");
    expect(
      await screen.findByText(/Structured briefs anchored to the patient's own words/i),
    ).toBeInTheDocument();

    // Footer dark-mode SquishSwitch starts dark (default), toggles light/dark on documentElement, and persists to localStorage
    const footer = screen.getByRole("contentinfo");
    const darkSwitch = within(footer).getByRole("switch", { name: /Dark mode/i });
    expect(darkSwitch).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    fireEvent.click(darkSwitch);
    expect(darkSwitch).toHaveAttribute("aria-checked", "false");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(window.localStorage.getItem("careloop_theme")).toBe("light");
    fireEvent.click(darkSwitch);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("Priority 1 & 2: Doctor prescription blocks Amoxicillin on Penicillin allergy with accessible warning, and Doctor brief validates non-empty content with focus", async () => {
    await renderWithRouter("doctor", "prescribe");

    // 1. Prescribing Metformin or non-conflicting drug enables Issue Prescription
    const drugSelect = screen.getByLabelText(/Medicine/i) as HTMLSelectElement;
    expect(screen.getByRole("button", { name: /Issue prescription/i })).not.toBeDisabled();

    // 2. Selecting Amoxicillin triggers severe allergy conflict block
    fireEvent.change(drugSelect, { target: { value: "Amoxicillin" } });
    expect(screen.getByText(/CRITICAL SAFETY BLOCK/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Issue prescription/i })).toBeDisabled();

    // 3. Attempting submit while blocked does nothing
    fireEvent.submit(screen.getByRole("button", { name: /Issue prescription/i }).closest("form")!);
    expect(screen.queryByText(/Prescription issued/i)).not.toBeInTheDocument();

    // 4. Switching back to Amlodipine clears block
    fireEvent.change(drugSelect, { target: { value: "Amlodipine" } });
    expect(screen.queryByText(/CRITICAL SAFETY BLOCK/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Issue prescription/i })).not.toBeDisabled();

    // 5. Doctor AI Brief validation
    fireEvent.click(screen.getByText("view-brief"));
    expect(screen.getByRole("heading", { name: /AI doctor brief/i })).toBeInTheDocument();

    // Click Edit brief to enter edit mode
    fireEvent.click(screen.getByRole("button", { name: /Edit brief/i }));
    const textarea = document.getElementById("brief-edit-textarea") as HTMLTextAreaElement;
    expect(textarea).toBeInTheDocument();

    // Clear textarea and attempt to Save
    fireEvent.change(textarea, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: /Save/i }));

    // Inline error, aria-invalid, aria-describedby, and focus
    expect(screen.getByRole("alert")).toHaveTextContent(/Brief text cannot be empty/i);
    expect(textarea).toHaveAttribute("aria-invalid", "true");
    expect(textarea).toHaveAttribute("aria-describedby", "brief-edit-error");
    expect(document.activeElement).toBe(textarea);

    // Enter valid content and save
    fireEvent.change(textarea, {
      target: { value: "Verified clinical summary for outpatient visit." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save/i }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Verified clinical summary for outpatient visit./i),
    ).toBeInTheDocument();

    // 6. Test tabs and newlines only
    fireEvent.click(screen.getByRole("button", { name: /Edit brief/i }));
    const editArea = document.getElementById("brief-edit-textarea") as HTMLTextAreaElement;
    expect(editArea).toBeInTheDocument();
    fireEvent.change(editArea, { target: { value: "\t\t\n\r\n  " } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Brief text cannot be empty/i);
    expect(editArea).toHaveAttribute("aria-invalid", "true");
    expect(document.activeElement).toBe(editArea);

    // 7. Typing whitespace keeps error, typing valid characters removes error immediately
    fireEvent.change(editArea, { target: { value: "     " } });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.change(editArea, { target: { value: "Updated follow-up clinical note." } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    expect(screen.getByText(/Updated follow-up clinical note./i)).toBeInTheDocument();
  });

  it("Priority 3: Localization immediately updates user-facing text across English, Kannada, and Hindi", async () => {
    await renderWithRouter("patient", "overview");

    // English baseline
    expect(screen.getByText("Good morning, Ananya")).toBeInTheDocument();

    // Switch to Kannada
    fireEvent.click(screen.getByText("lang-kn"));
    expect(screen.getByText("ಶುಭೋದಯ, ಅನನ್ಯಾ")).toBeInTheDocument();

    // Switch to Hindi
    fireEvent.click(screen.getByText("lang-hi"));
    expect(screen.getByText("सुप्रभात, अनन्या")).toBeInTheDocument();

    // Switch to Doctor workspace in Hindi
    fireEvent.click(screen.getByText("switch-doctor"));
    fireEvent.click(screen.getByText("view-overview"));
    expect(screen.getByText("सुप्रभात, डॉ. मीरा")).toBeInTheDocument();

    // Switch back to English
    fireEvent.click(screen.getByText("lang-en"));
    expect(screen.getByText("Good morning, Dr. Meera")).toBeInTheDocument();
  });

  it("Patient Intake validation, Consent Center toggling, and Reception workspace navigation isolation", async () => {
    await renderWithRouter("patient", "intake");

    // 1. Patient Intake validation
    const submitBtn = screen.getByRole("button", { name: /Submit & get queue token/i });
    expect(submitBtn).toBeInTheDocument();

    // Clear required complaint input
    const complaintInput = screen.getByLabelText(/1\. What brings you in today\?/i);
    fireEvent.change(complaintInput, { target: { value: "" } });
    fireEvent.click(submitBtn);

    // Error summary is shown and links focus to the invalid field
    const errorAlert = screen.getByRole("alert");
    expect(errorAlert).toBeInTheDocument();
    expect(errorAlert).toHaveTextContent(/Please fix the highlighted fields before submitting/i);

    // Fill valid complaint and submit
    fireEvent.change(complaintInput, { target: { value: "Headache and mild fatigue for 3 days" } });
    const durationInput = screen.getByLabelText(/2\. How long have you felt this way\?/i);
    fireEvent.change(durationInput, { target: { value: "3 days" } });
    fireEvent.click(submitBtn);

    // Token A-023 is active and success banner appears
    expect(screen.getByText(/Pre-visit intake validated and saved/i)).toBeInTheDocument();

    // 2. Consent Center independent toggling and save confirmation
    fireEvent.click(screen.getByText("view-consent"));
    const marketingSwitch = screen.getByRole("switch", {
      name: /Marketing messages/i,
    });
    expect(marketingSwitch).toHaveAttribute("aria-checked", "false");

    // Toggle ON
    fireEvent.click(marketingSwitch);
    expect(marketingSwitch).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/Your consent preferences have been saved/i)).toBeInTheDocument();

    // Toggle back OFF (reversibility)
    fireEvent.click(marketingSwitch);
    expect(marketingSwitch).toHaveAttribute("aria-checked", "false");

    // 3. Reception workspace: Patient cannot access /workspace/audit directly
    fireEvent.click(screen.getByText("view-audit"));
    expect(screen.getByText(/This screen belongs to another workspace/i)).toBeInTheDocument();

    // Switch to Reception role (admin): Reception views are accessible
    fireEvent.click(screen.getByText("switch-admin"));
    fireEvent.click(screen.getByText("view-audit"));
    expect(screen.getByRole("heading", { level: 1, name: /Audit log/i })).toBeInTheDocument();

    fireEvent.click(screen.getByText("view-breaches"));
    expect(screen.getByRole("heading", { level: 1, name: /Breach log/i })).toBeInTheDocument();

    fireEvent.click(screen.getByText("view-billing"));
    expect(screen.getByRole("heading", { level: 1, name: /Billing check/i })).toBeInTheDocument();
  });

  it("Front-page Sign up tab validates name, password match, consent, and creates a patient demo account", async () => {
    await renderWithRouter(null, "overview", { renderLogin: true });

    const signUpTab = screen.getByRole("tab", { name: /^Sign up$/i });
    expect(signUpTab).toBeInTheDocument();
    fireEvent.click(signUpTab);

    const nameInput = screen.getByPlaceholderText(/Enter your full name/i);
    const emailInput = screen.getByPlaceholderText(/Enter your email ID/i);
    const pwInput = screen.getByPlaceholderText(/Strong password/i);
    const confirmInput = screen.getByPlaceholderText(/Re-enter your password/i);
    const consentBox = screen.getByRole("checkbox", {
      name: /I agree to create a CareLoop account/i,
    });
    const submitBtn = screen.getByRole("button", { name: /Create account/i });

    // Missing name rejected
    fireEvent.change(emailInput, { target: { value: "kiran.test@example.com" } });
    fireEvent.change(pwInput, { target: { value: "Kaveri!Health#92" } });
    fireEvent.change(confirmInput, { target: { value: "Kaveri!Health#92" } });
    fireEvent.click(submitBtn);
    expect(screen.getByRole("alert")).toHaveTextContent(/valid full name/i);

    // Mismatched confirm password rejected
    fireEvent.change(nameInput, { target: { value: "Kiran Rao" } });
    fireEvent.change(confirmInput, { target: { value: "Different!Pass#99" } });
    fireEvent.click(submitBtn);
    expect(screen.getByRole("alert")).toHaveTextContent(/Passwords do not match/i);

    // Missing consent rejected
    fireEvent.change(confirmInput, { target: { value: "Kaveri!Health#92" } });
    fireEvent.click(submitBtn);
    expect(screen.getByRole("alert")).toHaveTextContent(/accept the account terms/i);

    // Valid sign up creates a locked patient session and updates patient name
    fireEvent.click(consentBox);
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: "Kiran Rao" })).toBeInTheDocument();
    });

    // Role switching must be blocked for signed-up accounts
    fireEvent.click(screen.getByText("switch-doctor"));
    expect(screen.getByRole("heading", { level: 1, name: "Kiran Rao" })).toBeInTheDocument();
    expect(window.localStorage.getItem("careloop_demo_role")).toBe("patient");
    expect(window.localStorage.getItem("careloop_auth_type")).toBe("signup");
  });

  it("Credentials sign-in uses signed-in user name (never Ananya Sharma), remembers profile updates, and shows Sign out instead of Leave demo", async () => {
    const createShellRouter = (initialPath: string) => {
      const rootRoute = createRootRoute({
        component: () => (
          <QueryClientProvider client={new QueryClient()}>
            <ThemeProvider>
              <CareProvider>
                <CareShell>
                  <Outlet />
                </CareShell>
              </CareProvider>
            </ThemeProvider>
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
      return createRouter({
        routeTree: rootRoute.addChildren([indexRoute, wsRoute]),
        history: createMemoryHistory({ initialEntries: [initialPath] }),
      });
    };

    const r = createShellRouter("/workspace/overview");
    await r.load();
    render(<RouterProvider router={r} />);

    // 1) Sign in with credentials without entering optional display name -> derives identifier name, never Ananya Sharma
    fireEvent.click(screen.getByRole("tab", { name: /Sign in with credentials/i }));
    fireEvent.change(screen.getByPlaceholderText(/Enter your email ID/i), {
      target: { value: "mvv59910@gmail.com" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Strong password/i), {
      target: { value: "Kaveri!Health#92" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign in to workspace/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: "mvv59910" })).toBeInTheDocument();
    });
    expect(screen.queryByText(/Ananya Sharma/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Leave demo/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Sign out$/i })).toBeInTheDocument();

    // 2) Update name in My health profile -> saved & remembered for future credentials sign-ins
    await r.navigate({ to: "/workspace/$view", params: { view: "profile" } });
    const nameField = await screen.findByLabelText(/Patient name/i);
    expect(nameField).toHaveValue("mvv59910");
    fireEvent.change(nameField, { target: { value: "Vikas M V" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Vikas M V" })).toBeInTheDocument();
    });

    // 3) Sign out and re-sign in with same email -> prefills & shows Vikas M V instead of Ananya Sharma
    fireEvent.click(screen.getByRole("button", { name: /^Sign out$/i }));
    const credTab = await screen.findByRole("tab", { name: /Sign in with credentials/i });
    fireEvent.click(credTab);
    fireEvent.change(screen.getByPlaceholderText(/Enter your email ID/i), {
      target: { value: "mvv59910@gmail.com" },
    });
    expect(screen.getByPlaceholderText(/Enter your name/i)).toHaveValue("Vikas M V");
    fireEvent.change(screen.getByPlaceholderText(/Strong password/i), {
      target: { value: "Kaveri!Health#92" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign in to workspace/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: "Vikas M V" })).toBeInTheDocument();
    });
    expect(screen.queryByText(/Ananya Sharma/i)).not.toBeInTheDocument();

    // 4) Medicine schedule Reminder preview uses Vikas (never Ananya), hides "demo", includes scheduled doses, and logs channel preview
    await r.navigate({ to: "/workspace/$view", params: { view: "medicines" } });
    expect(await screen.findByRole("heading", { name: /Reminder preview/i })).toBeInTheDocument();
    expect(screen.getByText(/Hello Vikas, this is your care reminder/i)).toBeInTheDocument();
    expect(screen.queryByText(/Ananya/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/automated demo message/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Scheduled medicines today/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^SMS$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Preview reminder/i }));
    expect(
      await screen.findByText(/SMS · Reminder preview recorded\. No external message was sent\./i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Preview only\. No message is sent\./i)).not.toBeInTheDocument();
  });
});
