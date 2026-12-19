import type { Language } from "./translations";

const MAX_TTS_TEXT_LENGTH = 200;
const MAX_TTS_RESPONSE_BYTES = 1024 * 1024;
const TTS_TIMEOUT_MS = 8000;
const ALLOWED_LANGS = new Set<Language>(["en", "kn", "hi"]);

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function splitTextForTts(text: string, maxLen = 170): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const chunks: string[] = [];
  let remaining = cleaned;

  while (remaining.length > maxLen) {
    const window = remaining.slice(0, maxLen);
    let cut = Math.max(
      window.lastIndexOf(". "),
      window.lastIndexOf("। "),
      window.lastIndexOf(", "),
      window.lastIndexOf("; "),
      window.lastIndexOf(": "),
      window.lastIndexOf(" "),
    );
    if (cut < Math.floor(maxLen * 0.4)) {
      cut = maxLen;
    } else if (remaining[cut] !== " ") {
      cut += 1;
    }
    const part = remaining.slice(0, cut).trim();
    if (part) chunks.push(part);
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

async function readBoundedBytes(response: Response, maxBytes: number): Promise<Uint8Array | null> {
  if (!response.body) {
    const buf = new Uint8Array(await response.arrayBuffer());
    return buf.byteLength <= maxBytes ? buf : null;
  }
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.byteLength;
  }
  return merged;
}

export async function handleTtsRequest(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405);
  }

  let body: { text?: unknown; lang?: unknown };
  try {
    body = (await request.json()) as { text?: unknown; lang?: unknown };
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON request body." }, 400);
  }

  const langRaw = typeof body.lang === "string" ? body.lang.trim().toLowerCase() : "";
  if (!ALLOWED_LANGS.has(langRaw as Language)) {
    return jsonResponse({ ok: false, error: "Unsupported language. Use en, kn, or hi." }, 400);
  }
  const lang = langRaw as Language;

  const text = typeof body.text === "string" ? body.text.replace(/\s+/g, " ").trim() : "";
  if (!text) {
    return jsonResponse({ ok: false, error: "Text is required for speech synthesis." }, 400);
  }
  if (text.length > MAX_TTS_TEXT_LENGTH) {
    return jsonResponse(
      { ok: false, error: `Text chunk exceeds ${MAX_TTS_TEXT_LENGTH} characters.` },
      400,
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);

  try {
    const ttsUrl =
      `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob` +
      `&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`;

    const upstream = await fetch(ttsUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0",
        Accept: "audio/mpeg, audio/*;q=0.9",
      },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      return jsonResponse(
        {
          ok: false,
          error: `Voice synthesis service returned HTTP ${upstream.status}.`,
        },
        502,
      );
    }

    const contentType = upstream.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("audio/")) {
      return jsonResponse(
        { ok: false, error: "Voice synthesis service did not return audio." },
        502,
      );
    }

    const bytes = await readBoundedBytes(upstream, MAX_TTS_RESPONSE_BYTES);
    if (!bytes || bytes.byteLength === 0) {
      return jsonResponse(
        { ok: false, error: "Voice synthesis audio was empty or too large." },
        502,
      );
    }

    return jsonResponse({
      ok: true,
      mimeType: "audio/mpeg",
      audioBase64: bytesToBase64(bytes),
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return jsonResponse(
      {
        ok: false,
        error: isAbort
          ? "Voice synthesis request timed out."
          : "Voice synthesis service could not be reached.",
      },
      503,
    );
  } finally {
    clearTimeout(timeout);
  }
}
