import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/careloop/dashboard";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CareLoop | Your care, connected" },
      {
        name: "description",
        content:
          "Your hospital visits, prescriptions, daily medicines and care team in one connected CareLoop demo.",
      },
      { property: "og:title", content: "CareLoop | Your care, connected" },
      {
        property: "og:description",
        content:
          "A hospital care-continuity workspace for patients, doctors, reception and pharmacists. Demo with fake data.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "index, follow" },
    ],
  }),
  component: Dashboard,
});
