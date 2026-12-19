require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const express = require("express");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const authRoutes = require("../routes/authRoutes");
const placementRoutes = require("../routes/placementRoutes");

let mongoServer;
let httpServer;
let baseUrl;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/auth", authRoutes);
  app.use("/api/placement", placementRoutes);
  return app;
}

function extractTokenCookie(res) {
  const setCookie = res.headers.get("set-cookie") || "";
  const match = setCookie.match(/token=([^;]+)/);
  return match ? `token=${match[1]}` : "";
}

async function apiJson(method, urlPath, { body, cookie } = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, res };
}

test.before(async () => {
  if (!process.env.JWT_SECRET) process.env.JWT_SECRET = "test_jwt_secret_skillsync";
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const app = buildApp();
  httpServer = http.createServer(app);
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${portAddress(httpServer)}`;
});

function portAddress(srv) {
  return srv.address().port;
}

test.after(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

test("Resume Studio: Student CRUD, Career Profile prefill, User Ownership & ATS PDF Download", async () => {
  // 1. Register Student A, Student B, and Company Recruiter
  const regA = await apiJson("POST", "/api/auth/register", {
    body: { name: "Aarav Verma", email: "aarav.studio@skillsync.test", password: "Password123!", role: "student" },
  });
  assert.equal(regA.status, 201);
  const cookieA = extractTokenCookie(regA.res);

  const regB = await apiJson("POST", "/api/auth/register", {
    body: { name: "Other Student", email: "other.studio@skillsync.test", password: "Password123!", role: "student" },
  });
  assert.equal(regB.status, 201);
  const cookieB = extractTokenCookie(regB.res);

  const regCo = await apiJson("POST", "/api/auth/register", {
    body: {
      name: "Recruiter",
      email: "recruiter.studio@skillsync.test",
      password: "Password123!",
      role: "company",
      companyName: "TechCorp",
    },
  });
  assert.equal(regCo.status, 201);
  const cookieCo = extractTokenCookie(regCo.res);

  // Unauthenticated & Company blocked from student Resume Studio
  assert.equal((await apiJson("GET", "/api/placement/resume-studio")).status, 401);
  assert.equal((await apiJson("GET", "/api/placement/resume-studio", { cookie: cookieCo })).status, 403);

  // 2. Career Profile prefill is loaded cleanly
  await apiJson("PUT", "/api/placement/profile", {
    cookie: cookieA,
    body: { location: "Surat, India", bio: "Passionate MERN Developer", careerSkills: ["React", "Node.js"] },
  });
  const studioInit = await apiJson("GET", "/api/placement/resume-studio", { cookie: cookieA });
  assert.equal(studioInit.status, 200);
  assert.equal(studioInit.data.prefill.personal.fullName, "Aarav Verma");
  assert.equal(studioInit.data.prefill.personal.location, "Surat, India");
  assert.deepEqual(studioInit.data.prefill.skills, ["React", "Node.js"]);

  // 3. Form validation enforces required title, name, and valid email
  const invalidRes = await apiJson("POST", "/api/placement/resume-studio", {
    cookie: cookieA,
    body: {
      title: "Bad Resume",
      builderData: { personal: { fullName: "Aarav Verma", email: "not-an-email" } },
    },
  });
  assert.equal(invalidRes.status, 400);

  // 4. Create Resume Studio resume with multiple entries
  const createRes = await apiJson("POST", "/api/placement/resume-studio", {
    cookie: cookieA,
    body: {
      title: "MERN Developer Resume",
      builderData: {
        personal: {
          fullName: "Aarav Verma",
          email: "aarav.studio@skillsync.test",
          phone: "+91 9876543210",
          location: "Surat, India",
          linkedin: "https://linkedin.com/in/aarav",
          github: "https://github.com/aarav",
          portfolio: "https://aarav.dev",
        },
        summary: "Full-stack MERN developer experienced in scalable REST APIs and accessible React UIs.",
        skills: ["React", "Node.js", "Express", "MongoDB"],
        education: [
          {
            institution: "VNSGU",
            degree: "BCA",
            fieldOfStudy: "Computer Applications",
            startYear: "2023",
            endYear: "2026",
            grade: "8.8 CGPA",
          },
        ],
        projects: [
          {
            name: "SkillSync Unified Portal",
            technologies: "React, Express, MongoDB",
            description: "Built mentorship and placement platform with ATS resume tools.",
            link: "https://github.com/aarav/skillsync",
          },
        ],
        experience: [
          {
            company: "Tech Nova",
            role: "Web Intern",
            duration: "Jun 2025 - Aug 2025",
            responsibilities: "Implemented REST endpoints\nOptimized MongoDB queries",
          },
        ],
        certifications: [
          { name: "Full Stack MERN", organization: "SkillSync", completionDate: "Nov 2026" },
        ],
      },
    },
  });
  assert.equal(createRes.status, 201);
  const resumeId = createRes.data.resume.id;
  assert.equal(createRes.data.resume.source, "builder");
  assert.equal(createRes.data.resume.title, "MERN Developer Resume");

  // 5. Edit saved resume cleanly
  const updateRes = await apiJson("PUT", `/api/placement/resume-studio/${resumeId}`, {
    cookie: cookieA,
    body: {
      title: "Senior Intern MERN Resume",
      builderData: {
        ...createRes.data.resume.builderData,
        skills: ["React", "Node.js", "Express", "MongoDB", "TypeScript"],
      },
    },
  });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.data.resume.title, "Senior Intern MERN Resume");
  assert.equal(updateRes.data.resume.builderData.skills.includes("TypeScript"), true);

  // 6. User ownership isolation checks
  const listB = await apiJson("GET", "/api/placement/resume-studio", { cookie: cookieB });
  assert.equal(listB.data.resumes.length, 0);

  const editB = await apiJson("PUT", `/api/placement/resume-studio/${resumeId}`, {
    cookie: cookieB,
    body: { title: "Hijack", builderData: createRes.data.resume.builderData },
  });
  assert.equal(editB.status, 404);

  const dlB = await fetch(`${baseUrl}/api/placement/resumes/${resumeId}/download`, {
    headers: { Cookie: cookieB },
  });
  assert.equal(dlB.status, 403);

  // 7. Owner ATS PDF download returns valid PDF-1.4 with resume content
  const dlA = await fetch(`${baseUrl}/api/placement/resumes/${resumeId}/download`, {
    headers: { Cookie: cookieA },
  });
  assert.equal(dlA.status, 200);
  assert.match(dlA.headers.get("content-type") || "", /application\/pdf/i);
  const pdfText = Buffer.from(await dlA.arrayBuffer()).toString("utf8");
  assert.ok(pdfText.startsWith("%PDF-1.4"));
  assert.match(pdfText, /Aarav Verma/);
  assert.match(pdfText, /TypeScript/);

  // 8. Owner delete removes saved resume
  const delA = await apiJson("DELETE", `/api/placement/resumes/${resumeId}`, { cookie: cookieA });
  assert.equal(delA.status, 200);
});
