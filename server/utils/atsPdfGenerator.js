// Generates an ATS-friendly single-column A4 PDF (595.28 x 841.89 pt) using standard Type1 Helvetica fonts.

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 46;
const TOP_Y = 796;
const BOTTOM_Y = 48;
const MAX_WIDTH = PAGE_W - MARGIN_X * 2;

function toAsciiSafe(text) {
  return String(text || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/[^\x20-\x7E\r\n]/g, " ");
}

function escapePdfText(text) {
  return toAsciiSafe(text)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text, fontSize, maxWidthPt) {
  const clean = toAsciiSafe(text).replace(/\s+/g, " ").trim();
  if (!clean) return [];
  // Average character width factor for Helvetica (~0.51 * fontSize)
  const approxCharW = fontSize * 0.51;
  const maxChars = Math.max(18, Math.floor(maxWidthPt / approxCharW));
  const words = clean.split(" ");
  const lines = [];
  let line = "";

  for (const word of words) {
    if (!line) {
      line = word;
    } else if ((line + " " + word).length <= maxChars) {
      line += " " + word;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function normalizeBuilderData(raw = {}) {
  const p = raw.personal || {};
  return {
    personal: {
      fullName: String(p.fullName || "").trim(),
      email: String(p.email || "").trim(),
      phone: String(p.phone || "").trim(),
      location: String(p.location || "").trim(),
      linkedin: String(p.linkedin || "").trim(),
      github: String(p.github || "").trim(),
      portfolio: String(p.portfolio || "").trim(),
    },
    summary: String(raw.summary || "").trim(),
    education: Array.isArray(raw.education) ? raw.education : [],
    skills: Array.isArray(raw.skills) ? raw.skills.map((s) => String(s || "").trim()).filter(Boolean) : [],
    projects: Array.isArray(raw.projects) ? raw.projects : [],
    experience: Array.isArray(raw.experience) ? raw.experience : [],
    certifications: Array.isArray(raw.certifications) ? raw.certifications : [],
  };
}

function generateAtsPdfBuffer(rawBuilderData = {}) {
  const data = normalizeBuilderData(rawBuilderData);
  const pages = [[]];
  let pageIndex = 0;
  let y = TOP_Y;

  const ensureSpace = (neededPt) => {
    if (y - neededPt < BOTTOM_Y) {
      pages.push([]);
      pageIndex += 1;
      y = TOP_Y;
    }
  };

  const pushText = (text, { font = "F1", size = 10, x = MARGIN_X, color = "0 0 0" } = {}) => {
    const safe = escapePdfText(text);
    if (!safe) return;
    pages[pageIndex].push(
      `BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${safe}) Tj ET`
    );
  };

  const pushRule = () => {
    pages[pageIndex].push(
      `1.1 w 0.78 0.82 0.99 RG ${MARGIN_X.toFixed(2)} ${y.toFixed(2)} m ${(PAGE_W - MARGIN_X).toFixed(2)} ${y.toFixed(2)} l S`
    );
  };

  const pushAccentStrip = () => {
    pages[pageIndex].push(
      `0.31 0.27 0.90 rg 0 ${(PAGE_H - 5).toFixed(2)} ${(PAGE_W * 0.66).toFixed(2)} 5 re f`
    );
    pages[pageIndex].push(
      `0.02 0.71 0.83 rg ${(PAGE_W * 0.66).toFixed(2)} ${(PAGE_H - 5).toFixed(2)} ${(PAGE_W * 0.34).toFixed(2)} 5 re f`
    );
  };

  const addSectionHeading = (title) => {
    ensureSpace(28);
    y -= 8;
    pages[pageIndex].push(`0.05 0.45 0.56 rg ${MARGIN_X.toFixed(2)} ${(y - 1.5).toFixed(2)} 3.2 10.5 re f`);
    pushText(String(title).toUpperCase(), { font: "F2", size: 10.5, x: MARGIN_X + 7, color: "0.26 0.22 0.79" });
    y -= 5;
    pushRule();
    y -= 13;
  };

  const addParagraph = (text, { font = "F1", size = 9.8, indent = 0, leading = 13.5, color = "0.18 0.21 0.27" } = {}) => {
    const paragraphs = String(text || "").split(/\r?\n/);
    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) {
        y -= 4;
        continue;
      }
      const lines = wrapText(trimmed, size, MAX_WIDTH - indent);
      for (const line of lines) {
        ensureSpace(leading + 2);
        pushText(line, { font, size, x: MARGIN_X + indent, color });
        y -= leading;
      }
    }
  };

  // Header: Top accent bar + Name + contact lines
  pushAccentStrip();
  const displayName = data.personal.fullName || "SkillSync Candidate";
  pushText(displayName, { font: "F2", size: 19, color: "0.12 0.11 0.29" });
  y -= 18;

  const contactParts = [
    data.personal.email,
    data.personal.phone,
    data.personal.location,
  ].filter(Boolean);
  if (contactParts.length > 0) {
    addParagraph(contactParts.join("  |  "), { size: 9.5, leading: 13 });
  }

  const linkParts = [
    data.personal.linkedin,
    data.personal.github,
    data.personal.portfolio,
  ].filter(Boolean);
  if (linkParts.length > 0) {
    addParagraph(linkParts.join("  |  "), { size: 9, leading: 12.5, color: "0.05 0.45 0.56" });
  }

  y -= 2;

  if (data.summary) {
    addSectionHeading("Professional Summary");
    addParagraph(data.summary);
  }

  if (data.skills.length > 0) {
    addSectionHeading("Technical Skills");
    addParagraph(data.skills.join("  -  "), { font: "F2", size: 9.6, color: "0.26 0.22 0.79" });
  }

  const validExperience = data.experience.filter(
    (e) => e && (e.role || e.company || e.responsibilities)
  );
  if (validExperience.length > 0) {
    addSectionHeading("Experience");
    for (const exp of validExperience) {
      ensureSpace(30);
      const header = [exp.role, exp.company].filter(Boolean).join(" - ");
      const meta = exp.duration ? `${header} (${exp.duration})` : header;
      addParagraph(meta, { font: "F2", size: 10.2, leading: 13.5, color: "0.08 0.1 0.15" });
      if (exp.responsibilities) {
        for (const bullet of String(exp.responsibilities).split(/\r?\n/).filter((l) => l.trim())) {
          addParagraph(`- ${bullet.replace(/^[-*]\s*/, "").trim()}`, { indent: 10, leading: 13 });
        }
      }
      y -= 4;
    }
  }

  const validProjects = data.projects.filter(
    (pr) => pr && (pr.name || pr.description || pr.technologies)
  );
  if (validProjects.length > 0) {
    addSectionHeading("Projects");
    for (const pr of validProjects) {
      ensureSpace(28);
      const titleLine = [pr.name, pr.technologies ? `[${pr.technologies}]` : ""].filter(Boolean).join(" ");
      addParagraph(titleLine, { font: "F2", size: 10.2, leading: 13.5, color: "0.08 0.1 0.15" });
      if (pr.description) {
        addParagraph(pr.description, { indent: 8, leading: 13 });
      }
      if (pr.link) {
        addParagraph(`Link: ${pr.link}`, { indent: 8, size: 9, leading: 12.5, color: "0.25 0.29 0.36" });
      }
      y -= 4;
    }
  }

  const validEducation = data.education.filter(
    (ed) => ed && (ed.institution || ed.degree || ed.fieldOfStudy)
  );
  if (validEducation.length > 0) {
    addSectionHeading("Education");
    for (const ed of validEducation) {
      ensureSpace(24);
      const degreeLine = [ed.degree, ed.fieldOfStudy].filter(Boolean).join(" in ");
      const dates = [ed.startYear, ed.endYear].filter(Boolean).join(" - ");
      const line1 = [ed.institution, dates ? `(${dates})` : ""].filter(Boolean).join(" ");
      addParagraph(line1, { font: "F2", size: 10.2, leading: 13.5, color: "0.08 0.1 0.15" });
      const line2 = [degreeLine, ed.grade ? `Grade/CGPA: ${ed.grade}` : ""].filter(Boolean).join(" | ");
      if (line2) addParagraph(line2, { indent: 8, leading: 13 });
      y -= 3;
    }
  }

  const validCerts = data.certifications.filter((c) => c && (c.name || c.organization));
  if (validCerts.length > 0) {
    addSectionHeading("Certifications");
    for (const cert of validCerts) {
      const line = [
        cert.name,
        cert.organization,
        cert.completionDate ? `(${cert.completionDate})` : "",
      ]
        .filter(Boolean)
        .join(" - ");
      addParagraph(`- ${line}`, { indent: 6, leading: 13 });
    }
  }

  // Assemble valid PDF-1.4 object table
  const objects = [];
  const pageObjIds = [];
  const contentObjIds = [];
  let nextObjId = 5; // 1 Catalog, 2 Pages, 3 Helvetica, 4 Helvetica-Bold

  for (const pageCmds of pages) {
    const contentId = nextObjId++;
    const pageId = nextObjId++;
    contentObjIds.push({ id: contentId, stream: pageCmds.join("\n") });
    pageObjIds.push({ id: pageId, contentId });
  }

  objects[1] = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((p) => `${p.id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>\nendobj\n`;
  objects[3] = "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";
  objects[4] = "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n";

  for (const c of contentObjIds) {
    const byteLen = Buffer.byteLength(c.stream, "utf8");
    objects[c.id] = `${c.id} 0 obj\n<< /Length ${byteLen} >>\nstream\n${c.stream}\nendstream\nendobj\n`;
  }

  for (const p of pageObjIds) {
    objects[p.id] =
      `${p.id} 0 obj\n` +
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${p.contentId} 0 R >>\n` +
      `endobj\n`;
  }

  const chunks = ["%PDF-1.4\n"];
  const offsets = [0];
  let cursor = Buffer.byteLength(chunks[0], "utf8");

  for (let i = 1; i < objects.length; i++) {
    offsets[i] = cursor;
    chunks.push(objects[i]);
    cursor += Buffer.byteLength(objects[i], "utf8");
  }

  const xrefOffset = cursor;
  const xrefLines = [`xref\n0 ${objects.length}\n0000000000 65535 f \n`];
  for (let i = 1; i < objects.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  chunks.push(xrefLines.join(""));
  chunks.push(`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return Buffer.from(chunks.join(""), "utf8");
}

module.exports = {
  generateAtsPdfBuffer,
  normalizeBuilderData,
};
