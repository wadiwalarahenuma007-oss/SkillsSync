import { toPng, toJpeg } from "html-to-image";
import { jsPDF } from "jspdf";

const CERT_WIDTH = 1000;
const CERT_HEIGHT = 680;

async function waitForImages(node) {
  const imgs = Array.from(node.querySelectorAll("img"));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise((resolve) => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
      });
    })
  );
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
}

export async function downloadCertificateAs(elementNode, certificateId, format = "pdf") {
  if (!elementNode) {
    throw new Error("Certificate preview element is not ready.");
  }

  await waitForImages(elementNode);

  const safeId = (certificateId || "SkillSync-Certificate").replace(/[^A-Za-z0-9_-]/g, "_");
  const normalizedFormat = String(format).toLowerCase();

  const commonOptions = {
    width: CERT_WIDTH,
    height: CERT_HEIGHT,
    pixelRatio: 3,
    backgroundColor: "#ffffff",
    style: {
      transform: "none",
      margin: "0",
    },
  };

  if (normalizedFormat === "png") {
    const dataUrl = await toPng(elementNode, commonOptions);
    triggerDownload(dataUrl, `${safeId}.png`);
    return;
  }

  if (normalizedFormat === "jpeg" || normalizedFormat === "jpg") {
    const dataUrl = await toJpeg(elementNode, { ...commonOptions, quality: 0.96 });
    triggerDownload(dataUrl, `${safeId}.jpg`);
    return;
  }

  if (normalizedFormat === "pdf") {
    const pngDataUrl = await toPng(elementNode, commonOptions);
    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "px",
      format: [CERT_WIDTH, CERT_HEIGHT],
      compress: true,
    });
    pdf.addImage(pngDataUrl, "PNG", 0, 0, CERT_WIDTH, CERT_HEIGHT, undefined, "FAST");
    pdf.save(`${safeId}.pdf`);
    return;
  }

  throw new Error(`Unsupported download format: ${format}`);
}

function triggerDownload(dataUrl, filename) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
