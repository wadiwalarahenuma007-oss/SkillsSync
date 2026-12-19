require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const express = require("express");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const User = require("../models/user");
const MentorApplication = require("../models/MentorApplication");
const authRoutes = require("../routes/authRoutes");
const { setGoogleCodeExchanger } = require("../controllers/googleAuthController");

let mongoServer;
let httpServer;
let baseUrl;
let prevClientId;
let prevClientSecret;

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/auth", authRoutes);
  return app;
}

function collectCookies(res, jar = new Map()) {
  const setCookies = typeof res.headers.getSetCookie === "function"
    ? res.headers.getSetCookie()
    : [];
  for (const raw of setCookies) {
    const [pair] = raw.split(";");
    const eqIdx = pair.indexOf("=");
    if (eqIdx > 0) {
      const k = pair.slice(0, eqIdx).trim();
      const v = pair.slice(eqIdx + 1).trim();
      if (!v) jar.delete(k);
      else jar.set(k, v);
    }
  }
  return jar;
}

function cookieHeader(jar) {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function rawRequest(method, urlPath, { body, jar } = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    redirect: "manual",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(jar && jar.size > 0 ? { Cookie: cookieHeader(jar) } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const nextJar = jar || new Map();
  collectCookies(res, nextJar);
  const data = await res.json().catch(() => null);
  return {
    status: res.status,
    location: res.headers.get("location") || "",
    data,
    jar: nextJar,
  };
}

test.before(async () => {
  if (!process.env.JWT_SECRET) process.env.JWT_SECRET = "test_jwt_secret_skillsync";
  prevClientId = process.env.GOOGLE_CLIENT_ID;
  prevClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const app = buildApp();
  httpServer = http.createServer(app);
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  setGoogleCodeExchanger(null);
  if (prevClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
  else process.env.GOOGLE_CLIENT_ID = prevClientId;
  if (prevClientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
  else process.env.GOOGLE_CLIENT_SECRET = prevClientSecret;

  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

test("1. Missing Google OAuth config redirects gracefully without exposing errors", async () => {
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;

  const statusRes = await rawRequest("GET", "/api/auth/google/status");
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.configured, false);

  const loginStart = await rawRequest("GET", "/api/auth/google?mode=login&origin=http://localhost:5173");
  assert.equal(loginStart.status, 302);
  assert.match(loginStart.location, /^http:\/\/localhost:5173\/login\?oauth_error=not_configured$/);

  const regStart = await rawRequest("GET", "/api/auth/google?mode=register&role=company&origin=http://localhost:5173");
  assert.equal(regStart.status, 302);
  assert.match(regStart.location, /^http:\/\/localhost:5173\/register\?oauth_error=not_configured$/);
});

test("2. Google OAuth Student signup & login issues HTTP-only JWT cookie", async () => {
  process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";

  const statusRes = await rawRequest("GET", "/api/auth/google/status");
  assert.equal(statusRes.data.configured, true);

  // Start OAuth as new student
  const start = await rawRequest("GET", "/api/auth/google?mode=login&role=student&origin=http://localhost:5173");
  assert.equal(start.status, 302);
  const authUrl = new URL(start.location);
  assert.equal(authUrl.origin, "https://accounts.google.com");
  const state = authUrl.searchParams.get("state");
  assert.ok(state);
  assert.ok(start.jar.has("ss_oauth_state"));

  setGoogleCodeExchanger(async () => ({
    sub: "google-sub-student-1",
    email: "google.student@skillsync.test",
    email_verified: true,
    name: "Google Student",
    picture: "https://lh3.googleusercontent.com/a/default",
  }));

  const cb = await rawRequest(
    "GET",
    `/api/auth/google/callback?code=auth-code-1&state=${encodeURIComponent(state)}`,
    { jar: start.jar }
  );
  assert.equal(cb.status, 302);
  assert.equal(cb.location, "http://localhost:5173/login?google_auth=success");
  assert.ok(cb.jar.has("token"));

  const profileRes = await rawRequest("GET", "/api/auth/profile", { jar: cb.jar });
  assert.equal(profileRes.status, 200);
  assert.equal(profileRes.data.user.email, "google.student@skillsync.test");
  assert.equal(profileRes.data.user.role, "student");

  const created = await User.findOne({ email: "google.student@skillsync.test" });
  assert.equal(created.authProvider, "google");
  assert.equal(created.googleId, "google-sub-student-1");
  assert.equal(created.emailVerified, true);
});

test("3. Google OAuth Company & Mentor onboarding collects required role fields and rejects admin", async () => {
  process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";

  // Company signup flow
  const startCo = await rawRequest("GET", "/api/auth/google?mode=register&role=company&origin=http://localhost:5173");
  const coState = new URL(startCo.location).searchParams.get("state");

  setGoogleCodeExchanger(async () => ({
    sub: "google-sub-company-1",
    email: "recruiter@novatech.test",
    email_verified: true,
    name: "Nova Recruiter",
    picture: "",
  }));

  const cbCo = await rawRequest(
    "GET",
    `/api/auth/google/callback?code=co-code&state=${encodeURIComponent(coState)}`,
    { jar: startCo.jar }
  );
  assert.equal(cbCo.status, 302);
  assert.equal(cbCo.location, "http://localhost:5173/register?google_action=complete_signup&role=company");
  assert.equal(cbCo.jar.has("token"), false);
  assert.ok(cbCo.jar.has("ss_oauth_pending"));

  const pendingRes = await rawRequest("GET", "/api/auth/google/pending", { jar: cbCo.jar });
  assert.equal(pendingRes.status, 200);
  assert.equal(pendingRes.data.pending.email, "recruiter@novatech.test");

  // Reject admin elevation
  const adminAttempt = await rawRequest("POST", "/api/auth/google/complete", {
    jar: cbCo.jar,
    body: { role: "admin", name: "Hacker" },
  });
  assert.equal(adminAttempt.status, 403);

  // Enforce companyName
  const missingCoName = await rawRequest("POST", "/api/auth/google/complete", {
    jar: cbCo.jar,
    body: { role: "company", name: "Nova Recruiter", companyName: "" },
  });
  assert.equal(missingCoName.status, 400);

  // Complete company creation
  const completeCo = await rawRequest("POST", "/api/auth/google/complete", {
    jar: cbCo.jar,
    body: { role: "company", name: "Nova Recruiter", companyName: "NovaTech Labs", companyWebsite: "https://novatech.test" },
  });
  assert.equal(completeCo.status, 201);
  assert.equal(completeCo.data.user.role, "company");
  assert.equal(completeCo.data.user.isCompany, true);
  assert.ok(completeCo.jar.has("token"));

  // Mentor signup flow remains pending until admin approval
  const startMentor = await rawRequest("GET", "/api/auth/google?mode=register&role=mentor&origin=http://localhost:5173");
  const mState = new URL(startMentor.location).searchParams.get("state");
  setGoogleCodeExchanger(async () => ({
    sub: "google-sub-mentor-1",
    email: "google.mentor@skillsync.test",
    email_verified: true,
    name: "Google Mentor",
  }));
  const cbMentor = await rawRequest(
    "GET",
    `/api/auth/google/callback?code=m-code&state=${encodeURIComponent(mState)}`,
    { jar: startMentor.jar }
  );
  assert.match(cbMentor.location, /\/register\?google_action=complete_signup&role=mentor/);

  const completeMentor = await rawRequest("POST", "/api/auth/google/complete", {
    jar: cbMentor.jar,
    body: { role: "mentor", qualification: "M.Tech", experience: "4 years", skills: "React, Node" },
  });
  assert.equal(completeMentor.status, 201);
  assert.equal(completeMentor.data.mentorPending, true);
  assert.equal(completeMentor.jar.has("token"), false);
  const mentorApp = await MentorApplication.findOne({ qualification: "M.Tech" });
  assert.equal(mentorApp.status, "pending");

  // Pending mentor trying Google login is blocked cleanly with mentor_pending
  const mRetry = await rawRequest("GET", "/api/auth/google?mode=login&origin=http://localhost:5173");
  const mRetryState = new URL(mRetry.location).searchParams.get("state");
  const mRetryCb = await rawRequest(
    "GET",
    `/api/auth/google/callback?code=m-code2&state=${encodeURIComponent(mRetryState)}`,
    { jar: mRetry.jar }
  );
  assert.equal(mRetryCb.location, "http://localhost:5173/login?oauth_error=mentor_pending");
  assert.equal(mRetryCb.jar.has("token"), false);
});

test("4. Existing matching-email & Dual-Role account requires verified password link; Admin blocked; Cancelled/invalid handled", async () => {
  process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";

  // Existing Admin & Existing Dual-Role User
  await User.create({
    name: "Admin Guard",
    email: "admin.guard@skillsync.test",
    password: "Password123!",
    role: "admin",
  });
  const dualUser = await User.create({
    name: "Dual Role User",
    email: "dual.google@skillsync.test",
    password: "Password123!",
    role: "student",
    isCompany: true,
    companyName: "DualWorks",
  });

  // 4a. Admin account cannot sign in via Google
  const adminStart = await rawRequest("GET", "/api/auth/google?mode=login&origin=http://localhost:5173");
  const adminState = new URL(adminStart.location).searchParams.get("state");
  setGoogleCodeExchanger(async () => ({
    sub: "google-sub-admin",
    email: "admin.guard@skillsync.test",
    email_verified: true,
    name: "Admin Guard",
  }));
  const adminCb = await rawRequest(
    "GET",
    `/api/auth/google/callback?code=admin-c&state=${encodeURIComponent(adminState)}`,
    { jar: adminStart.jar }
  );
  assert.equal(adminCb.location, "http://localhost:5173/login?oauth_error=admin_blocked");
  assert.equal(adminCb.jar.has("token"), false);

  // 4b. Existing dual-role local account is NOT auto-linked without password proof
  const dualStart = await rawRequest("GET", "/api/auth/google?mode=login&origin=http://localhost:5173");
  const dualState = new URL(dualStart.location).searchParams.get("state");
  setGoogleCodeExchanger(async () => ({
    sub: "google-sub-dual-1",
    email: "dual.google@skillsync.test",
    email_verified: true,
    name: "Dual Role User",
  }));
  const dualCb = await rawRequest(
    "GET",
    `/api/auth/google/callback?code=dual-c&state=${encodeURIComponent(dualState)}`,
    { jar: dualStart.jar }
  );
  assert.equal(
    dualCb.location,
    "http://localhost:5173/login?google_action=link_required&email=dual.google%40skillsync.test"
  );
  assert.equal(dualCb.jar.has("token"), false);
  const unlinkedCheck = await User.findById(dualUser._id);
  assert.equal(unlinkedCheck.googleId, undefined);

  // Wrong password rejects link cleanly
  const wrongLink = await rawRequest("POST", "/api/auth/google/link", {
    jar: dualCb.jar,
    body: { password: "WrongPassword" },
  });
  assert.equal(wrongLink.status, 401);
  assert.equal(wrongLink.jar.has("token"), false);

  // Correct password links Google + preserves dual roles
  const okLink = await rawRequest("POST", "/api/auth/google/link", {
    jar: dualCb.jar,
    body: { password: "Password123!" },
  });
  assert.equal(okLink.status, 200);
  assert.equal(okLink.data.user.role, "student");
  assert.equal(okLink.data.user.isCompany, true);
  assert.ok(okLink.jar.has("token"));

  // Email/password login continues working for hybrid user
  const localLogin = await rawRequest("POST", "/api/auth/login", {
    body: { email: "dual.google@skillsync.test", password: "Password123!" },
  });
  assert.equal(localLogin.status, 200);
  assert.equal(localLogin.data.user.isCompany, true);

  // 4c. Cancelled OAuth login & forged state handled safely
  const cancelStart = await rawRequest("GET", "/api/auth/google?mode=login&origin=http://localhost:5173");
  const cancelState = new URL(cancelStart.location).searchParams.get("state");
  const cancelCb = await rawRequest(
    "GET",
    `/api/auth/google/callback?error=access_denied&state=${encodeURIComponent(cancelState)}`,
    { jar: cancelStart.jar }
  );
  assert.equal(cancelCb.location, "http://localhost:5173/login?oauth_error=cancelled");

  const forgedCb = await rawRequest("GET", "/api/auth/google/callback?code=abc&state=forged");
  assert.equal(forgedCb.location, "http://localhost:5173/login?oauth_error=invalid_state");

  // 4d. Unverified Google email rejected
  const unvStart = await rawRequest("GET", "/api/auth/google?mode=login&origin=http://localhost:5173");
  const unvState = new URL(unvStart.location).searchParams.get("state");
  setGoogleCodeExchanger(async () => ({
    sub: "google-sub-unv",
    email: "unverified@skillsync.test",
    email_verified: false,
    name: "Unverified",
  }));
  const unvCb = await rawRequest(
    "GET",
    `/api/auth/google/callback?code=unv&state=${encodeURIComponent(unvState)}`,
    { jar: unvStart.jar }
  );
  assert.equal(unvCb.location, "http://localhost:5173/login?oauth_error=unverified_email");
});
