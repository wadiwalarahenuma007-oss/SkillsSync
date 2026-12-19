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
const { setGithubCodeExchanger } = require("../controllers/githubAuthController");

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
  const setCookies =
    typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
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
  return { jar, rawSetCookies: setCookies };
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
  const { rawSetCookies } = collectCookies(res, nextJar);
  const data = await res.json().catch(() => null);
  return {
    status: res.status,
    location: res.headers.get("location") || "",
    data,
    jar: nextJar,
    rawSetCookies,
  };
}

test.before(async () => {
  if (!process.env.JWT_SECRET) process.env.JWT_SECRET = "test_jwt_secret_skillsync";
  prevClientId = process.env.GITHUB_CLIENT_ID;
  prevClientSecret = process.env.GITHUB_CLIENT_SECRET;

  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  httpServer = http.createServer(buildApp());
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  setGithubCodeExchanger(null);
  if (prevClientId === undefined) delete process.env.GITHUB_CLIENT_ID;
  else process.env.GITHUB_CLIENT_ID = prevClientId;
  if (prevClientSecret === undefined) delete process.env.GITHUB_CLIENT_SECRET;
  else process.env.GITHUB_CLIENT_SECRET = prevClientSecret;

  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

test("1. Missing GitHub config redirects gracefully without crashing", async () => {
  delete process.env.GITHUB_CLIENT_ID;
  delete process.env.GITHUB_CLIENT_SECRET;

  const statusRes = await rawRequest("GET", "/api/auth/github/status");
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.configured, false);

  const loginStart = await rawRequest("GET", "/api/auth/github?mode=login&origin=http://localhost:5173");
  assert.equal(loginStart.status, 302);
  assert.match(loginStart.location, /^http:\/\/localhost:5173\/login\?oauth_error=github_not_configured$/);
});

test("2. New GitHub Student registration creates User and HTTP-only JWT cookie", async () => {
  process.env.GITHUB_CLIENT_ID = "gh-client-test";
  process.env.GITHUB_CLIENT_SECRET = "gh-secret-test";

  setGithubCodeExchanger(async () => ({
    id: "9001001",
    login: "dev-ananya",
    name: "Ananya GitHub",
    email: "Ananya.GitHub@skillsync.test",
    emailVerified: true,
    avatar_url: "https://avatars.githubusercontent.com/u/9001001",
  }));

  const startRes = await rawRequest("GET", "/api/auth/github?mode=register&role=student&origin=http://localhost:5173");
  assert.equal(startRes.status, 302);
  const authUrl = new URL(startRes.location);
  const state = authUrl.searchParams.get("state");
  assert.ok(state);
  assert.equal(authUrl.origin, "https://github.com");

  const cbRes = await rawRequest(
    "GET",
    `/api/auth/github/callback?code=gh_code_1&state=${encodeURIComponent(state)}`,
    { jar: startRes.jar }
  );
  assert.equal(cbRes.status, 302);
  assert.equal(cbRes.location, "http://localhost:5173/login?github_auth=success");
  assert.ok(cbRes.jar.get("token"));
  assert.ok(cbRes.rawSetCookies.some((c) => c.includes("token=") && /httponly/i.test(c)));

  const profileRes = await rawRequest("GET", "/api/auth/profile", { jar: cbRes.jar });
  assert.equal(profileRes.status, 200);
  assert.equal(profileRes.data.user.email, "ananya.github@skillsync.test");
  assert.equal(profileRes.data.user.authProvider, "github");
  assert.equal(profileRes.data.user.role, "student");
  assert.equal(profileRes.data.user.emailVerified, true);
});

test("3. New GitHub Company & Mentor onboarding enforces role fields and blocks admin", async () => {
  process.env.GITHUB_CLIENT_ID = "gh-client-test";
  process.env.GITHUB_CLIENT_SECRET = "gh-secret-test";

  setGithubCodeExchanger(async () => ({
    id: "9001002",
    login: "cloud-hr",
    name: "Cloud HR",
    email: "hr@cloudgh.test",
    emailVerified: true,
    avatar_url: "",
  }));

  const coStart = await rawRequest("GET", "/api/auth/github?mode=register&role=company&origin=http://localhost:5173");
  const coState = new URL(coStart.location).searchParams.get("state");
  const coCb = await rawRequest(
    "GET",
    `/api/auth/github/callback?code=co_code&state=${encodeURIComponent(coState)}`,
    { jar: coStart.jar }
  );
  assert.equal(coCb.status, 302);
  assert.equal(coCb.location, "http://localhost:5173/register?github_action=complete_signup&role=company");
  assert.equal(coCb.jar.get("token"), undefined);

  const adminAttempt = await rawRequest("POST", "/api/auth/github/complete", {
    body: { role: "admin", name: "Evil Admin" },
    jar: coCb.jar,
  });
  assert.equal(adminAttempt.status, 403);

  const missingCompany = await rawRequest("POST", "/api/auth/github/complete", {
    body: { role: "company", name: "Cloud HR" },
    jar: coCb.jar,
  });
  assert.equal(missingCompany.status, 400);

  const coComplete = await rawRequest("POST", "/api/auth/github/complete", {
    body: {
      role: "company",
      name: "Cloud HR",
      companyName: "CloudWorks Inc",
      companyWebsite: "https://cloudworks.test",
    },
    jar: coCb.jar,
  });
  assert.equal(coComplete.status, 201);
  assert.equal(coComplete.data.user.role, "company");
  assert.equal(coComplete.data.user.isCompany, true);
  assert.equal(coComplete.data.user.companyName, "CloudWorks Inc");
  assert.ok(coComplete.jar.get("token"));

  // Mentor onboarding keeps pending status until admin approval
  setGithubCodeExchanger(async () => ({
    id: "9001003",
    login: "mentor-gh",
    name: "Vikram Mentor",
    email: "vikram.gh@skillsync.test",
    emailVerified: true,
    avatar_url: "",
  }));

  const mStart = await rawRequest("GET", "/api/auth/github?mode=register&role=mentor&origin=http://localhost:5173");
  const mState = new URL(mStart.location).searchParams.get("state");
  const mCb = await rawRequest(
    "GET",
    `/api/auth/github/callback?code=m_code&state=${encodeURIComponent(mState)}`,
    { jar: mStart.jar }
  );
  assert.equal(mCb.location, "http://localhost:5173/register?github_action=complete_signup&role=mentor");

  const mComplete = await rawRequest("POST", "/api/auth/github/complete", {
    body: {
      role: "mentor",
      name: "Vikram Mentor",
      qualification: "Staff Engineer",
      skills: "Go, Kubernetes",
    },
    jar: mCb.jar,
  });
  assert.equal(mComplete.status, 201);
  assert.equal(mComplete.data.mentorPending, true);
  assert.equal(mComplete.jar.get("token"), undefined);

  const createdApp = await MentorApplication.findOne({}).populate("user");
  assert.equal(createdApp.user.email, "vikram.gh@skillsync.test");
  assert.equal(createdApp.status, "pending");
});

test("4. Verified email securely links existing account, preserves role/profile, and prevents duplicates", async () => {
  process.env.GITHUB_CLIENT_ID = "gh-client-test";
  process.env.GITHUB_CLIENT_SECRET = "gh-secret-test";

  const existingDual = await User.create({
    name: "Original Dual Name",
    email: "dual.link@skillsync.test",
    password: "LocalPassword123!",
    authProvider: "local",
    role: "student",
    isMentor: true,
    mentorApplicationStatus: "approved",
    isCompany: true,
    companyName: "Dual Corp",
    profilePicture: "/uploads/original-avatar.png",
  });

  setGithubCodeExchanger(async () => ({
    id: "9002001",
    login: "dual-gh",
    name: "Different GitHub Name",
    email: "dual.link@skillsync.test",
    emailVerified: true,
    avatar_url: "https://avatars.githubusercontent.com/u/9002001",
  }));

  const s1 = await rawRequest("GET", "/api/auth/github?mode=login&origin=http://localhost:5173");
  const st1 = new URL(s1.location).searchParams.get("state");
  const cb1 = await rawRequest(
    "GET",
    `/api/auth/github/callback?code=link_code&state=${encodeURIComponent(st1)}`,
    { jar: s1.jar }
  );
  assert.equal(cb1.status, 302);
  assert.equal(cb1.location, "http://localhost:5173/login?github_auth=success");
  assert.ok(cb1.jar.get("token"));

  // Second login does not create duplicates
  const s2 = await rawRequest("GET", "/api/auth/github?mode=login&origin=http://localhost:5173");
  const st2 = new URL(s2.location).searchParams.get("state");
  const cb2 = await rawRequest(
    "GET",
    `/api/auth/github/callback?code=link_code_2&state=${encodeURIComponent(st2)}`,
    { jar: s2.jar }
  );
  assert.equal(cb2.location, "http://localhost:5173/login?github_auth=success");

  const users = await User.find({ email: "dual.link@skillsync.test" });
  assert.equal(users.length, 1);
  const updated = users[0];
  assert.equal(String(updated._id), String(existingDual._id));
  assert.equal(updated.githubId, "9002001");
  assert.equal(updated.authProvider, "hybrid");
  assert.equal(updated.name, "Original Dual Name");
  assert.equal(updated.profilePicture, "/uploads/original-avatar.png");
  assert.equal(updated.isMentor, true);
  assert.equal(updated.isCompany, true);
  assert.equal(updated.mentorApplicationStatus, "approved");
});

test("5. Rejects unverified and missing GitHub emails without auto-linking or creating users", async () => {
  process.env.GITHUB_CLIENT_ID = "gh-client-test";
  process.env.GITHUB_CLIENT_SECRET = "gh-secret-test";

  await User.create({
    name: "Protected Local User",
    email: "victim.gh@skillsync.test",
    password: "LocalPassword123!",
    role: "student",
    authProvider: "local",
  });

  // Unverified email returned from GitHub must NEVER auto-link
  setGithubCodeExchanger(async () => ({
    id: "9003001",
    login: "unverified-gh",
    name: "Unverified User",
    email: null,
    emailVerified: false,
    hadUnverifiedEmail: true,
    avatar_url: "",
  }));

  const s1 = await rawRequest("GET", "/api/auth/github?mode=login&origin=http://localhost:5173");
  const st1 = new URL(s1.location).searchParams.get("state");
  const cb1 = await rawRequest(
    "GET",
    `/api/auth/github/callback?code=u_code&state=${encodeURIComponent(st1)}`,
    { jar: s1.jar }
  );
  assert.equal(cb1.status, 302);
  assert.equal(cb1.location, "http://localhost:5173/login?oauth_error=github_unverified_email");
  assert.equal(cb1.jar.get("token"), undefined);

  const victimAfter = await User.findOne({ email: "victim.gh@skillsync.test" });
  assert.equal(victimAfter.githubId, undefined);

  // Completely missing email
  setGithubCodeExchanger(async () => ({
    id: "9003002",
    login: "no-email-gh",
    name: "No Email",
    email: null,
    emailVerified: false,
    hadUnverifiedEmail: false,
    avatar_url: "",
  }));

  const s2 = await rawRequest("GET", "/api/auth/github?mode=register&role=student&origin=http://localhost:5173");
  const st2 = new URL(s2.location).searchParams.get("state");
  const cb2 = await rawRequest(
    "GET",
    `/api/auth/github/callback?code=ne_code&state=${encodeURIComponent(st2)}`,
    { jar: s2.jar }
  );
  assert.equal(cb2.location, "http://localhost:5173/register?oauth_error=github_no_email");
  assert.equal(await User.findOne({ githubId: "9003002" }), null);
});

test("6. Enforces admin block, mismatch protection, denial, invalid state, and exchange failures", async () => {
  process.env.GITHUB_CLIENT_ID = "gh-client-test";
  process.env.GITHUB_CLIENT_SECRET = "gh-secret-test";

  await User.create({
    name: "Admin User",
    email: "admin.gh@skillsync.test",
    password: "AdminPassword123!",
    role: "admin",
  });

  setGithubCodeExchanger(async () => ({
    id: "9004001",
    login: "admin-gh",
    name: "Admin",
    email: "admin.gh@skillsync.test",
    emailVerified: true,
  }));

  const sAdmin = await rawRequest("GET", "/api/auth/github?mode=login&origin=http://localhost:5173");
  const stAdmin = new URL(sAdmin.location).searchParams.get("state");
  const cbAdmin = await rawRequest(
    "GET",
    `/api/auth/github/callback?code=adm&state=${encodeURIComponent(stAdmin)}`,
    { jar: sAdmin.jar }
  );
  assert.equal(cbAdmin.location, "http://localhost:5173/login?oauth_error=admin_blocked");
  assert.equal(cbAdmin.jar.get("token"), undefined);

  // Linked GitHub mismatch on same email
  await User.create({
    name: "Existing GH User",
    email: "linked.gh@skillsync.test",
    githubId: "gh-original-111",
    authProvider: "github",
    role: "student",
    emailVerified: true,
  });

  setGithubCodeExchanger(async () => ({
    id: "gh-different-999",
    login: "imposter",
    name: "Different GH",
    email: "linked.gh@skillsync.test",
    emailVerified: true,
  }));
  const sMismatch = await rawRequest("GET", "/api/auth/github?mode=login&origin=http://localhost:5173");
  const stMismatch = new URL(sMismatch.location).searchParams.get("state");
  const cbMismatch = await rawRequest(
    "GET",
    `/api/auth/github/callback?code=mis&state=${encodeURIComponent(stMismatch)}`,
    { jar: sMismatch.jar }
  );
  assert.equal(cbMismatch.location, "http://localhost:5173/login?oauth_error=github_mismatch");

  // Access denied by user on GitHub screen
  const sDeny = await rawRequest("GET", "/api/auth/github?mode=login&origin=http://localhost:5173");
  const stDeny = new URL(sDeny.location).searchParams.get("state");
  const cbDeny = await rawRequest(
    "GET",
    `/api/auth/github/callback?error=access_denied&state=${encodeURIComponent(stDeny)}`,
    { jar: sDeny.jar }
  );
  assert.equal(cbDeny.location, "http://localhost:5173/login?oauth_error=github_cancelled");

  // Invalid state CSRF tampering
  const cbBadState = await rawRequest(
    "GET",
    "/api/auth/github/callback?code=abc&state=tampered.state.token"
  );
  assert.equal(cbBadState.location, "http://localhost:5173/login?oauth_error=invalid_state");

  // Upstream token exchange/network error
  setGithubCodeExchanger(async () => {
    throw new Error("GitHub network timeout");
  });
  const sFail = await rawRequest("GET", "/api/auth/github?mode=login&origin=http://localhost:5173");
  const stFail = new URL(sFail.location).searchParams.get("state");
  const cbFail = await rawRequest(
    "GET",
    `/api/auth/github/callback?code=err_code&state=${encodeURIComponent(stFail)}`,
    { jar: sFail.jar }
  );
  assert.equal(cbFail.location, "http://localhost:5173/login?oauth_error=github_oauth_failed");
});
