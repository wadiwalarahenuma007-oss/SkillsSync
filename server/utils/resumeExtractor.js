const fs = require("fs");
const path = require("path");
const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");

const MAX_EXTRACTED_CHARS = 18000;

class ResumeExtractionError extends Error {
  constructor(message, statusCode = 422) {
    super(message);
    this.name = "ResumeExtractionError";
    this.statusCode = statusCode;
  }
}

function cleanExtractedText(raw = "") {
  return String(raw || "")
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^-- \d+ of \d+ --$/gm, "")
    .trim();
}

async function extractResumeTextFromFile(filePath, originalName = "") {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new ResumeExtractionError("Uploaded resume file could not be read.", 400);
  }

  const ext = path.extname(originalName || filePath).toLowerCase();
  const buffer = await fs.promises.readFile(filePath);
  if (!buffer || buffer.length === 0) {
    throw new ResumeExtractionError("Uploaded resume file is empty.", 400);
  }

  let rawText = "";

  if (ext === ".pdf") {
    let parser;
    try {
      parser = new PDFParse({ data: buffer });
      const parsed = await parser.getText();
      rawText = parsed?.text || "";
    } catch {
      throw new ResumeExtractionError(
        "Could not parse this PDF file. Please ensure it is a valid, non-corrupted PDF.",
        422
      );
    } finally {
      if (parser && typeof parser.destroy === "function") {
        await parser.destroy().catch(() => {});
      }
    }
  } else if (ext === ".docx") {
    try {
      const parsed = await mammoth.extractRawText({ buffer });
      rawText = parsed?.value || "";
    } catch {
      throw new ResumeExtractionError(
        "Could not parse this DOCX file. Please ensure it is a valid Word document.",
        422
      );
    }
  } else {
    throw new ResumeExtractionError("Resume must be a PDF or DOCX file.", 400);
  }

  const cleaned = cleanExtractedText(rawText);
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];

  if (cleaned.length < 60 || words.length < 10) {
    throw new ResumeExtractionError(
      "Could not extract enough readable text from this resume. Scanned image PDFs or blank files cannot be analyzed.",
      422
    );
  }

  return {
    text: cleaned.slice(0, MAX_EXTRACTED_CHARS),
    charCount: cleaned.length,
    wordCount: words.length,
    truncated: cleaned.length > MAX_EXTRACTED_CHARS,
    fileType: ext.replace(".", "").toUpperCase(),
  };
}

module.exports = {
  extractResumeTextFromFile,
  ResumeExtractionError,
};
