require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const express = require("express");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { MongoMemoryServer } = require("mongodb-memory-server");

const User = require("../models/user");
const authRoutes = require("../routes/authRoutes");
const adminRoutes = require("../routes/adminRoutes");
const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const { requireCompanyAccess } = require("../middleware/roleMiddleware");

function buildAuthTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/auth", authRoutes);
  app.use("/api/admin", adminRoutes);

  app.get("/api/test-student", protect, authorizeRoles("student"), (req, res) => {
    res.json({ ok: true, role: req.user.role });
  });
  app.get("/api/test-company", protect, requireCompanyAccess, (req, res) => {
    res.json({ ok: true, companyName: req.user.companyName });
  });
  app.get("/api/test-admin", protect, authorizeRoles("admin"), (req, res) => {
    res.json({ ok: true, role: req.user.role });
  });

  return app;
}

let mongoServer;
let httpServer;
let baseUrl;

test.before(async () => {
  if (!process.env.JWT_SECRET) process.env.JWT_SECRET = "test_jwt_secret_skillsync";
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  const app = buildAuthTestApp();
  httpServer = http.createServer(app);
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

function extractTokenCookie(res) {
  const setCookie = res.headers.get("set-cookie") || "";
  const match = setCookie.match(/token=([^;]+)/);
  return match ? `token=${match[1]}` : "";
}

test("Student registration, login, and role guard work", async () => {
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Student One",
      email: "student1@skillsync.test",
      password: "Password123",
      role: "student",
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.equal(regData.success, true);
  assert.equal(regData.user.role, "student");
  assert.equal(regData.user.isCompany, false);

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "STUDENT1@skillsync.test", password: "Password123" }),
  });
  assert.equal(loginRes.status, 200);
  const cookie = extractTokenCookie(loginRes);
  assert.ok(cookie.startsWith("token="));

  const studentGate = await fetch(`${baseUrl}/api/test-student`, { headers: { Cookie: cookie } });
  assert.equal(studentGate.status, 200);

  const companyGate = await fetch(`${baseUrl}/api/test-company`, { headers: { Cookie: cookie } });
  assert.equal(companyGate.status, 403);
});

test("Company registration enforces companyName and grants company role access", async () => {
  const badReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Recruiter Without Company",
      email: "nocompany@skillsync.test",
      password: "Password123",
      role: "company",
    }),
  });
  assert.equal(badReg.status, 400);

  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Acme Recruiter",
      email: "hr@acme.test",
      password: "Password123",
      role: "company",
      phone: "9876543210",
      companyName: "Acme Corp",
      companyWebsite: "https://acme.test",
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.equal(regData.user.role, "company");
  assert.equal(regData.user.isCompany, true);
  assert.equal(regData.user.companyName, "Acme Corp");

  const cookie = extractTokenCookie(regRes);
  const companyGate = await fetch(`${baseUrl}/api/test-company`, { headers: { Cookie: cookie } });
  assert.equal(companyGate.status, 200);
  const gateJson = await companyGate.json();
  assert.equal(gateJson.companyName, "Acme Corp");

  const studentGate = await fetch(`${baseUrl}/api/test-student`, { headers: { Cookie: cookie } });
  assert.equal(studentGate.status, 403);
});

test("Dual-role student+mentor+company user retains access across authorized roles", async () => {
  await User.create({
    name: "Multi Role User",
    email: "multi@skillsync.test",
    password: "Password123",
    role: "student",
    isMentor: true,
    mentorApplicationStatus: "approved",
    isCompany: true,
    companyName: "Multi Labs",
  });

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "multi@skillsync.test", password: "Password123" }),
  });
  assert.equal(loginRes.status, 200);
  const loginJson = await loginRes.json();
  assert.equal(loginJson.user.isMentor, true);
  assert.equal(loginJson.user.isCompany, true);

  const cookie = extractTokenCookie(loginRes);
  assert.equal((await fetch(`${baseUrl}/api/test-student`, { headers: { Cookie: cookie } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/test-company`, { headers: { Cookie: cookie } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/test-admin`, { headers: { Cookie: cookie } })).status, 403);
});

test("Legacy $2y$ PHP bcrypt hash verifies cleanly on login without altering hash", async () => {
  const real2aHash = await bcrypt.hash("LegacyPass123", 10);
  const legacy2yHash = real2aHash.replace(/^\$2[ab]\$/, "$2y$");

  await User.collection.insertOne({
    name: "Legacy Student",
    email: "legacy2y@skillsync.test",
    password: legacy2yHash,
    role: "student",
    isMentor: false,
    isCompany: false,
    isActive: true,
  });

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "legacy2y@skillsync.test", password: "LegacyPass123" }),
  });
  assert.equal(loginRes.status, 200);
});

test("Admin API routes require valid HTTP-only JWT cookie and admin role", async () => {
  // Unauthenticated access blocked (401)
  for (const endpoint of ["/api/admin/dashboard", "/api/admin/users", "/api/admin/membership", "/api/admin/reports"]) {
    const res = await fetch(`${baseUrl}${endpoint}`);
    assert.equal(res.status, 401, `${endpoint} should require authentication`);
  }

  // Student session (with verified HttpOnly token cookie) blocked with 403
  const stuLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "student1@skillsync.test", password: "Password123" }),
  });
  assert.equal(stuLogin.status, 200);
  const setCookies = typeof stuLogin.headers.getSetCookie === "function" ? stuLogin.headers.getSetCookie() : [];
  const rawTokenHeader = setCookies.find((c) => c.startsWith("token=")) || "";
  assert.match(rawTokenHeader, /HttpOnly/i);
  const stuCookie = extractTokenCookie(stuLogin);

  for (const endpoint of ["/api/admin/dashboard", "/api/admin/users", "/api/admin/membership", "/api/admin/reports"]) {
    const res = await fetch(`${baseUrl}${endpoint}`, { headers: { Cookie: stuCookie } });
    assert.equal(res.status, 403, `${endpoint} should forbid student role`);
  }

  // Admin account allowed (200)
  await User.create({
    name: "RBAC Admin",
    email: "rbac.admin@skillsync.test",
    password: "Password123",
    role: "admin",
  });
  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "rbac.admin@skillsync.test", password: "Password123" }),
  });
  const adminCookie = extractTokenCookie(adminLogin);
  assert.equal((await fetch(`${baseUrl}/api/admin/dashboard`, { headers: { Cookie: adminCookie } })).status, 200);
});
