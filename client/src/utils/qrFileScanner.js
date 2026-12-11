import QrScanner from "qr-scanner";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Safely validates a URL — only allows http: or https: protocols.
 */
export function isSafeHttpUrl(raw) {
  if (!raw || typeof raw !== "string") return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Extracts a SkillSync Certificate ID (e.g. SS-2026-001245) from QR text or URL.
 */
export function extractSkillSyncCertId(raw = "") {
  const match = String(raw).match(/SS-\d{4}-\d{4,10}/i);
  return match ? match[0].toUpperCase() : null;
}

/**
 * Masks out a detected QR region on a working canvas so additional QR codes
 * on the same page/image can be discovered cleanly.
 */
function maskCornerPoints(ctx, cornerPoints) {
  if (!Array.isArray(cornerPoints) || cornerPoints.length === 0) return;
  const xs = cornerPoints.map((p) => p.x);
  const ys = cornerPoints.map((p) => p.y);
  const minX = Math.max(0, Math.min(...xs) - 12);
  const minY = Math.max(0, Math.min(...ys) - 12);
  const maxX = Math.max(...xs) + 12;
  const maxY = Math.max(...ys) + 12;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
}

/**
 * Scans a canvas for one or multiple QR codes without requesting camera access.
 */
async function scanCanvasForAllQRs(sourceCanvas, pageNumber = 1) {
  const found = [];
  const seen = new Set();

  const addResult = (text) => {
    const clean = String(text || "").trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      found.push({ data: clean, page: pageNumber });
    }
  };

  // Pass 1: Iterative masking on full canvas (catches multiple QRs on the same page)
  const workCanvas = document.createElement("canvas");
  workCanvas.width = sourceCanvas.width;
  workCanvas.height = sourceCanvas.height;
  const workCtx = workCanvas.getContext("2d");
  workCtx.drawImage(sourceCanvas, 0, 0);

  for (let i = 0; i < 6; i++) {
    try {
      const res = await QrScanner.scanImage(workCanvas, {
        returnDetailedScanResult: true,
      });
      if (res?.data) {
        addResult(res.data);
        if (res.cornerPoints?.length) {
          maskCornerPoints(workCtx, res.cornerPoints);
        } else {
          break;
        }
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  // Pass 2: Overlapping quadrant crops (catches small corner QRs on dense certificates)
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (w > 120 && h > 120) {
    const regions = [
      [0, 0, w * 0.55, h * 0.55],
      [w * 0.45, 0, w * 0.55, h * 0.55],
      [0, h * 0.45, w * 0.55, h * 0.55],
      [w * 0.45, h * 0.45, w * 0.55, h * 0.55],
    ];
    for (const [rx, ry, rw, rh] of regions) {
      const crop = document.createElement("canvas");
      crop.width = Math.round(rw);
      crop.height = Math.round(rh);
      const cCtx = crop.getContext("2d");
      cCtx.drawImage(sourceCanvas, rx, ry, rw, rh, 0, 0, crop.width, crop.height);
      try {
        const res = await QrScanner.scanImage(crop, {
          returnDetailedScanResult: true,
        });
        if (res?.data) addResult(res.data);
      } catch {
        // No QR in this quadrant
      }
    }
  }

  return found;
}

/**
 * Scans an uploaded certificate Blob/File (PDF, PNG, JPG) for QR codes.
 * Renders ALL PDF pages onto canvases and scans each page. Never uses camera.
 */
export async function scanUploadedCertificateFile(blob, mimeTypeHint = "") {
  const mime = (blob.type || mimeTypeHint || "").toLowerCase();
  const isPdf = mime.includes("pdf");

  if (isPdf) {
    const arrayBuffer = await blob.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const allResults = [];
    const seenData = new Set();

    const maxPages = Math.min(pdf.numPages, 20);
    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2.2 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d");

      await page.render({ canvasContext: ctx, viewport }).promise;
      const pageResults = await scanCanvasForAllQRs(canvas, pageNum);
      for (const r of pageResults) {
        if (!seenData.has(r.data)) {
          seenData.add(r.data);
          allResults.push(r);
        }
      }
    }

    return {
      pagesScanned: maxPages,
      results: allResults,
    };
  }

  // Image file (PNG, JPG, WEBP)
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image file"));
      el.src = objectUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);

    const results = await scanCanvasForAllQRs(canvas, 1);
    return {
      pagesScanned: 1,
      results,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
