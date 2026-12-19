require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const express = require("express");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const { io: ioClient } = require("../../client/node_modules/socket.io-client");
const { MongoMemoryServer } = require("mongodb-memory-server");

const User = require("../models/user");
const Notification = require("../models/Notification");
const {
  createNotification,
  setNotificationSocket,
} = require("../controllers/notificationController");

const authRoutes = require("../routes/authRoutes");
const jobRoutes = require("../routes/jobRoutes");
const companyRoutes = require("../routes/companyRoutes");
const adminRoutes = require("../routes/adminRoutes");
const notificationRoutes = require("../routes/notificationRoutes");

function buildRealtimeTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());

  app.use("/api/auth", authRoutes);
  app.use("/api/jobs", jobRoutes);
  app.use("/api/company", companyRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/notifications", notificationRoutes);

  return app;
}

let mongoServer;
let httpServer;
let ioServer;
let baseUrl;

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

async function connectSocketRoom(userId) {
  const s = ioClient(baseUrl, { transports: ["websocket"] });
  await new Promise((resolve) => s.on("connect", resolve));
  s.emit("join", String(userId));
  await new Promise((r) => setTimeout(r, 80));
  return s;
}

function nextSocketEvent(socket, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${eventName}`)), timeoutMs);
    socket.once(eventName, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

test.before(async () => {
  if (!process.env.JWT_SECRET) process.env.JWT_SECRET = "test_jwt_secret_skillsync";
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const app = buildRealtimeTestApp();
  httpServer = http.createServer(app);
  ioServer = new Server(httpServer, { cors: { origin: "*", credentials: true } });
  setNotificationSocket(ioServer);
  ioServer.on("connection", (socket) => {
    socket.on("join", (userId) => {
      if (userId) socket.join(String(userId));
    });
  });

  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  setNotificationSocket(null);
  if (ioServer) ioServer.close();
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

test("Unified SkillSync & Placement Notifications: Real-time Socket.IO, Role Isolation & Read/Unread Workflow", async () => {
  const regStudent = await apiJson("POST", "/api/auth/register", {
    body: { name: "Neha Student", email: "neha.notif@skillsync.test", password: "Password123!", role: "student" },
  });
  assert.equal(regStudent.status, 201);
  const studentId = regStudent.data.user._id;
  const studentCookie = extractTokenCookie(regStudent.res);

  const dualUser = await User.create({
    name: "Rahenuma Dual",
    email: "dual.notif@skillsync.test",
    password: "Password123!",
    role: "student",
    isMentor: true,
    isCompany: true,
    companyName: "NovaCorp",
    mentorApplicationStatus: "approved",
    isActive: true,
  });
  const loginDual = await apiJson("POST", "/api/auth/login", {
    body: { email: "dual.notif@skillsync.test", password: "Password123!" },
  });
  const dualId = String(dualUser._id);
  const dualCookie = extractTokenCookie(loginDual.res);

  const adminUser = await User.create({
    name: "Admin User",
    email: "admin.notif@skillsync.test",
    password: "Password123!",
    role: "admin",
    isActive: true,
  });
  const loginAdmin = await apiJson("POST", "/api/auth/login", {
    body: { email: adminUser.email, password: "Password123!" },
  });
  const adminCookie = extractTokenCookie(loginAdmin.res);

  // Connect real-time sockets for Student and Dual-Role Company user
  const studentSock = await connectSocketRoom(studentId);
  const companySock = await connectSocketRoom(dualId);

  try {
    // 1. Existing SkillSync notifications work cleanly (mentor & student contexts)
    await createNotification({
      userId: dualId,
      title: "New Skill Request",
      message: "A student requested a React session.",
      type: "Requests",
      link: "/mentor/requests",
      targetRole: "mentor",
    });
    await createNotification({
      userId: dualId,
      title: "Certificate Unlocked",
      message: "You unlocked a SkillSync certificate!",
      type: "Achievements",
      link: "/certificates",
      targetRole: "student",
    });

    // 2. Company posts draft & active jobs; Student applies -> Company receives real-time Socket.IO notification
    const draftJobRes = await apiJson("POST", "/api/company/jobs", {
      cookie: dualCookie,
      body: { title: "Draft QA Engineer", status: "draft" },
    });
    assert.equal(draftJobRes.status, 201);

    const activeJobRes = await apiJson("POST", "/api/company/jobs", {
      cookie: dualCookie,
      body: { title: "MERN Intern", location: "Remote", employmentType: "Internship", status: "active" },
    });
    assert.equal(activeJobRes.status, 201);
    const activeJobId = activeJobRes.data.job.id;

    const compEvtPromise1 = nextSocketEvent(companySock, "newNotification");
    const applyRes = await apiJson("POST", `/api/jobs/${activeJobId}/apply`, {
      cookie: studentCookie,
      body: { coverLetter: "Excited to join NovaCorp!" },
    });
    assert.equal(applyRes.status, 201);
    const appId = applyRes.data.application.id;

    const compEvt1 = await compEvtPromise1;
    assert.equal(compEvt1.notification.type, "Applications");
    assert.equal(compEvt1.notification.targetRole, "company");

    // 3. Company shortlists applicant -> Student receives real-time Socket.IO Applications notification
    const stuEvtPromise1 = nextSocketEvent(studentSock, "newNotification");
    const shortlistRes = await apiJson("PUT", `/api/company/applications/${appId}/status`, {
      cookie: dualCookie,
      body: { status: "shortlisted" },
    });
    assert.equal(shortlistRes.status, 200);
    const stuEvt1 = await stuEvtPromise1;
    assert.equal(stuEvt1.notification.type, "Applications");
    assert.equal(stuEvt1.notification.targetRole, "student");

    // 4. Company schedules interview -> Student receives real-time Socket.IO Interviews notification
    const stuEvtPromise2 = nextSocketEvent(studentSock, "newNotification");
    const schedRes = await apiJson("POST", "/api/company/interviews", {
      cookie: dualCookie,
      body: {
        applicationId: appId,
        interviewDate: "2026-12-30",
        interviewTime: "03:00 PM",
        interviewType: "Online Video",
        meetingLink: "https://meet.example.com/room1",
      },
    });
    assert.equal(schedRes.status, 201);
    const ivId = schedRes.data.interview.id;
    const stuEvt2 = await stuEvtPromise2;
    assert.equal(stuEvt2.notification.type, "Interviews");
    assert.equal(stuEvt2.notification.link, "/interviews");

    // 5. Company reschedules interview -> Student receives real-time Interview update notification
    const stuEvtPromise3 = nextSocketEvent(studentSock, "newNotification");
    const updIvRes = await apiJson("PUT", `/api/company/interviews/${ivId}`, {
      cookie: dualCookie,
      body: { status: "rescheduled", interviewTime: "04:30 PM" },
    });
    assert.equal(updIvRes.status, 200);
    const stuEvt3 = await stuEvtPromise3;
    assert.equal(stuEvt3.notification.type, "Interviews");
    assert.match(stuEvt3.notification.message, /04:30 PM/);

    // 6. Admin verifies company & approves draft job -> Company receives real-time System notifications
    const compEvtPromise2 = nextSocketEvent(companySock, "newNotification");
    assert.equal((await apiJson("PUT", `/api/admin/companies/${dualId}/verify`, { cookie: adminCookie })).status, 200);
    const compEvt2 = await compEvtPromise2;
    assert.equal(compEvt2.notification.type, "System");
    assert.equal(compEvt2.notification.targetRole, "company");

    const compEvtPromise3 = nextSocketEvent(companySock, "newNotification");
    assert.equal((await apiJson("PUT", `/api/admin/jobs/${draftJobRes.data.job.id}/approve`, { cookie: adminCookie })).status, 200);
    const compEvt3 = await compEvtPromise3;
    assert.equal(compEvt3.notification.title, "Job Approved");

    // 7. Role isolation checks for dual-role account (student / mentor / company)
    const dualMentorNotifs = await apiJson("GET", "/api/notifications?role=mentor", { cookie: dualCookie });
    assert.equal(dualMentorNotifs.data.notifications.some((n) => n.type === "Requests"), true);
    assert.equal(dualMentorNotifs.data.notifications.some((n) => n.targetRole === "company"), false);

    const dualStudentNotifs = await apiJson("GET", "/api/notifications?role=student", { cookie: dualCookie });
    assert.equal(dualStudentNotifs.data.notifications.some((n) => n.type === "Achievements"), true);
    assert.equal(dualStudentNotifs.data.notifications.some((n) => n.targetRole === "company"), false);

    const dualCompanyNotifs = await apiJson("GET", "/api/notifications?role=company", { cookie: dualCookie });
    assert.equal(dualCompanyNotifs.data.unreadCount, 3); // 1 application + 1 verified + 1 job approved

    // 8. Unread count, mark single read, mark role read-all (leaves other roles unread!), delete
    const stuUnreadBefore = await apiJson("GET", "/api/notifications/unread-count?role=student", { cookie: studentCookie });
    assert.equal(stuUnreadBefore.data.count, 3); // shortlisted + interview scheduled + interview rescheduled

    const firstStuNotifId = String(stuEvt1.notification._id);
    assert.equal((await apiJson("PUT", `/api/notifications/${firstStuNotifId}/read`, { cookie: studentCookie })).status, 200);
    const stuUnreadAfterOne = await apiJson("GET", "/api/notifications/unread-count?role=student", { cookie: studentCookie });
    assert.equal(stuUnreadAfterOne.data.count, 2);

    // Dual-role user marks company notifications all read -> mentor notification remains unread!
    assert.equal((await apiJson("PUT", "/api/notifications/read-all?role=company", { cookie: dualCookie })).status, 200);
    assert.equal((await apiJson("GET", "/api/notifications/unread-count?role=company", { cookie: dualCookie })).data.count, 0);
    assert.equal((await apiJson("GET", "/api/notifications/unread-count?role=mentor", { cookie: dualCookie })).data.count, 1);

    // Ownership guard on delete: student cannot delete company's notification
    const compNotifId = String(compEvt1.notification._id);
    await apiJson("DELETE", `/api/notifications/${compNotifId}`, { cookie: studentCookie });
    assert.ok(await Notification.findById(compNotifId).lean());

    // Student can delete their own notification
    assert.equal((await apiJson("DELETE", `/api/notifications/${firstStuNotifId}`, { cookie: studentCookie })).status, 200);
    assert.equal(await Notification.findById(firstStuNotifId).lean(), null);
  } finally {
    studentSock.disconnect();
    companySock.disconnect();
  }
});
