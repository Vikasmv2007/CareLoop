export interface JsonDownloadResult {
  filename: string;
  byteSize: number;
  json: string;
}

/**
 * Triggers a reliable client-side JSON file download across Chromium, Safari,
 * Firefox, and sandboxed iframe previews by appending the anchor to the DOM
 * and delaying object URL revocation until after the browser initiates the save.
 */
export function downloadJsonFile(
  filename: string,
  payload: unknown,
  mimeType = "application/json;charset=utf-8",
): JsonDownloadResult {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: mimeType });
  const byteSize = blob.size;

  if (typeof window === "undefined" || typeof document === "undefined") {
    return { filename, byteSize, json };
  }

  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error("Browser file downloads are not supported in this environment.");
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);

  return { filename, byteSize, json };
}
