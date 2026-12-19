import { jsPDF } from "jspdf";

const PAGE_WIDTH = 210; // A4 mm
const PAGE_HEIGHT = 297; // A4 mm
const MARGIN_X = 16;
const TOP_Y = 18;
const BOTTOM_MARGIN = 16;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const COLOR_INDIGO_DARK = [30, 27, 75];
const COLOR_INDIGO_ACCENT = [67, 56, 202];
const COLOR_INDIGO_BRIGHT = [79, 70, 229];
const COLOR_TEAL_ACCENT = [14, 116, 144];
const COLOR_CYAN_BRIGHT = [6, 182, 212];
const COLOR_RULE = [199, 210, 254];
const COLOR_BODY = [30, 41, 59];

function safePdfText(val) {
  return String(val || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .trim();
}

export function downloadStudioResumePdf(resumeTitle, rawData = {}) {
  const personal = rawData.personal || {};
  const summary = safePdfText(rawData.summary);
  const skills = Array.isArray(rawData.skills)
    ? rawData.skills.map((s) => safePdfText(s)).filter(Boolean)
    : [];
  const education = Array.isArray(rawData.education)
    ? rawData.education.filter((e) => e && (e.institution || e.degree || e.fieldOfStudy || e.grade))
    : [];
  const projects = Array.isArray(rawData.projects)
    ? rawData.projects.filter((p) => p && (p.name || p.description || p.technologies || p.link))
    : [];
  const experience = Array.isArray(rawData.experience)
    ? rawData.experience.filter((ex) => ex && (ex.company || ex.role || ex.duration || ex.responsibilities))
    : [];
  const certifications = Array.isArray(rawData.certifications)
    ? rawData.certifications.filter((c) => c && (c.name || c.organization || c.completionDate))
    : [];

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  // Top two-tone ATS accent bar matching preview
  pdf.setFillColor(...COLOR_INDIGO_BRIGHT);
  pdf.rect(0, 0, PAGE_WIDTH * 0.66, 1.8, "F");
  pdf.setFillColor(...COLOR_CYAN_BRIGHT);
  pdf.rect(PAGE_WIDTH * 0.66, 0, PAGE_WIDTH * 0.34, 1.8, "F");

  let y = TOP_Y;

  const ensureSpace = (neededMm) => {
    if (y + neededMm > PAGE_HEIGHT - BOTTOM_MARGIN) {
      pdf.addPage("a4", "portrait");
      pdf.setFillColor(...COLOR_INDIGO_BRIGHT);
      pdf.rect(0, 0, PAGE_WIDTH * 0.66, 1.4, "F");
      pdf.setFillColor(...COLOR_CYAN_BRIGHT);
      pdf.rect(PAGE_WIDTH * 0.66, 0, PAGE_WIDTH * 0.34, 1.4, "F");
      y = TOP_Y;
    }
  };

  const writeWrapped = (
    text,
    { fontStyle = "normal", fontSize = 10, lineHeight = 4.6, x = MARGIN_X, color = COLOR_BODY } = {}
  ) => {
    const clean = safePdfText(text);
    if (!clean) return;
    pdf.setFont("helvetica", fontStyle);
    pdf.setFontSize(fontSize);
    pdf.setTextColor(color[0], color[1], color[2]);

    const paragraphs = clean.split(/\r?\n/);
    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) {
        y += 2;
        continue;
      }
      const lines = pdf.splitTextToSize(trimmed, CONTENT_WIDTH - (x - MARGIN_X));
      for (const line of lines) {
        ensureSpace(lineHeight + 1);
        pdf.text(line, x, y);
        y += lineHeight;
      }
    }
  };

  const addSection = (heading) => {
    ensureSpace(12);
    y += 3.2;
    pdf.setFillColor(...COLOR_TEAL_ACCENT);
    pdf.rect(MARGIN_X, y - 3.3, 1.2, 3.8, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10.5);
    pdf.setTextColor(...COLOR_INDIGO_ACCENT);
    pdf.text(heading.toUpperCase(), MARGIN_X + 2.8, y);
    y += 1.6;
    pdf.setDrawColor(...COLOR_RULE);
    pdf.setLineWidth(0.45);
    pdf.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
    y += 5;
  };

  // Header band with subtle indigo/teal tint
  const contactItems = [
    safePdfText(personal.email),
    safePdfText(personal.phone),
    safePdfText(personal.location),
  ].filter(Boolean);
  const linkItems = [
    safePdfText(personal.linkedin),
    safePdfText(personal.github),
    safePdfText(personal.portfolio),
  ].filter(Boolean);

  const headerLines = (contactItems.length > 0 ? 1 : 0) + (linkItems.length > 0 ? 1 : 0);
  const headerBoxH = 11.5 + headerLines * 4.8;
  pdf.setFillColor(245, 247, 255);
  pdf.rect(MARGIN_X, y - 6.5, CONTENT_WIDTH, headerBoxH, "F");
  pdf.setFillColor(...COLOR_INDIGO_BRIGHT);
  pdf.rect(MARGIN_X, y - 6.5, 1.3, headerBoxH, "F");

  const displayName = safePdfText(personal.fullName) || "Candidate Name";
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18.5);
  pdf.setTextColor(...COLOR_INDIGO_DARK);
  pdf.text(displayName, MARGIN_X + 4, y);
  y += 6;

  if (contactItems.length > 0) {
    writeWrapped(contactItems.join("  |  "), {
      x: MARGIN_X + 4,
      fontSize: 9.4,
      lineHeight: 4.4,
      color: COLOR_BODY,
    });
  }

  if (linkItems.length > 0) {
    writeWrapped(linkItems.join("  |  "), {
      x: MARGIN_X + 4,
      fontSize: 8.9,
      lineHeight: 4.2,
      color: COLOR_TEAL_ACCENT,
    });
  }

  y += 2;

  // Professional Summary
  if (summary) {
    addSection("Professional Summary");
    writeWrapped(summary, { fontSize: 9.8, lineHeight: 4.5 });
  }

  // Technical Skills
  if (skills.length > 0) {
    addSection("Technical Skills");
    writeWrapped(skills.join("  •  "), {
      fontStyle: "bold",
      fontSize: 9.6,
      lineHeight: 4.6,
      color: COLOR_INDIGO_ACCENT,
    });
  }

  const writeEntryRow = (titleText, rightMeta = "") => {
    const titleClean = safePdfText(titleText);
    const metaClean = safePdfText(rightMeta);
    ensureSpace(8);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10.2);
    pdf.setTextColor(...COLOR_INDIGO_DARK);

    if (!metaClean) {
      writeWrapped(titleClean, { fontStyle: "bold", fontSize: 10.2, lineHeight: 4.5, color: COLOR_INDIGO_DARK });
      return;
    }

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.6);
    const metaWidth = pdf.getTextWidth(metaClean);
    const maxTitleW = Math.max(70, CONTENT_WIDTH - metaWidth - 6);
    pdf.setFontSize(10.2);
    const titleLines = pdf.splitTextToSize(titleClean, maxTitleW);

    pdf.setTextColor(...COLOR_INDIGO_DARK);
    pdf.text(titleLines[0] || "", MARGIN_X, y);
    pdf.setFontSize(8.6);
    pdf.setTextColor(...COLOR_TEAL_ACCENT);
    pdf.text(metaClean, PAGE_WIDTH - MARGIN_X, y, { align: "right" });
    y += 4.6;

    if (titleLines.length > 1) {
      pdf.setFontSize(10.2);
      pdf.setTextColor(...COLOR_INDIGO_DARK);
      for (let i = 1; i < titleLines.length; i += 1) {
        ensureSpace(5);
        pdf.text(titleLines[i], MARGIN_X, y);
        y += 4.5;
      }
    }
  };

  // Experience
  if (experience.length > 0) {
    addSection("Experience");
    for (const exp of experience) {
      ensureSpace(12);
      const rolePart = safePdfText(exp.role);
      const compPart = safePdfText(exp.company);
      const durPart = safePdfText(exp.duration);
      const titleLine = [rolePart, compPart].filter(Boolean).join(" - ");
      writeEntryRow(titleLine, durPart);
      if (exp.responsibilities) {
        const lines = safePdfText(exp.responsibilities)
          .split(/\r?\n/)
          .map((l) => l.replace(/^[-*]\s*/, "").trim())
          .filter(Boolean);
        for (const bullet of lines) {
          writeWrapped(`- ${bullet}`, { x: MARGIN_X + 3, fontSize: 9.5, lineHeight: 4.4 });
        }
      }
      y += 2.2;
    }
  }

  // Projects
  if (projects.length > 0) {
    addSection("Projects");
    for (const pr of projects) {
      ensureSpace(12);
      const titlePart = safePdfText(pr.name);
      const techPart = safePdfText(pr.technologies);
      writeEntryRow(titlePart, techPart);
      if (pr.description) {
        writeWrapped(pr.description, { x: MARGIN_X + 2.5, fontSize: 9.5, lineHeight: 4.4 });
      }
      if (pr.link) {
        writeWrapped(`Link: ${safePdfText(pr.link)}`, {
          x: MARGIN_X + 2.5,
          fontSize: 8.8,
          lineHeight: 4.2,
          color: COLOR_TEAL_ACCENT,
        });
      }
      y += 2.2;
    }
  }

  // Education
  if (education.length > 0) {
    addSection("Education");
    for (const ed of education) {
      ensureSpace(11);
      const inst = safePdfText(ed.institution);
      const dates = [safePdfText(ed.startYear), safePdfText(ed.endYear)].filter(Boolean).join(" - ");
      writeEntryRow(inst, dates);
      const degreeLine = [safePdfText(ed.degree), safePdfText(ed.fieldOfStudy)]
        .filter(Boolean)
        .join(" in ");
      const subParts = [degreeLine, ed.grade ? `Grade/CGPA: ${safePdfText(ed.grade)}` : ""].filter(
        Boolean
      );
      if (subParts.length > 0) {
        writeWrapped(subParts.join("  |  "), { x: MARGIN_X + 2.5, fontSize: 9.5, lineHeight: 4.4 });
      }
      y += 2;
    }
  }

  // Certifications
  if (certifications.length > 0) {
    addSection("Certifications");
    for (const cert of certifications) {
      const left = [safePdfText(cert.name), safePdfText(cert.organization)].filter(Boolean).join(" - ");
      writeEntryRow(left, safePdfText(cert.completionDate));
    }
  }

  const slug =
    safePdfText(resumeTitle || personal.fullName || "SkillSync-Resume")
      .replace(/[^A-Za-z0-9_-]+/g, "_")
      .replace(/^_|_$/g, "") || "SkillSync_Resume";
  pdf.save(`${slug}.pdf`);
}
