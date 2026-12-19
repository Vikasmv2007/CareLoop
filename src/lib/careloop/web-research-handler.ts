import type { Role } from "./data";
import {
  runControlledWebResearch,
  validateResearchUrl,
  type HttpFetchResponse,
  type ResearchHttpFetcher,
} from "./web-research";

const MAX_RESPONSE_BYTES = 512 * 1024;
const MAX_REDIRECT_HOPS = 3;
const VALID_ROLES = new Set<Role>(["patient", "doctor", "admin", "pharmacist", "walkin"]);

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      if (remaining <= 0) {
        await reader.cancel().catch(() => {});
        break;
      }
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(combined);
}

const safeServerFetcher: ResearchHttpFetcher = async (initialUrl: string, timeoutMs: number) => {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const check = validateResearchUrl(currentUrl);
    if (!check.allowed) {
      throw new Error(check.reason);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("Request timeout")), timeoutMs);
    let response: Response;
    try {
      response = await fetch(check.url, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "CareLoopResearchBot/1.0 (+public-health-lookup)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.8",
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECT_HOPS) {
        return {
          status: response.status,
          contentType: response.headers.get("content-type") ?? "",
          body: "",
          redirectLocation: location,
        } satisfies HttpFetchResponse;
      }
      const nextUrl = new URL(location, check.url).toString();
      const nextCheck = validateResearchUrl(nextUrl);
      if (!nextCheck.allowed) {
        throw new Error(`Blocked redirect to unapproved host: ${nextCheck.reason}`);
      }
      currentUrl = nextCheck.url;
      continue;
    }

    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    const isText =
      contentType.includes("text/html") ||
      contentType.includes("application/xhtml+xml") ||
      contentType.includes("text/plain") ||
      contentType === "";

    if (!isText) {
      return {
        status: response.status,
        contentType,
        body: "",
      } satisfies HttpFetchResponse;
    }

    const body = await readBoundedText(response, MAX_RESPONSE_BYTES);
    return {
      status: response.status,
      contentType,
      body,
    } satisfies HttpFetchResponse;
  }

  throw new Error("Exceeded maximum allowed redirects");
};

export async function handleWebResearchRequest(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(
      JSON.stringify({ ok: false, code: "method", error: "POST method required." }),
      {
        status: 405,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      },
    );
  }

  let payload: {
    query?: unknown;
    targetUrls?: unknown;
    role?: unknown;
  };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return new Response(
      JSON.stringify({ ok: false, code: "invalid", error: "Invalid JSON request body." }),
      {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      },
    );
  }

  const query = typeof payload.query === "string" ? payload.query : "";
  const rawRole = typeof payload.role === "string" ? payload.role : "";
  const role: Role | null = VALID_ROLES.has(rawRole as Role) ? (rawRole as Role) : null;
  const targetUrls = Array.isArray(payload.targetUrls)
    ? payload.targetUrls
        .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
        .slice(0, 5)
    : undefined;

  const result = await runControlledWebResearch({
    query,
    role,
    targetUrls,
    fetcher: safeServerFetcher,
    maxPages: 4,
    timeoutMs: 6000,
  });

  if (!result.ok) {
    const status = result.code === "unauthorized" ? 403 : 400;
    return new Response(JSON.stringify(result), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
