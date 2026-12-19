require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const fs = require("fs");
const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const User = require("../models/user");
const Notification = require("../models/Notification");
const CareerTip = require("../models/CareerTip");
const Testimonial = require("../models/Testimonial");
const Job = require("../models/Job");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const StudentCertificate = require("../models/StudentCertificate");
const { RESUMES_DIR, COMPANY_ASSETS_DIR } = require("../middleware/uploadMiddleware");

const authRoutes = require("../routes/authRoutes");
const jobRoutes = require("../routes/jobRoutes");
const placementRoutes = require("../routes/placementRoutes");
const companyRoutes = require("../routes/companyRoutes");
const adminRoutes = require("../routes/adminRoutes");
const publicRoutes = require("../routes/publicRoutes");
const notificationRoutes = require("../routes/notificationRoutes");

function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());

  app.use(["/uploads/resumes"], (req, res) =>
    res.status(403).json({ success: false, message: "Access denied" })
  );

  app.use("/api/auth", authRoutes);
  app.use("/api/jobs", jobRoutes);
  app.use("/api/placement", placementRoutes);
  app.use("/api/company", companyRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/public", publicRoutes);
  app.use("/api/notifications", notificationRoutes);

  app.use((err, req, res, next) => {
    if (!err) return next();
    const status =
      err.name === "MulterError" || /must be|allowed/i.test(err.message) ? 400 : 500;
    res.status(status).json({ success: false, message: err.message });
  });

  return app;
}

let mongoServer;
let httpServer;
let baseUrl;
const createdTestFiles = [];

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

  const app = buildTestApp();
  httpServer = http.createServer(app);
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  for (const fp of createdTestFiles) {
    if (fp && fs.existsSync(fp)) {
      try {
        fs.unlinkSync(fp);
      } catch (_) {}
    }
  }
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

test("Full Phase 2 Placement, Company, Student, Admin, Upload & Notification Integration", async () => {
  // 1. Register / seed 4 roles + 2nd company + 2nd student + dual-role student
  const adminUser = await User.create({
    name: "Platform Admin",
    email: "admin@skillsync.test",
    password: "Password123!",
    role: "admin",
    isActive: true,
  });

  const regStudent1 = await apiJson("POST", "/api/auth/register", {
    body: {
      name: "Aarav Student",
      email: "student1@skillsync.test",
      password: "Password123!",
      role: "student",
    },
  });
  assert.equal(regStudent1.status, 201);
  const student1Cookie = extractTokenCookie(regStudent1.res);

  const regStudent2 = await apiJson("POST", "/api/auth/register", {
    body: {
      name: "Meera Student",
      email: "student2@skillsync.test",
      password: "Password123!",
      role: "student",
    },
  });
  assert.equal(regStudent2.status, 201);
  const student2Cookie = extractTokenCookie(regStudent2.res);

  await User.create({
    name: "Kiran Mentor",
    email: "mentor@skillsync.test",
    password: "Password123!",
    role: "mentor",
    isMentor: true,
    mentorApplicationStatus: "approved",
    isActive: true,
  });
  const loginMentor = await apiJson("POST", "/api/auth/login", {
    body: { email: "mentor@skillsync.test", password: "Password123!" },
  });
  assert.equal(loginMentor.status, 200);
  const mentorCookie = extractTokenCookie(loginMentor.res);

  const regComp1 = await apiJson("POST", "/api/auth/register", {
    body: {
      name: "TechNova Recruiter",
      email: "hr1@technova.test",
      password: "Password123!",
      role: "company",
      companyName: "TechNova Labs",
    },
  });
  assert.equal(regComp1.status, 201);
  const comp1Cookie = extractTokenCookie(regComp1.res);

  const regComp2 = await apiJson("POST", "/api/auth/register", {
    body: {
      name: "Other Recruiter",
      email: "hr2@other.test",
      password: "Password123!",
      role: "company",
      companyName: "OtherCorp",
    },
  });
  assert.equal(regComp2.status, 201);
  const comp2Cookie = extractTokenCookie(regComp2.res);

  const dualUser = await User.create({
    name: "Dual Role User",
    email: "dual@skillsync.test",
    password: "Password123!",
    role: "student",
    isCompany: true,
    companyName: "DualStudio",
    isActive: true,
  });
  const loginDual = await apiJson("POST", "/api/auth/login", {
    body: { email: dualUser.email, password: "Password123!" },
  });
  assert.equal(loginDual.status, 200);
  const dualCookie = extractTokenCookie(loginDual.res);

  const loginAdmin = await apiJson("POST", "/api/auth/login", {
    body: { email: adminUser.email, password: "Password123!" },
  });
  assert.equal(loginAdmin.status, 200);
  const adminCookie = extractTokenCookie(loginAdmin.res);

  // 2. Role-based access control checks (401 & 403)
  assert.equal((await apiJson("GET", "/api/placement/dashboard")).status, 401);
  assert.equal((await apiJson("GET", "/api/company/dashboard")).status, 401);
  assert.equal((await apiJson("GET", "/api/admin/companies")).status, 401);

  assert.equal((await apiJson("GET", "/api/company/dashboard", { cookie: student1Cookie })).status, 403);
  assert.equal((await apiJson("GET", "/api/admin/companies", { cookie: student1Cookie })).status, 403);
  assert.equal((await apiJson("GET", "/api/company/dashboard", { cookie: mentorCookie })).status, 403);
  assert.equal((await apiJson("GET", "/api/placement/dashboard", { cookie: mentorCookie })).status, 403);
  assert.equal((await apiJson("GET", "/api/placement/dashboard", { cookie: comp1Cookie })).status, 403);
  assert.equal((await apiJson("GET", "/api/admin/companies", { cookie: comp1Cookie })).status, 403);

  // Dual-role account can access both student placement & company dashboard
  assert.equal((await apiJson("GET", "/api/placement/dashboard", { cookie: dualCookie })).status, 200);
  assert.equal((await apiJson("GET", "/api/company/dashboard", { cookie: dualCookie })).status, 200);

  // 3. Company profile, logo upload + validation, job CRUD + ownership checks
  const cpUpsert = await apiJson("PUT", "/api/company/profile", {
    cookie: comp1Cookie,
    body: {
      companyName: "TechNova Labs",
      industry: "Software & AI",
      location: "Bengaluru",
      website: "https://technova.example.com",
      description: "Building AI products",
      companySize: "50-200",
    },
  });
  assert.equal(cpUpsert.status, 200);
  assert.equal(cpUpsert.data.profile.companyName, "TechNova Labs");

  // Reject invalid logo file extension/mimetype
  const badLogoForm = new FormData();
  badLogoForm.append("logo", new Blob(["not an image"], { type: "text/plain" }), "bad.txt");
  const badLogoRes = await fetch(`${baseUrl}/api/company/profile/logo`, {
    method: "POST",
    headers: { Cookie: comp1Cookie },
    body: badLogoForm,
  });
  assert.equal(badLogoRes.status, 400);

  // Upload valid PNG logo
  const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
  const goodLogoForm = new FormData();
  goodLogoForm.append("logo", new Blob([pngBytes], { type: "image/png" }), "logo.png");
  const goodLogoRes = await fetch(`${baseUrl}/api/company/profile/logo`, {
    method: "POST",
    headers: { Cookie: comp1Cookie },
    body: goodLogoForm,
  });
  assert.equal(goodLogoRes.status, 200);
  const logoData = await goodLogoRes.json();
  assert.match(logoData.logoUrl, /^\/uploads\/company-assets\/company-/);
  createdTestFiles.push(path.join(COMPANY_ASSETS_DIR, path.basename(logoData.logoUrl)));

  const postActiveJob = await apiJson("POST", "/api/company/jobs", {
    cookie: comp1Cookie,
    body: {
      title: "Full Stack Intern",
      department: "Engineering",
      location: "Remote",
      employmentType: "Internship",
      workMode: "Remote",
      salary: "20000 / month",
      experience: "Fresher",
      skills: "React, Node.js, MongoDB",
      description: "Build full stack MERN modules.",
      status: "active",
    },
  });
  assert.equal(postActiveJob.status, 201);
  const activeJobId = postActiveJob.data.job.id;

  const postSecondActiveJob = await apiJson("POST", "/api/company/jobs", {
    cookie: comp1Cookie,
    body: {
      title: "Backend Intern",
      department: "Engineering",
      location: "Pune",
      employmentType: "Internship",
      workMode: "Hybrid",
      salary: "18000 / month",
      skills: "Express, MongoDB",
      status: "active",
    },
  });
  const secondJobId = postSecondActiveJob.data.job.id;

  const postDraftJob = await apiJson("POST", "/api/company/jobs", {
    cookie: comp1Cookie,
    body: {
      title: "Draft ML Engineer",
      department: "AI",
      location: "Hyderabad",
      employmentType: "Full Time",
      status: "draft",
    },
  });
  assert.equal(postDraftJob.status, 201);
  const draftJobId = postDraftJob.data.job.id;

  // Company 2 cannot modify or close Company 1's job
  assert.equal(
    (await apiJson("PUT", `/api/company/jobs/${activeJobId}`, { cookie: comp2Cookie, body: { title: "Hijacked" } })).status,
    403
  );
  assert.equal(
    (await apiJson("PUT", `/api/company/jobs/${activeJobId}/close`, { cookie: comp2Cookie })).status,
    403
  );

  // Public/Student cannot see draft job directly
  assert.equal((await apiJson("GET", `/api/jobs/${draftJobId}`, { cookie: student1Cookie })).status, 404);

  // 4. Resume upload + validation + access control + career profile CRUD
  const badResumeForm = new FormData();
  badResumeForm.append("resume", new Blob(["bad script"], { type: "application/x-msdownload" }), "malware.exe");
  const badResumeRes = await fetch(`${baseUrl}/api/placement/resumes`, {
    method: "POST",
    headers: { Cookie: student1Cookie },
    body: badResumeForm,
  });
  assert.equal(badResumeRes.status, 400);

  const oversizedForm = new FormData();
  oversizedForm.append(
    "resume",
    new Blob([new Uint8Array(6 * 1024 * 1024)], { type: "application/pdf" }),
    "huge.pdf"
  );
  const oversizedRes = await fetch(`${baseUrl}/api/placement/resumes`, {
    method: "POST",
    headers: { Cookie: student1Cookie },
    body: oversizedForm,
  });
  assert.equal(oversizedRes.status, 400);

  const validResumeForm = new FormData();
  validResumeForm.append("title", "MERN Resume");
  validResumeForm.append("resume", new Blob(["%PDF-1.4\nTest Resume PDF"], { type: "application/pdf" }), "aarav_resume.pdf");
  const goodResumeRes = await fetch(`${baseUrl}/api/placement/resumes`, {
    method: "POST",
    headers: { Cookie: student1Cookie },
    body: validResumeForm,
  });
  assert.equal(goodResumeRes.status, 201);
  const resumePayload = await goodResumeRes.json();
  const resumeId = resumePayload.resume.id;
  createdTestFiles.push(path.join(RESUMES_DIR, resumePayload.resume.storedName));

  // Direct unauthenticated static path to /uploads/resumes is blocked with 403
  const directStaticRes = await fetch(`${baseUrl}/uploads/resumes/${resumePayload.resume.storedName}`);
  assert.equal(directStaticRes.status, 403);

  // Resume download: student2 forbidden (403), student1 owner ok (200), company ok (200), admin ok (200)
  assert.equal(
    (await fetch(`${baseUrl}/api/placement/resumes/${resumeId}/download`, { headers: { Cookie: student2Cookie } })).status,
    403
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/placement/resumes/${resumeId}/download`, { headers: { Cookie: student1Cookie } })).status,
    200
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/placement/resumes/${resumeId}/download`, { headers: { Cookie: comp1Cookie } })).status,
    200
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/placement/resumes/${resumeId}/download`, { headers: { Cookie: adminCookie } })).status,
    200
  );

  // Career profile + sub-sections CRUD (Education, Experience, Projects, ExternalCertificates)
  const profUp = await apiJson("PUT", "/api/placement/profile", {
    cookie: student1Cookie,
    body: {
      phone: "9876543210",
      course: "B.Tech CS",
      university: "VNSGU",
      location: "Surat",
      skills: "React, Node.js, MongoDB",
      bio: "Aspiring MERN developer",
    },
  });
  assert.equal(profUp.status, 200);

  const addEdu = await apiJson("POST", "/api/placement/profile-items/education", {
    cookie: student1Cookie,
    body: { institution: "VNSGU", degree: "B.Tech", fieldOfStudy: "CS", startYear: "2022", endYear: "2026" },
  });
  assert.equal(addEdu.status, 201);
  const eduId = addEdu.data.item.id;

  const updEdu = await apiJson("PUT", `/api/placement/profile-items/education/${eduId}`, {
    cookie: student1Cookie,
    body: { grade: "9.1 CGPA" },
  });
  assert.equal(updEdu.status, 200);
  assert.equal(updEdu.data.item.grade, "9.1 CGPA");

  const addExtCert = await apiJson("POST", "/api/placement/profile-items/certificates", {
    cookie: student1Cookie,
    body: { title: "AWS Cloud Practitioner", issuingOrganization: "Amazon", issueDate: "2026" },
  });
  assert.equal(addExtCert.status, 201);
  // Ensure official StudentCertificate QR collection stays untouched
  assert.equal(await StudentCertificate.countDocuments(), 0);

  // 5. Browse, Save, Apply, Shortlist, Interview + Notifications flow
  const jobsBrowse = await apiJson("GET", "/api/jobs?search=Full%20Stack", { cookie: student1Cookie });
  assert.equal(jobsBrowse.status, 200);
  assert.equal(jobsBrowse.data.count, 1);

  const saveToggle = await apiJson("POST", `/api/jobs/${activeJobId}/save`, { cookie: student1Cookie });
  assert.equal(saveToggle.status, 200);
  assert.equal(saveToggle.data.saved, true);
  assert.equal((await apiJson("GET", "/api/placement/saved-jobs", { cookie: student1Cookie })).data.count, 1);

  const applyRes = await apiJson("POST", `/api/jobs/${activeJobId}/apply`, {
    cookie: student1Cookie,
    body: { coverLetter: "Excited to contribute to TechNova!", resumeId },
  });
  assert.equal(applyRes.status, 201);
  const appId = applyRes.data.application.id;

  // Duplicate apply rejected (409)
  assert.equal(
    (await apiJson("POST", `/api/jobs/${activeJobId}/apply`, { cookie: student1Cookie })).status,
    409
  );

  // Company received notification
  const compNotifs = await apiJson("GET", "/api/notifications?role=company", { cookie: comp1Cookie });
  assert.equal(compNotifs.status, 200);
  assert.ok(compNotifs.data.notifications.some((n) => n.type === "Applications"));

  // Company 2 cannot shortlist Company 1's applicant
  assert.equal(
    (await apiJson("PUT", `/api/company/applications/${appId}/status`, {
      cookie: comp2Cookie,
      body: { status: "shortlisted" },
    })).status,
    403
  );

  // Company 1 shortlists applicant -> schedules interview
  const shortlistRes = await apiJson("PUT", `/api/company/applications/${appId}/status`, {
    cookie: comp1Cookie,
    body: { status: "shortlisted" },
  });
  assert.equal(shortlistRes.status, 200);

  const schedIvRes = await apiJson("POST", "/api/company/interviews", {
    cookie: comp1Cookie,
    body: {
      applicationId: appId,
      interviewDate: "2026-12-28",
      interviewTime: "10:30 AM",
      interviewType: "Online Video",
      meetingLink: "https://meet.example.com/abc",
      interviewerName: "Riya Patel",
    },
  });
  assert.equal(schedIvRes.status, 201);

  const studentIv = await apiJson("GET", "/api/placement/interviews", { cookie: student1Cookie });
  assert.equal(studentIv.status, 200);
  assert.equal(studentIv.data.count, 1);
  assert.equal(studentIv.data.interviews[0].job.title, "Full Stack Intern");

  // Student received unified skillSync Notifications
  const studentNotifs = await apiJson("GET", "/api/notifications?role=student", { cookie: student1Cookie });
  assert.equal(studentNotifs.status, 200);
  assert.ok(studentNotifs.data.notifications.some((n) => n.type === "Applications"));
  assert.ok(studentNotifs.data.notifications.some((n) => n.type === "Interviews"));

  // Company finds candidates & downloads candidate resume
  const candSearch = await apiJson("GET", "/api/company/candidates?search=React", { cookie: comp1Cookie });
  assert.equal(candSearch.status, 200);
  assert.equal(candSearch.data.count, 1);
  const candId = candSearch.data.candidates[0].id;
  assert.equal(
    (await fetch(`${baseUrl}/api/company/candidates/${candId}/resume/download`, {
      headers: { Cookie: comp1Cookie },
    })).status,
    200
  );

  // Student finds jobs & verifies skills-based recommendations on career dashboard
  const careerDashRes = await apiJson("GET", "/api/placement/dashboard", { cookie: student1Cookie });
  assert.equal(careerDashRes.status, 200);
  assert.equal(careerDashRes.data.recommendationMode, "skills_matched");
  assert.ok(careerDashRes.data.recommendedJobs.some((j) => j.id === secondJobId && j.matchScore > 0));
  assert.equal(
    careerDashRes.data.recommendedJobs.find((j) => j.id === secondJobId).matchedSkills.length > 0,
    true
  );

  // Student applies to 2nd job and withdraws cleanly
  const apply2 = await apiJson("POST", `/api/jobs/${secondJobId}/apply`, { cookie: student1Cookie });
  const app2Id = apply2.data.application.id;
  const withdrawRes = await apiJson("DELETE", `/api/placement/applications/${app2Id}`, { cookie: student1Cookie });
  assert.equal(withdrawRes.status, 200);

  // Company 1 sends direct job invitation to Candidate 1 for 2nd job (Student withdrawn -> eligible again)
  const badCompInvite = await apiJson("POST", `/api/company/candidates/${candId}/invite`, {
    cookie: comp2Cookie,
    body: { jobId: secondJobId, message: "Wrong company" },
  });
  assert.equal(badCompInvite.status, 403);

  const sendInviteRes = await apiJson("POST", `/api/company/candidates/${candId}/invite`, {
    cookie: comp1Cookie,
    body: { jobId: secondJobId, message: "Loved your React skills — apply now!" },
  });
  assert.equal(sendInviteRes.status, 201);
  const inviteId = sendInviteRes.data.invitation.id;
  assert.equal(sendInviteRes.data.invitation.status, "pending");

  // Duplicate invite prevented (409)
  const dupInviteRes = await apiJson("POST", `/api/company/candidates/${candId}/invite`, {
    cookie: comp1Cookie,
    body: { jobId: secondJobId, message: "Duplicate" },
  });
  assert.equal(dupInviteRes.status, 409);

  // Student sees invitation & accepts it -> creates Application and notifies Company 1
  const stuInvList = await apiJson("GET", "/api/placement/invitations", { cookie: student1Cookie });
  assert.equal(stuInvList.status, 200);
  assert.equal(stuInvList.data.invitations.length, 1);
  assert.equal(stuInvList.data.invitations[0].status, "pending");

  const acceptInvRes = await apiJson("POST", `/api/placement/invitations/${inviteId}/respond`, {
    cookie: student1Cookie,
    body: { action: "accept" },
  });
  assert.equal(acceptInvRes.status, 200);
  assert.equal(acceptInvRes.data.invitation.status, "accepted");
  assert.ok(acceptInvRes.data.invitation.applicationId);

  const appsAfterAccept = await apiJson("GET", "/api/placement/applications", { cookie: student1Cookie });
  assert.equal(appsAfterAccept.status, 200);
  assert.ok(appsAfterAccept.data.applications.some((a) => a.job.id === secondJobId));

  // 6. Seed CareerTip + Testimonial & test public + admin endpoints
  await CareerTip.create({ title: "Crack MERN Interviews", category: "Interview Prep", summary: "Focus on async JS." });
  await Testimonial.create({ name: "Priya Shah", role: "Software Engineer", quote: "Landed my first role via SkillSync!", rating: 5 });

  const tipsRes = await apiJson("GET", "/api/placement/career-tips", { cookie: student1Cookie });
  assert.equal(tipsRes.status, 200);
  assert.equal(tipsRes.data.count, 1);

  const pubTestRes = await apiJson("GET", "/api/public/testimonials");
  assert.equal(pubTestRes.status, 200);
  assert.equal(pubTestRes.data.testimonials.length, 1);

  const pubStatsRes = await apiJson("GET", "/api/public/stats");
  assert.equal(pubStatsRes.status, 200);
  assert.equal(pubStatsRes.data.activeJobs, 2);

  // Admin verifies Company 1 & approves draft job
  const comp1Id = (await User.findOne({ email: "hr1@technova.test" }).select("_id").lean())._id;
  assert.equal((await apiJson("PUT", `/api/admin/companies/${comp1Id}/verify`, { cookie: adminCookie })).status, 200);
  assert.equal((await apiJson("PUT", `/api/admin/jobs/${draftJobId}/approve`, { cookie: adminCookie })).status, 200);
  assert.equal((await Job.findById(draftJobId).lean()).status, "active");

  const adminReports = await apiJson("GET", "/api/admin/placement-reports", { cookie: adminCookie });
  assert.equal(adminReports.status, 200);
  assert.equal(adminReports.data.stats.totalJobs, 3);
  assert.equal(adminReports.data.stats.totalInterviews, 1);

  // Admin deletes company 1 -> cascades cleanly (0 jobs, 0 applications, 0 interviews left for comp1)
  assert.equal((await apiJson("DELETE", `/api/admin/companies/${comp1Id}`, { cookie: adminCookie })).status, 200);
  assert.equal(await Job.countDocuments({ company: comp1Id }), 0);
  assert.equal(await Interview.countDocuments({ company: comp1Id }), 0);
  assert.equal(await Application.countDocuments(), 0);
  assert.equal(await Notification.countDocuments() > 0, true);
});
