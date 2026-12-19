export interface OcrProgressUpdate {
  stage: string;
  percent: number;
}

const MAX_CANVAS_DIM = 2200;
const MIN_CANVAS_WIDTH = 1200;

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

  // Convert to grayscale and stretch contrast so faded ink stands out from paper/shadows.
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const hist = new Uint32Array(256);

  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.round(0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!);
    data[i] = lum;
    data[i + 1] = lum;
    data[i + 2] = lum;
    hist[lum]! += 1;
  }

  const totalPixels = width * height;
  const lowCutoff = Math.floor(totalPixels * 0.02);
  const highCutoff = Math.floor(totalPixels * 0.98);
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
  const span = Math.max(24, high - low);

  for (let i = 0; i < data.length; i += 4) {
    const raw = data[i]!;
    const stretched = Math.max(0, Math.min(255, Math.round(((raw - low) / span) * 255)));
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

async function recognizeCanvasWithTesseract(
  canvas: HTMLCanvasElement,
  onProgress?: (update: OcrProgressUpdate) => void,
  labelPrefix = "Reading text from prescription",
): Promise<string> {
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
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: "1",
    });
    const result = await worker.recognize(canvas);
    return (result.data.text ?? "").trim();
  } finally {
    await worker.terminate().catch(() => {});
  }
}

export async function runBrowserOcrOnImage(
  file: Blob,
  onProgress?: (update: OcrProgressUpdate) => void,
): Promise<string> {
  if (!hasBrowserCanvas() || typeof Worker === "undefined") {
    return "";
  }
  try {
    onProgress?.({ stage: "Preparing prescription image", percent: 5 });
    const img = await loadImageSource(file);
    if (!img) return "";

    const w = img instanceof ImageBitmap ? img.width : img.naturalWidth || img.width;
    const h = img instanceof ImageBitmap ? img.height : img.naturalHeight || img.height;
    const canvas = preprocessCanvasForOcr(img, w, h);
    if (img instanceof ImageBitmap && typeof img.close === "function") {
      img.close();
    }
    if (!canvas) return "";

    return await recognizeCanvasWithTesseract(canvas, onProgress, "Reading prescription image");
  } catch {
    return "";
  }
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

        const text = await recognizeCanvasWithTesseract(
          prepared,
          onProgress,
          `Reading scanned PDF page ${pageNum}/${pagesToRead}`,
        );
        if (text) outputs.push(text);
      }

      return outputs.join("\n").trim();
    } finally {
      await loadingTask.destroy().catch(() => {});
    }
  } catch {
    return "";
  }
}
