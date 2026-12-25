export interface OcrProgressUpdate {
  stage: string;
  percent: number;
}

export interface BrowserOcrResult {
  text: string;
  confidence: number;
}

const MAX_CANVAS_DIM = 2200;
const MIN_CANVAS_WIDTH = 1200;
const MAX_VISION_IMAGE_DIM = 2048;

function hasBrowserCanvas(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined"
  );
}

async function loadImageSource(file: Blob): Promise<HTMLImageElement | ImageBitmap | null> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // fall through to HTMLImageElement
    }
  }
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return null;
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not decode image"));
      img.src = objectUrl;
    });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function preprocessCanvasForOcr(
  source: HTMLImageElement | ImageBitmap | HTMLCanvasElement,
  srcWidth: number,
  srcHeight: number,
  binarizeInk = false,
): HTMLCanvasElement | null {
  if (!hasBrowserCanvas() || srcWidth <= 0 || srcHeight <= 0) return null;

  let scale = 1;
  if (srcWidth < MIN_CANVAS_WIDTH) {
    scale = MIN_CANVAS_WIDTH / srcWidth;
  }
  const maxSide = Math.max(srcWidth * scale, srcHeight * scale);
  if (maxSide > MAX_CANVAS_DIM) {
    scale *= MAX_CANVAS_DIM / maxSide;
  }

  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);

  // Convert to grayscale, normalize uneven paper illumination via integral image,
  // and stretch contrast so ink stands out cleanly from shadows/paper lines.
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const totalPixels = width * height;
  const gray = new Uint8Array(totalPixels);

  for (let p = 0, i = 0; i < data.length; p++, i += 4) {
    gray[p] = Math.round(0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!);
  }

  // Build 2D integral image on downsampled grid or exact dimensions for local paper background estimation
  const integral = new Float64Array((width + 1) * (height + 1));
  const stride = width + 1;
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const rowOff = (y + 1) * stride;
    const prevOff = y * stride;
    const srcOff = y * width;
    for (let x = 0; x < width; x++) {
      rowSum += gray[srcOff + x]!;
      integral[rowOff + x + 1] = integral[prevOff + x + 1]! + rowSum;
    }
  }

  const radius = Math.max(20, Math.min(48, Math.round(Math.min(width, height) * 0.03)));
  const normalized = new Uint8Array(totalPixels);
  const hist = new Uint32Array(256);

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * stride + (x1 + 1)]! -
        integral[y0 * stride + (x1 + 1)]! -
        integral[(y1 + 1) * stride + x0]! +
        integral[y0 * stride + x0]!;
      const localMean = sum / Math.max(1, area);
      const raw = gray[rowOff + x]!;
      // Preserve dark ink while lifting shadowed paper toward clean white
      const corrected = Math.max(
        0,
        Math.min(255, Math.round((raw * 228) / Math.max(36, localMean))),
      );
      normalized[rowOff + x] = corrected;
      hist[corrected]! += 1;
    }
  }

  const lowCutoff = Math.floor(totalPixels * 0.02);
  const highCutoff = Math.floor(totalPixels * 0.94);
  let low = 0;
  let high = 255;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v]!;
    if (acc >= lowCutoff) {
      low = v;
      break;
    }
  }
  acc = 0;
  for (let v = 255; v >= 0; v--) {
    acc += hist[v]!;
    if (acc >= totalPixels - highCutoff) {
      high = v;
      break;
    }
  }
  const span = Math.max(32, high - low);

  for (let p = 0, i = 0; p < totalPixels; p++, i += 4) {
    const stretched = Math.max(0, Math.min(255, Math.round(((normalized[p]! - low) / span) * 255)));
    const pixel = binarizeInk ? (stretched < 168 ? 0 : 255) : stretched;
    data[i] = pixel;
    data[i + 1] = pixel;
    data[i + 2] = pixel;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

async function recognizeCanvasWithTesseract(
  canvas: HTMLCanvasElement,
  onProgress?: (update: OcrProgressUpdate) => void,
  labelPrefix = "Reading text from prescription",
  singleBlock = false,
): Promise<BrowserOcrResult> {
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    logger: (msg) => {
      if (typeof msg.progress === "number" && onProgress) {
        const pct = Math.max(1, Math.min(99, Math.round(msg.progress * 100)));
        onProgress({
          stage: msg.status === "loading language traineddata" ? "Loading OCR model" : labelPrefix,
          percent: pct,
        });
      }
    },
  });

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: singleBlock ? PSM.SINGLE_BLOCK : PSM.AUTO,
      preserve_interword_spaces: "1",
    });
    const result = await worker.recognize(canvas);
    return {
      text: (result.data.text ?? "").trim(),
      confidence: typeof result.data.confidence === "number" ? result.data.confidence : 0,
    };
  } finally {
    await worker.terminate().catch(() => {});
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function prepareImageForVisionOcr(
  file: Blob,
  fallbackMime: string,
): Promise<{ base64: string; mimeType: string }> {
  const rawMime =
    fallbackMime === "image/jpg" || fallbackMime === "image/pjpeg" ? "image/jpeg" : fallbackMime;
  if (hasBrowserCanvas()) {
    try {
      const img = await loadImageSource(file);
      if (img) {
        const srcW = img instanceof ImageBitmap ? img.width : img.naturalWidth || img.width;
        const srcH = img instanceof ImageBitmap ? img.height : img.naturalHeight || img.height;
        const maxSide = Math.max(srcW, srcH);
        const shouldReencode = file.size > 1_100_000 || maxSide > MAX_VISION_IMAGE_DIM;
        if (shouldReencode && srcW > 0 && srcH > 0) {
          const scale = maxSide > MAX_VISION_IMAGE_DIM ? MAX_VISION_IMAGE_DIM / maxSide : 1;
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(srcW * scale));
          canvas.height = Math.max(1, Math.round(srcH * scale));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            if (img instanceof ImageBitmap && typeof img.close === "function") {
              img.close();
            }
            const blob = await new Promise<Blob | null>((resolve) =>
              canvas.toBlob((b) => resolve(b), "image/jpeg", 0.9),
            );
            if (blob && blob.size > 0 && blob.size < file.size * 1.15) {
              const outBytes = new Uint8Array(await blob.arrayBuffer());
              return { base64: bytesToBase64(outBytes), mimeType: "image/jpeg" };
            }
          }
        }
        if (img instanceof ImageBitmap && typeof img.close === "function") {
          img.close();
        }
      }
    } catch {
      // Fall back to raw file bytes below
    }
  }
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  return { base64: bytesToBase64(rawBytes), mimeType: rawMime };
}

export async function runBrowserOcrOnImageWithMeta(
  file: Blob,
  onProgress?: (update: OcrProgressUpdate) => void,
): Promise<BrowserOcrResult> {
  if (!hasBrowserCanvas() || typeof Worker === "undefined") {
    return { text: "", confidence: 0 };
  }
  try {
    onProgress?.({ stage: "Preparing prescription image", percent: 5 });
    const img = await loadImageSource(file);
    if (!img) return { text: "", confidence: 0 };

    const w = img instanceof ImageBitmap ? img.width : img.naturalWidth || img.width;
    const h = img instanceof ImageBitmap ? img.height : img.naturalHeight || img.height;
    const canvas = preprocessCanvasForOcr(img, w, h, false);
    if (!canvas) {
      if (img instanceof ImageBitmap && typeof img.close === "function") {
        img.close();
      }
      return { text: "", confidence: 0 };
    }

    const firstPass = await recognizeCanvasWithTesseract(
      canvas,
      onProgress,
      "Reading prescription image",
      false,
    );
    const alnumCount = firstPass.text.replace(/[^A-Za-z0-9]/g, "").length;
    if (firstPass.confidence >= 62 && alnumCount >= 30) {
      if (img instanceof ImageBitmap && typeof img.close === "function") {
        img.close();
      }
      return firstPass;
    }

    const binaryCanvas = preprocessCanvasForOcr(img, w, h, true);
    if (img instanceof ImageBitmap && typeof img.close === "function") {
      img.close();
    }
    if (!binaryCanvas) return firstPass;

    const secondPass = await recognizeCanvasWithTesseract(
      binaryCanvas,
      onProgress,
      "Enhancing handwriting contrast",
      true,
    );
    const firstScore = alnumCount * (0.4 + Math.max(0, firstPass.confidence) / 100);
    const secondAlnum = secondPass.text.replace(/[^A-Za-z0-9]/g, "").length;
    const secondScore = secondAlnum * (0.4 + Math.max(0, secondPass.confidence) / 100);
    return secondScore > firstScore ? secondPass : firstPass;
  } catch {
    return { text: "", confidence: 0 };
  }
}

export async function runBrowserOcrOnImage(
  file: Blob,
  onProgress?: (update: OcrProgressUpdate) => void,
): Promise<string> {
  const res = await runBrowserOcrOnImageWithMeta(file, onProgress);
  return res.text;
}

export async function runBrowserOcrOnPdfPages(
  bytes: Uint8Array,
  onProgress?: (update: OcrProgressUpdate) => void,
  maxPages = 3,
): Promise<string> {
  if (!hasBrowserCanvas() || typeof Worker === "undefined") {
    return "";
  }
  try {
    const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      try {
        const workerMod = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
      } catch {
        if (!(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker) {
          (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker =
            await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
        }
      }
    }

    const loadingTask = pdfjsLib.getDocument({
      data: bytes.slice(),
      verbosity: 0,
      isEvalSupported: false,
      useSystemFonts: true,
    });

    try {
      const pdf = await loadingTask.promise;
      const pagesToRead = Math.min(pdf.numPages, maxPages);
      const outputs: string[] = [];

      for (let pageNum = 1; pageNum <= pagesToRead; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 2.0 });
        const rawCanvas = document.createElement("canvas");
        rawCanvas.width = Math.max(1, Math.round(viewport.width));
        rawCanvas.height = Math.max(1, Math.round(viewport.height));
        const rawCtx = rawCanvas.getContext("2d");
        if (!rawCtx) continue;

        rawCtx.fillStyle = "#ffffff";
        rawCtx.fillRect(0, 0, rawCanvas.width, rawCanvas.height);

        await page.render({
          canvas: rawCanvas,
          canvasContext: rawCtx,
          viewport,
        }).promise;
        if (typeof page.cleanup === "function") {
          page.cleanup();
        }

        const prepared = preprocessCanvasForOcr(rawCanvas, rawCanvas.width, rawCanvas.height);
        if (!prepared) continue;

        const res = await recognizeCanvasWithTesseract(
          prepared,
          onProgress,
          `Reading scanned PDF page ${pageNum}/${pagesToRead}`,
        );
        if (res.text) outputs.push(res.text);
      }

      return outputs.join("\n").trim();
    } finally {
      await loadingTask.destroy().catch(() => {});
    }
  } catch {
    return "";
  }
}
