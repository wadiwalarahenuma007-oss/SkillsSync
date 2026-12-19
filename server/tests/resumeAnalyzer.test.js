require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const http = require("http");
const zlib = require("zlib");
const express = require("express");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const authRoutes = require("../routes/authRoutes");
const placementRoutes = require("../routes/placementRoutes");
const { ANALYZER_TEMP_DIR } = require("../middleware/uploadMiddleware");
const { generateAtsPdfBuffer } = require("../utils/atsPdfGenerator");
const { setAiResumeAnalyzerFn } = require("../utils/aiResumeAnalyzer");

let mongoServer;
let httpServer;
let baseUrl;
let prevGemini;
let prevOpenAi;
let prevGroq;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/uploads/analyzer-temp", (req, res) => {
    res.status(403).json({ success: false, message: "Access denied" });
  });
  app.use("/api/auth", authRoutes);
  app.use("/api/placement", placementRoutes);
  app.use((err, req, res, next) => {
    if (!err) return next();
    const isSizeErr = err.code === "LIMIT_FILE_SIZE";
    const status = isSizeErr || err.name === "MulterError" || /must be|allowed/i.test(err.message) ? 400 : 500;
    res.status(status).json({
      success: false,
      message: isSizeErr ? "File size must be 5 MB or less." : err.message || "Error",
    });
  });
  return app;
}

function extractTokenCookie(res) {
  const setCookie = res.headers.get("set-cookie") || "";
  const match = setCookie.match(/token=([^;]+)/);
  return match ? `token=${match[1]}` : "";
}

// Minimal CRC32 + Stored ZIP builder to generate a real valid DOCX file for mammoth extraction tests
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createMinimalDocxBuffer(paragraphText) {
  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    "</Types>";

  const relsXml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    "</Relationships>";

  const escaped = String(paragraphText)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const docXml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    "<w:body><w:p><w:r><w:t>" +
    escaped +
    "</w:t></w:r></w:p></w:body></w:document>";

  const entries = [
    { name: "[Content_Types].xml", data: Buffer.from(contentTypesXml, "utf8") },
    { name: "_rels/.rels", data: Buffer.from(relsXml, "utf8") },
    { name: "word/document.xml", data: Buffer.from(docXml, "utf8") },
  ];

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const compressed = zlib.deflateRawSync(entry.data);
    const checksum = crc32(entry.data);

    const localHdr = Buffer.alloc(30 + nameBuf.length);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(0, 6);
    localHdr.writeUInt16LE(8, 8);
    localHdr.writeUInt16LE(0, 10);
    localHdr.writeUInt16LE(0, 12);
    localHdr.writeUInt32LE(checksum, 14);
    localHdr.writeUInt32LE(compressed.length, 18);
    localHdr.writeUInt32LE(entry.data.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);
    nameBuf.copy(localHdr, 30);

    localParts.push(localHdr, compressed);

    const centralHdr = Buffer.alloc(46 + nameBuf.length);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);
    centralHdr.writeUInt16LE(0, 8);
    centralHdr.writeUInt16LE(8, 10);
    centralHdr.writeUInt16LE(0, 12);
    centralHdr.writeUInt16LE(0, 14);
    centralHdr.writeUInt32LE(checksum, 16);
    centralHdr.writeUInt32LE(compressed.length, 20);
    centralHdr.writeUInt32LE(entry.data.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);
    centralHdr.writeUInt16LE(0, 32);
    centralHdr.writeUInt16LE(0, 34);
    centralHdr.writeUInt16LE(0, 36);
    centralHdr.writeUInt32LE(0, 38);
    centralHdr.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHdr, 46);

    centralParts.push(centralHdr);
    offset += localHdr.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

test.before(async () => {
  if (!process.env.JWT_SECRET) process.env.JWT_SECRET = "test_jwt_secret_skillsync";
  prevGemini = process.env.GEMINI_API_KEY;
  prevOpenAi = process.env.OPENAI_API_KEY;
  prevGroq = process.env.GROQ_API_KEY;

  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const app = buildApp();
  httpServer = http.createServer(app);
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

test.after(async () => {
  setAiResumeAnalyzerFn(null);
  if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = prevGemini;
  if (prevOpenAi === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = prevOpenAi;
  if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = prevGroq;

  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

test("AI Resume Analyzer: Security, PDF/DOCX extraction, missing AI config, target role & temp cleanup", async () => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.GROQ_API_KEY;
  setAiResumeAnalyzerFn(null);

  // Register Student & Company Recruiter
  const stuReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Neha Analyzer",
      email: "neha.analyzer@skillsync.test",
      password: "Password123!",
      role: "student",
    }),
  });
  const stuCookie = extractTokenCookie(stuReg);

  const coReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Co User",
      email: "co.analyzer@skillsync.test",
      password: "Password123!",
      role: "company",
      companyName: "Nova",
    }),
  });
  const coCookie = extractTokenCookie(coReg);

  // 1. Auth & Role Guards + Static Temp Dir Protection
  assert.equal((await fetch(`${baseUrl}/api/placement/resume-analyzer/status`)).status, 401);
  assert.equal(
    (await fetch(`${baseUrl}/api/placement/resume-analyzer/status`, { headers: { Cookie: coCookie } })).status,
    403
  );
  assert.equal((await fetch(`${baseUrl}/uploads/analyzer-temp/secret.pdf`)).status, 403);

  // 2. Missing AI Configuration returns configured:false and 503 (never fake scores), cleaning temp file
  const statusNoKey = await (
    await fetch(`${baseUrl}/api/placement/resume-analyzer/status`, { headers: { Cookie: stuCookie } })
  ).json();
  assert.equal(statusNoKey.configured, false);

  const samplePdf = generateAtsPdfBuffer({
    personal: { fullName: "Neha Sharma", email: "neha@skillsync.test", phone: "+91 9876543210" },
    summary: "Full Stack Developer experienced in React, Node.js, Express, and MongoDB Atlas APIs.",
    skills: ["React", "Node.js", "Express", "MongoDB"],
    education: [{ institution: "VNSGU", degree: "BCA", startYear: "2023", endYear: "2026" }],
  });

  const beforeTempCount = fs.readdirSync(ANALYZER_TEMP_DIR).length;

  const fdNoAi = new FormData();
  fdNoAi.append("resume", new Blob([samplePdf], { type: "application/pdf" }), "neha-resume.pdf");
  const resNoAi = await fetch(`${baseUrl}/api/placement/resume-analyzer/analyze`, {
    method: "POST",
    headers: { Cookie: stuCookie },
    body: fdNoAi,
  });
  assert.equal(resNoAi.status, 503);
  const jsonNoAi = await resNoAi.json();
  assert.equal(jsonNoAi.code, "AI_NOT_CONFIGURED");
  assert.equal(fs.readdirSync(ANALYZER_TEMP_DIR).length, beforeTempCount);

  // 3. Invalid file format rejected (.txt) & oversized file (>5MB) rejected
  const fdTxt = new FormData();
  fdTxt.append("resume", new Blob(["plain text resume"], { type: "text/plain" }), "resume.txt");
  const resTxt = await fetch(`${baseUrl}/api/placement/resume-analyzer/analyze`, {
    method: "POST",
    headers: { Cookie: stuCookie },
    body: fdTxt,
  });
  assert.equal(resTxt.status, 400);

  const bigBuf = Buffer.alloc(5 * 1024 * 1024 + 512, 65);
  const fdBig = new FormData();
  fdBig.append("resume", new Blob([bigBuf], { type: "application/pdf" }), "huge.pdf");
  const resBig = await fetch(`${baseUrl}/api/placement/resume-analyzer/analyze`, {
    method: "POST",
    headers: { Cookie: stuCookie },
    body: fdBig,
  });
  assert.equal(resBig.status, 400);

  // 4. Empty/too-short PDF text rejected cleanly + temp cleaned up
  const tinyPdf = generateAtsPdfBuffer({
    personal: { fullName: "Hi", email: "a@b.c" },
  });
  const fdTiny = new FormData();
  fdTiny.append("resume", new Blob([tinyPdf], { type: "application/pdf" }), "tiny.pdf");
  const resTiny = await fetch(`${baseUrl}/api/placement/resume-analyzer/analyze`, {
    method: "POST",
    headers: { Cookie: stuCookie },
    body: fdTiny,
  });
  assert.equal(resTiny.status, 422);
  assert.equal(fs.readdirSync(ANALYZER_TEMP_DIR).length, beforeTempCount);

  // 5. Real PDF Extraction + Target Job Role AI Analysis
  let seenPromptInput = null;
  setAiResumeAnalyzerFn(async ({ resumeText, targetJobRole }) => {
    seenPromptInput = { resumeText, targetJobRole };
    return {
      overallScore: 84,
      summaryVerdict: "Strong early-career MERN developer resume tailored well for Full Stack roles.",
      atsCompatibility: {
        score: 88,
        status: "Strong",
        structureCheck: "Clean single-column structure readable by ATS parsers.",
        sectionHeadingsFound: ["Professional Summary", "Technical Skills", "Education"],
        missingSections: ["Projects", "Experience"],
        formattingIssues: [],
        missingInformation: ["GitHub or Portfolio link"],
      },
      strengths: ["Clear technical stack including React and Node.js", "Valid contact header"],
      areasForImprovement: ["Add quantified project achievements", "Include GitHub URL"],
      skillsAnalysis: {
        technicalSkills: ["React", "Node.js", "Express", "MongoDB"],
        softSkills: ["Problem Solving"],
        missingSkills: ["TypeScript", "Docker", "Unit Testing"],
        roleRelevanceSummary: "Matches core MERN backend/frontend skills for Full Stack Developer.",
      },
      improvementSuggestions: {
        actionableRecommendations: ["Add 2 full-stack projects with measurable impact metrics."],
        summaryRewriteTip: "Lead with years/projects built and key API/UI performance outcomes.",
        projectDescriptionTips: ["Mention latency, users served, or test coverage."],
        repetitiveOrUnnecessaryContent: [],
      },
    };
  });

  const fdPdf = new FormData();
  fdPdf.append("resume", new Blob([samplePdf], { type: "application/pdf" }), "neha-fullstack.pdf");
  fdPdf.append("targetJobRole", "Full Stack Developer");
  const resPdf = await fetch(`${baseUrl}/api/placement/resume-analyzer/analyze`, {
    method: "POST",
    headers: { Cookie: stuCookie },
    body: fdPdf,
  });
  assert.equal(resPdf.status, 200);
  const jsonPdf = await resPdf.json();
  assert.equal(jsonPdf.success, true);
  assert.equal(jsonPdf.analysis.overallScore, 84);
  assert.equal(jsonPdf.analysis.atsCompatibility.score, 88);
  assert.deepEqual(jsonPdf.analysis.skillsAnalysis.missingSkills, ["TypeScript", "Docker", "Unit Testing"]);
  assert.equal(jsonPdf.fileMeta.fileType, "PDF");
  assert.equal(jsonPdf.fileMeta.targetJobRole, "Full Stack Developer");
  assert.match(seenPromptInput.resumeText, /Neha Sharma/);
  assert.match(seenPromptInput.resumeText, /MongoDB/);
  assert.equal(seenPromptInput.targetJobRole, "Full Stack Developer");
  assert.equal(fs.readdirSync(ANALYZER_TEMP_DIR).length, beforeTempCount);

  // 6. Real DOCX Extraction + Analysis + Temp Cleanup
  const docxBuf = createMinimalDocxBuffer(
    "Aarav Patel Backend Engineer skills Python Django PostgreSQL Docker REST APIs experience built microservices and automated CI pipelines."
  );
  const fdDocx = new FormData();
  fdDocx.append(
    "resume",
    new Blob([docxBuf], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }),
    "aarav-backend.docx"
  );
  fdDocx.append("targetJobRole", "Backend Developer");

  const resDocx = await fetch(`${baseUrl}/api/placement/resume-analyzer/analyze`, {
    method: "POST",
    headers: { Cookie: stuCookie },
    body: fdDocx,
  });
  assert.equal(resDocx.status, 200);
  const jsonDocx = await resDocx.json();
  assert.equal(jsonDocx.fileMeta.fileType, "DOCX");
  assert.match(seenPromptInput.resumeText, /PostgreSQL/);
  assert.equal(seenPromptInput.targetJobRole, "Backend Developer");
  assert.equal(fs.readdirSync(ANALYZER_TEMP_DIR).length, beforeTempCount);

  // 7. AI provider failure cleans up temp file and never crashes
  setAiResumeAnalyzerFn(async () => {
    throw new Error("Simulated upstream error");
  });
  const fdFail = new FormData();
  fdFail.append("resume", new Blob([samplePdf], { type: "application/pdf" }), "fail.pdf");
  const resFail = await fetch(`${baseUrl}/api/placement/resume-analyzer/analyze`, {
    method: "POST",
    headers: { Cookie: stuCookie },
    body: fdFail,
  });
  assert.equal(resFail.status, 500);
  assert.equal(fs.readdirSync(ANALYZER_TEMP_DIR).length, beforeTempCount);
});
