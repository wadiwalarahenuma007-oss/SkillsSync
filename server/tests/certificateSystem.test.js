require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const express = require("express");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const fs = require("fs");
const path = require("path");
const QRCode = require("qrcode");

const User = require("../models/user");
const Request = require("../models/Request");
const Session = require("../models/Session");
const Test = require("../models/Test");
const CourseProgress = require("../models/CourseProgress");
const StudentCertificate = require("../models/StudentCertificate");
const MentorApplication = require("../models/MentorApplication");
const Notification = require("../models/Notification");

const authRoutes = require("../routes/authRoutes");
const mentorRoutes = require("../routes/mentorRoutes");
const sessionRoutes = require("../routes/sessionRoutes");
const testRoutes = require("../routes/testRoutes");
const adminRoutes = require("../routes/adminRoutes");
const certificateRoutes = require("../routes/certificateRoutes");

const TEST_RUN_ID = `test_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use("/api/auth", authRoutes);
  app.use("/api/mentors", mentorRoutes);
  app.use("/api/mentor", mentorRoutes);
  app.use("/api/sessions", sessionRoutes);
  app.use("/api/tests", testRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/certificates", certificateRoutes);
  return app;
}

async function loginAndGetCookie(baseUrl, email, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  const setCookie = res.headers.get("set-cookie") || "";
  const tokenMatch = setCookie.match(/token=([^;]+)/);
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(data)}`);
  assert.ok(tokenMatch, "Auth cookie not returned");
  return `token=${tokenMatch[1]}`;
}

test("SkillSync Complete Certificate & Mentor Verification System", async (t) => {
  let mongoServer;
  let server;
  let baseUrl;

  const createdUserIds = [];
  const createdFilePaths = [];

  let studentA, studentB, approvedMentor, pendingMentor, adminUser;
  let cookieStudentA, cookieStudentB, cookieApprovedMentor, cookiePendingMentor, cookieAdmin;
  let issuedCertId;

  process.env.JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_skillsync";
  const systemMongod = "C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe";

  try {
    if (fs.existsSync(systemMongod)) {
      mongoServer = await MongoMemoryServer.create({
        binary: { systemBinary: systemMongod },
        instance: { launchTimeout: 15000 },
      });
      await mongoose.connect(mongoServer.getUri(), { serverSelectionTimeoutMS: 10000 });
    } else if (process.env.TEST_MONGO_URI) {
      await mongoose.connect(process.env.TEST_MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    } else {
      mongoServer = await MongoMemoryServer.create({
        instance: { launchTimeout: 15000 },
      });
      await mongoose.connect(mongoServer.getUri(), { serverSelectionTimeoutMS: 10000 });
    }

    const app = buildTestApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    // Seed isolated test users
    studentA = await User.create({
      name: "Test Student Alpha",
      email: `${TEST_RUN_ID}_studentA@example.com`,
      password: "Password123!",
      role: "student",
    });
    studentB = await User.create({
      name: "Test Student Beta",
      email: `${TEST_RUN_ID}_studentB@example.com`,
      password: "Password123!",
      role: "student",
    });
    approvedMentor = await User.create({
      name: "Test Approved Mentor",
      email: `${TEST_RUN_ID}_mentorOK@example.com`,
      password: "Password123!",
      role: "student",
      isMentor: true,
      canTeach: true,
      isVerified: true,
      mentorApplicationStatus: "approved",
      skills_offered: ["Full Stack Development"],
    });
    pendingMentor = await User.create({
      name: "Test Pending Mentor",
      email: `${TEST_RUN_ID}_mentorPending@example.com`,
      password: "Password123!",
      role: "student",
      isMentor: false,
      canTeach: false,
      mentorApplicationStatus: "pending",
    });
    adminUser = await User.create({
      name: "Test Admin",
      email: `${TEST_RUN_ID}_admin@example.com`,
      password: "Password123!",
      role: "admin",
    });

    createdUserIds.push(
      studentA._id,
      studentB._id,
      approvedMentor._id,
      pendingMentor._id,
      adminUser._id
    );

    [cookieStudentA, cookieStudentB, cookieApprovedMentor, cookiePendingMentor, cookieAdmin] =
      await Promise.all([
        loginAndGetCookie(baseUrl, studentA.email, "Password123!"),
        loginAndGetCookie(baseUrl, studentB.email, "Password123!"),
        loginAndGetCookie(baseUrl, approvedMentor.email, "Password123!"),
        loginAndGetCookie(baseUrl, pendingMentor.email, "Password123!"),
        loginAndGetCookie(baseUrl, adminUser.email, "Password123!"),
      ]);

    // Establish accepted mentorship for Student A -> Approved Mentor in "Full Stack Development"
    await Request.create({
      student: studentA._id,
      mentor: approvedMentor._id,
      skill: "Full Stack Development",
      status: "accepted",
      message: "Want to learn Full Stack",
    });

    await t.test("1. Student at 30% progress cannot unlock certificate", async () => {
      const pRes = await fetch(`${baseUrl}/api/mentor/students/${studentA._id}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieApprovedMentor },
        body: JSON.stringify({ courseName: "Full Stack Development", progressPercentage: 30 }),
      });
      assert.equal(pRes.status, 200);
      const pData = await pRes.json();
      assert.equal(pData.progress.progressPercentage, 30);
      assert.equal(pData.certificate, null);

      const genRes = await fetch(`${baseUrl}/api/certificates/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieStudentA },
        body: JSON.stringify({ courseName: "Full Stack Development", progressPercentage: 100 }),
      });
      assert.equal(genRes.status, 403);
      const genData = await genRes.json();
      assert.equal(genData.unlocked, false);
      assert.equal(genData.currentProgress, 30);
      assert.match(genData.message, /80%/);
    });

    await t.test("2. Student at 79% progress cannot unlock certificate & cannot tamper progress", async () => {
      // Student tampering attempt must fail with 403
      const tamperRes = await fetch(`${baseUrl}/api/certificates/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieStudentA },
        body: JSON.stringify({ courseName: "Full Stack Development", progressPercentage: 100 }),
      });
      assert.equal(tamperRes.status, 403);

      // Mentor sets 79%
      const pRes = await fetch(`${baseUrl}/api/mentor/students/${studentA._id}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieApprovedMentor },
        body: JSON.stringify({ courseName: "Full Stack Development", progressPercentage: 79 }),
      });
      assert.equal(pRes.status, 200);
      const pData = await pRes.json();
      assert.equal(pData.progress.progressPercentage, 79);
      assert.equal(pData.certificate, null);

      const genRes = await fetch(`${baseUrl}/api/certificates/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieStudentA },
        body: JSON.stringify({ courseName: "Full Stack Development" }),
      });
      assert.equal(genRes.status, 403);
      const genData = await genRes.json();
      assert.equal(genData.currentProgress, 79);
      assert.equal(genData.remainingPercentage, 1);
    });

    await t.test("3. Student at exactly 80% unlocks unique certificate automatically & idempotently", async () => {
      const pRes = await fetch(`${baseUrl}/api/mentor/students/${studentA._id}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieApprovedMentor },
        body: JSON.stringify({ courseName: "Full Stack Development", progressPercentage: 80 }),
      });
      assert.equal(pRes.status, 200);
      const pData = await pRes.json();
      assert.equal(pData.progress.progressPercentage, 80);
      assert.ok(pData.certificate, "Certificate should auto-generate at 80%");
      assert.match(pData.certificate.certificateId, /^SS-\d{4}-\d{6}$/);
      assert.equal(pData.certificate.studentName, "Test Student Alpha");
      assert.equal(pData.certificate.courseName, "Full Stack Development");
      assert.equal(pData.certificate.instructorName, "Test Approved Mentor");
      assert.equal(pData.certificate.completionPercentageAtIssue, 80);
      issuedCertId = pData.certificate.certificateId;

      // Calling generate again & updating to 100% must remain idempotent (only 1 cert)
      const p100 = await fetch(`${baseUrl}/api/mentor/students/${studentA._id}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieApprovedMentor },
        body: JSON.stringify({ courseName: "Full Stack Development", progressPercentage: 100 }),
      });
      assert.equal(p100.status, 200);
      const p100Data = await p100.json();
      assert.equal(p100Data.certificate.certificateId, issuedCertId);

      const genAgain = await fetch(`${baseUrl}/api/certificates/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieStudentA },
        body: JSON.stringify({ courseName: "Full Stack Development" }),
      });
      assert.equal(genAgain.status, 200);
      const genAgainData = await genAgain.json();
      assert.equal(genAgainData.certificate.certificateId, issuedCertId);

      const countInDb = await StudentCertificate.countDocuments({ studentId: studentA._id });
      assert.equal(countInDb, 1);
    });

    await t.test("4. Student ownership check & public verification (Valid / Invalid / Revoked)", async () => {
      // Student B cannot access Student A's certificate
      const forbiddenRes = await fetch(`${baseUrl}/api/certificates/mine/${issuedCertId}`, {
        headers: { Cookie: cookieStudentB },
      });
      assert.equal(forbiddenRes.status, 403);

      // Student A CAN access own certificate
      const ownRes = await fetch(`${baseUrl}/api/certificates/mine/${issuedCertId}`, {
        headers: { Cookie: cookieStudentA },
      });
      assert.equal(ownRes.status, 200);

      // Public verification returns Valid and NO private student info
      const pubValid = await fetch(`${baseUrl}/api/certificates/verify/${issuedCertId}`);
      assert.equal(pubValid.status, 200);
      const pubValidData = await pubValid.json();
      assert.equal(pubValidData.status, "valid");
      assert.equal(pubValidData.valid, true);
      assert.equal(pubValidData.certificate.studentName, "Test Student Alpha");
      assert.equal(pubValidData.certificate.email, undefined);

      // Invalid Certificate ID returns invalid
      const pubInvalid = await fetch(`${baseUrl}/api/certificates/verify/SS-2026-999999`);
      assert.equal(pubInvalid.status, 404);
      const pubInvalidData = await pubInvalid.json();
      assert.equal(pubInvalidData.status, "invalid");
      assert.equal(pubInvalidData.valid, false);

      // Admin revokes certificate -> public verification immediately reflects Revoked
      const revRes = await fetch(`${baseUrl}/api/admin/certificates/${issuedCertId}/revoke`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ reason: "Automated test revocation check" }),
      });
      assert.equal(revRes.status, 200);

      const pubRevoked = await fetch(`${baseUrl}/api/certificates/verify/${issuedCertId}`);
      assert.equal(pubRevoked.status, 200);
      const pubRevokedData = await pubRevoked.json();
      assert.equal(pubRevokedData.status, "revoked");
      assert.equal(pubRevokedData.valid, false);
    });

    await t.test("5. Unapproved mentor blocked from mentor-only APIs", async () => {
      const reqListRes = await fetch(`${baseUrl}/api/mentor/requests/list`, {
        headers: { Cookie: cookiePendingMentor },
      });
      assert.equal(reqListRes.status, 403);

      const sessCreateRes = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookiePendingMentor },
        body: JSON.stringify({ studentId: studentA._id, title: "Blocked" }),
      });
      assert.equal(sessCreateRes.status, 403);
    });

    await t.test("6. Mentor professional certificate submission, QR DB verification & approval workflow", async () => {
      // Generate a real PNG certificate image containing a QR payload for verification
      const qrPngBuffer = await QRCode.toBuffer(`https://skillsync.in/verify/${issuedCertId}`);
      const form = new FormData();
      form.append("verificationMethod", "certificate");
      form.append("skills", JSON.stringify(["Full Stack Development", "Node.js"]));
      form.append("experience", "3 Years");
      form.append("qualification", "B.Tech");
      form.append("bio", "Experienced developer");
      form.append("certificateName", "Full Stack Development");
      form.append("certificateId", issuedCertId);
      form.append("issuingOrganization", "SkillSync");
      form.append("skillCategory", "Programming");
      form.append(
        "certificateFile",
        new Blob([qrPngBuffer], { type: "image/png" }),
        "cert.png"
      );

      const applyRes = await fetch(`${baseUrl}/api/mentor/apply`, {
        method: "POST",
        headers: { Cookie: cookiePendingMentor },
        body: form,
      });
      const applyData = await applyRes.json();
      assert.equal(applyRes.status, 201, `Apply failed: ${JSON.stringify(applyData)}`);
      const appId = applyData.application._id;
      if (applyData.application.certificateDetails?.filePath) {
        createdFilePaths.push(
          path.join(__dirname, "..", applyData.application.certificateDetails.filePath.replace(/^\//, ""))
        );
      }

      // Admin scans/submits decoded QR -> backend checks SkillSync StudentCertificate DB (currently revoked)
      const qrRes = await fetch(`${baseUrl}/api/admin/mentor-applications/${appId}/qr-scan`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ decodedResults: [`https://skillsync.in/verify/${issuedCertId}`] }),
      });
      assert.equal(qrRes.status, 200);
      const qrData = await qrRes.json();
      assert.equal(qrData.skillSyncLookup.found, true);
      assert.equal(qrData.skillSyncLookup.status, "revoked");

      // Admin requests more info
      const moreInfoRes = await fetch(`${baseUrl}/api/admin/mentor-applications/${appId}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({
          status: "more_info_required",
          message: "Please provide a valid active certificate or portfolio.",
        }),
      });
      assert.equal(moreInfoRes.status, 200);

      // Pending mentor still blocked after more_info_required
      const stillBlocked = await fetch(`${baseUrl}/api/mentor/students`, {
        headers: { Cookie: cookiePendingMentor },
      });
      assert.equal(stillBlocked.status, 403);

      // Mentor resubmits using Option B: Self-Taught / Portfolio-Based (no certificate file required)
      const portfolioForm = new FormData();
      portfolioForm.append("verificationMethod", "portfolio");
      portfolioForm.append("skills", JSON.stringify(["React.js", "Node.js"]));
      portfolioForm.append("githubUrl", "https://github.com/test-self-taught");
      portfolioForm.append("portfolioUrl", "https://test-portfolio.dev");
      portfolioForm.append("liveProjectLinks", JSON.stringify(["https://app.test-portfolio.dev"]));
      portfolioForm.append("projectDescriptions", "Built full-stack SaaS apps.");
      portfolioForm.append("relevantExperience", "4 years freelance engineering");

      const resubmitRes = await fetch(`${baseUrl}/api/mentor/apply`, {
        method: "POST",
        headers: { Cookie: cookiePendingMentor },
        body: portfolioForm,
      });
      assert.equal(resubmitRes.status, 200);
      const resubmitData = await resubmitRes.json();
      assert.equal(resubmitData.application.verificationMethod, "portfolio");
      assert.equal(resubmitData.application.submissionHistory.length, 1);

      // Admin saves practical assessment & approves mentor
      const assessRes = await fetch(`${baseUrl}/api/admin/mentor-applications/${appId}/assessment`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({
          practicalAssessment: { status: "Pass", score: 92, notes: "Strong system design" },
          internalNotes: "Verified GitHub repos",
        }),
      });
      assert.equal(assessRes.status, 200);

      const approveRes = await fetch(`${baseUrl}/api/admin/mentor-applications/${appId}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ status: "approved" }),
      });
      assert.equal(approveRes.status, 200);

      // Now approved mentor CAN access mentor-only routes!
      const nowAllowed = await fetch(`${baseUrl}/api/mentor/students`, {
        headers: { Cookie: cookiePendingMentor },
      });
      assert.equal(nowAllowed.status, 200);
    });
    await t.test("7. Session completion + Test passing auto-unlocks certificate at 80% for Student B", async () => {
      await Request.create({
        student: studentB._id,
        mentor: approvedMentor._id,
        skill: "React.js",
        status: "accepted",
      });

      // Create 3 sessions and mark them completed by approvedMentor (3 * 20% = 60%)
      for (let i = 1; i <= 3; i++) {
        const sRes = await fetch(`${baseUrl}/api/sessions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: cookieApprovedMentor },
          body: JSON.stringify({
            studentId: studentB._id,
            skill: "React.js",
            title: `React Session ${i}`,
          }),
        });
        assert.equal(sRes.status, 201);
        const sData = await sRes.json();

        const compRes = await fetch(`${baseUrl}/api/sessions/${sData.session._id}/status`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", Cookie: cookieApprovedMentor },
          body: JSON.stringify({ status: "completed" }),
        });
        assert.equal(compRes.status, 200);
      }

      // Check Student B is at 60% (locked)
      const prog60 = await fetch(`${baseUrl}/api/certificates/my-progress`, {
        headers: { Cookie: cookieStudentB },
      });
      const prog60Data = await prog60.json();
      const react60 = prog60Data.courses.find((c) => c.courseName === "React.js");
      assert.equal(react60.progressPercentage, 60);
      assert.equal(react60.unlocked, false);

      // Mentor creates a React.js test and Student B passes it (+20% => 80%!)
      const testRes = await fetch(`${baseUrl}/api/tests`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieApprovedMentor },
        body: JSON.stringify({
          title: "React Hooks Quiz",
          skill: "React.js",
          passingScore: 60,
          coinReward: 20,
          questions: [
            { question: "Hook for state?", options: ["useState", "useRef"], correctIndex: 0 },
          ],
        }),
      });
      assert.equal(testRes.status, 201);
      const testData = await testRes.json();

      const attemptRes = await fetch(`${baseUrl}/api/tests/${testData.test._id}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieStudentB },
        body: JSON.stringify({ answers: [0] }),
      });
      assert.equal(attemptRes.status, 200);
      const attemptData = await attemptRes.json();
      assert.equal(attemptData.passed, true);

      // Student B should now be at 80% with React.js certificate unlocked!
      const prog80 = await fetch(`${baseUrl}/api/certificates/my-progress`, {
        headers: { Cookie: cookieStudentB },
      });
      const prog80Data = await prog80.json();
      const react80 = prog80Data.courses.find((c) => c.courseName === "React.js");
      assert.equal(react80.progressPercentage, 80);
      assert.equal(react80.unlocked, true);
      assert.ok(react80.certificate?.certificateId);

      // Admin search & filter check
      const adminListRes = await fetch(
        `${baseUrl}/api/admin/certificates?search=${encodeURIComponent(react80.certificate.certificateId)}`,
        { headers: { Cookie: cookieAdmin } }
      );
      assert.equal(adminListRes.status, 200);
      const adminListData = await adminListRes.json();
      assert.equal(adminListData.certificates.length, 1);
    });

    await t.test("8. Invalid file type upload rejected on mentor apply", async () => {
      const badForm = new FormData();
      badForm.append("verificationMethod", "certificate");
      badForm.append("skills", JSON.stringify(["Python"]));
      badForm.append("certificateName", "Bad File Cert");
      badForm.append(
        "certificateFile",
        new Blob(["not-a-pdf"], { type: "application/x-msdownload" }),
        "malware.exe"
      );

      const badRes = await fetch(`${baseUrl}/api/mentor/apply`, {
        method: "POST",
        headers: { Cookie: cookieStudentA },
        body: badForm,
      });
      assert.equal(badRes.status, 400);
    });
  } finally {
    // Clean up all test records & uploaded test files
    if (mongoose.connection.readyState === 1 && createdUserIds.length > 0) {
      await Promise.all([
        StudentCertificate.deleteMany({ studentId: { $in: createdUserIds } }),
        CourseProgress.deleteMany({ student: { $in: createdUserIds } }),
        MentorApplication.deleteMany({ user: { $in: createdUserIds } }),
        Request.deleteMany({ student: { $in: createdUserIds } }),
        Session.deleteMany({ student: { $in: createdUserIds } }),
        Test.deleteMany({ createdBy: { $in: createdUserIds } }),
        Notification.deleteMany({ user: { $in: createdUserIds } }),
        User.deleteMany({ _id: { $in: createdUserIds } }),
      ]).catch(console.error);
    }

    for (const fp of createdFilePaths) {
      if (fs.existsSync(fp)) {
        fs.unlinkSync(fp);
      }
    }

    if (server) {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect().catch(console.error);
    }
    if (mongoServer) {
      await mongoServer.stop({ doCleanup: true, force: true }).catch(console.error);
    }
  }
});
