require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const express = require("express");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const User = require("../models/user");
const authRoutes = require("../routes/authRoutes");
const aiAssistantRoutes = require("../routes/aiAssistantRoutes");
const { setAiAssistantFn, AiServiceError } = require("../utils/aiResumeAnalyzer");
const { resetAiAssistantUsageTracking } = require("../controllers/aiAssistantController");

let mongoServer;
let httpServer;
let baseUrl;

let prevGemini;
let prevOpenAi;
let prevGroq;
let prevWindowLimit;
let prevDailyLimit;

function buildApp() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.use(cookieParser());
  app.use("/api/auth", authRoutes);
  app.use("/api/ai-assistant", aiAssistantRoutes);
  return app;
}

function extractTokenCookie(res) {
  const setCookie = res.headers.get("set-cookie") || "";
  const match = setCookie.match(/token=([^;]+)/);
  return match ? `token=${match[1]}` : "";
}

async function createAndLoginUser({ name, email, role = "student", extra = {} }) {
  const user = await User.create({
    name,
    email,
    password: "Password123",
    role,
    authProvider: "local",
    isActive: true,
    ...extra,
  });

  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "Password123" }),
  });
  assert.equal(res.status, 200);
  const cookie = extractTokenCookie(res);
  assert.ok(cookie.startsWith("token="));
  return { user, cookie };
}

test.before(async () => {
  if (!process.env.JWT_SECRET) process.env.JWT_SECRET = "test_jwt_secret_skillsync";
  prevGemini = process.env.GEMINI_API_KEY;
  prevOpenAi = process.env.OPENAI_API_KEY;
  prevGroq = process.env.GROQ_API_KEY;
  prevWindowLimit = process.env.AI_ASSISTANT_WINDOW_LIMIT;
  prevDailyLimit = process.env.AI_ASSISTANT_DAILY_LIMIT;

  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  httpServer = http.createServer(buildApp());
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  setAiAssistantFn(null);
  resetAiAssistantUsageTracking();
  if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
  if (prevOpenAi !== undefined) process.env.OPENAI_API_KEY = prevOpenAi;
  if (prevGroq !== undefined) process.env.GROQ_API_KEY = prevGroq;
  if (prevWindowLimit !== undefined) process.env.AI_ASSISTANT_WINDOW_LIMIT = prevWindowLimit;
  else delete process.env.AI_ASSISTANT_WINDOW_LIMIT;
  if (prevDailyLimit !== undefined) process.env.AI_ASSISTANT_DAILY_LIMIT = prevDailyLimit;
  else delete process.env.AI_ASSISTANT_DAILY_LIMIT;

  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

test.beforeEach(() => {
  setAiAssistantFn(null);
  resetAiAssistantUsageTracking();
  process.env.AI_ASSISTANT_WINDOW_LIMIT = "20";
  process.env.AI_ASSISTANT_DAILY_LIMIT = "60";
});

test("Rejects unauthenticated requests and admin role access cleanly", async () => {
  const unauthSession = await fetch(`${baseUrl}/api/ai-assistant/session`);
  assert.equal(unauthSession.status, 401);

  const unauthChat = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Hello" }),
  });
  assert.equal(unauthChat.status, 401);

  const { cookie: adminCookie } = await createAndLoginUser({
    name: "Platform Admin",
    email: "admin-ai-test@skillsync.test",
    role: "admin",
  });

  const adminSession = await fetch(`${baseUrl}/api/ai-assistant/session`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(adminSession.status, 403);

  const adminChat = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ message: "Hello" }),
  });
  assert.equal(adminChat.status, 403);
});

test("Returns role-specific welcome messages and suggestions without calling Gemini", async () => {
  let aiCallCount = 0;
  setAiAssistantFn(async () => {
    aiCallCount += 1;
    return "Should not be called";
  });

  const { cookie: studentCookie } = await createAndLoginUser({
    name: "Riya Student",
    email: "riya-ai@skillsync.test",
    role: "student",
  });
  const { cookie: mentorCookie } = await createAndLoginUser({
    name: "Arjun Mentor",
    email: "arjun-ai@skillsync.test",
    role: "mentor",
    extra: { isMentor: true, mentorApplicationStatus: "approved" },
  });
  const { cookie: companyCookie } = await createAndLoginUser({
    name: "HR TechNova",
    email: "hr-ai@skillsync.test",
    role: "company",
    extra: { isCompany: true, companyName: "TechNova" },
  });

  const sRes = await fetch(`${baseUrl}/api/ai-assistant/session`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(sRes.status, 200);
  const sData = await sRes.json();
  assert.equal(sData.role, "student");
  assert.equal(
    sData.welcomeMessage,
    "Hi! I'm your SkillSync Career Assistant. How can I help you with your career today?"
  );
  assert.deepEqual(sData.suggestedQuestions, [
    "How can I improve my resume?",
    "Help me prepare for interviews.",
    "What skills should I learn?",
    "Give me a roadmap to become a Full Stack Developer.",
  ]);

  const mRes = await fetch(`${baseUrl}/api/ai-assistant/session`, {
    headers: { Cookie: mentorCookie },
  });
  assert.equal(mRes.status, 200);
  const mData = await mRes.json();
  assert.equal(mData.role, "mentor");
  assert.equal(
    mData.welcomeMessage,
    "Hi! I'm your SkillSync Mentor Assistant. How can I help you guide your students today?"
  );
  assert.deepEqual(mData.suggestedQuestions, [
    "How can I guide a beginner in web development?",
    "Suggest a project for my students.",
    "How can I improve my mentoring sessions?",
    "Suggest a learning plan for a student.",
  ]);

  const cRes = await fetch(`${baseUrl}/api/ai-assistant/session`, {
    headers: { Cookie: companyCookie },
  });
  assert.equal(cRes.status, 200);
  const cData = await cRes.json();
  assert.equal(cData.role, "company");
  assert.equal(
    cData.welcomeMessage,
    "Hi! I'm your SkillSync Hiring Assistant. How can I help you with recruitment and hiring today?"
  );
  assert.deepEqual(cData.suggestedQuestions, [
    "Help me write a job description.",
    "Suggest interview questions for a React Developer.",
    "What skills should I look for in a candidate?",
    "Help me improve my hiring process.",
  ]);

  assert.equal(aiCallCount, 0);
});

test("Ignores spoofed frontend role and isolates role behavior and conversations per user", async () => {
  const capturedCalls = [];
  setAiAssistantFn(async (params) => {
    capturedCalls.push(params);
    return `[${params.role.toUpperCase()} REPLY] Tailored answer for ${params.message}`;
  });

  const { cookie: studentCookie } = await createAndLoginUser({
    name: "Asha Student",
    email: "asha-spoof@skillsync.test",
    role: "student",
  });
  const { cookie: otherStudentCookie } = await createAndLoginUser({
    name: "Kabir Student",
    email: "kabir-other@skillsync.test",
    role: "student",
  });

  // Pure student tries spoofing both `role` and `workspace` to company/mentor
  const spoofAttempt = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: studentCookie },
    body: JSON.stringify({
      message: "Help me improve my resume",
      role: "company",
      workspace: "mentor",
    }),
  });
  assert.equal(spoofAttempt.status, 200);
  const spoofData = await spoofAttempt.json();
  assert.equal(spoofData.role, "student");
  assert.match(spoofData.assistantMessage.text, /^\[STUDENT REPLY\]/);
  assert.equal(capturedCalls[0].role, "student");
  assert.match(capturedCalls[0].systemPrompt, /SkillSync Career Assistant/i);

  const convId = spoofData.conversationId;
  assert.ok(convId);

  // Another user cannot read or append to Asha's conversation
  const hijackRead = await fetch(`${baseUrl}/api/ai-assistant/conversations/${convId}`, {
    headers: { Cookie: otherStudentCookie },
  });
  assert.equal(hijackRead.status, 403);

  const hijackWrite = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: otherStudentCookie },
    body: JSON.stringify({
      message: "Show previous messages",
      conversationId: convId,
    }),
  });
  assert.equal(hijackWrite.status, 403);

  // Starting a new conversation clears active thread without calling AI
  const callsBeforeNew = capturedCalls.length;
  const newRes = await fetch(`${baseUrl}/api/ai-assistant/new`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: studentCookie },
    body: JSON.stringify({}),
  });
  assert.equal(newRes.status, 200);
  const newData = await newRes.json();
  assert.equal(newData.conversationId, null);
  assert.deepEqual(newData.messages, []);
  assert.equal(capturedCalls.length, callsBeforeNew);
});

test("Dual-role user cleanly accesses Student, Mentor, and Company assistants separately", async () => {
  setAiAssistantFn(async ({ role }) => `Verified ${role} guidance.`);

  const { cookie } = await createAndLoginUser({
    name: "MultiRole Dev",
    email: "multi-role-ai@skillsync.test",
    role: "student",
    extra: {
      isMentor: true,
      mentorApplicationStatus: "approved",
      isCompany: true,
      companyName: "DevStudio",
    },
  });

  const sChat = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "Roadmap for React?", workspace: "student" }),
  });
  assert.equal((await sChat.json()).role, "student");

  const mChat = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "How to structure mentoring?", workspace: "mentor" }),
  });
  assert.equal((await mChat.json()).role, "mentor");

  const cChat = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "React JD draft?", workspace: "company" }),
  });
  assert.equal((await cChat.json()).role, "company");
});

test("Validates empty, oversized, and rate-limited requests before calling Gemini", async () => {
  let aiCalls = 0;
  setAiAssistantFn(async () => {
    aiCalls += 1;
    return "Response ok";
  });

  const { cookie } = await createAndLoginUser({
    name: "Quota Tester",
    email: "quota-ai@skillsync.test",
    role: "student",
  });

  const emptyRes = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "   " }),
  });
  assert.equal(emptyRes.status, 400);

  const tooLongRes = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "x".repeat(2005) }),
  });
  assert.equal(tooLongRes.status, 400);

  const oversizedBodyRes = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "hi", padding: "z".repeat(40000) }),
  });
  assert.equal(oversizedBodyRes.status, 413);
  assert.equal(aiCalls, 0);

  // Enforce per-user window limit = 2
  process.env.AI_ASSISTANT_WINDOW_LIMIT = "2";
  const r1 = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "Question 1" }),
  });
  assert.equal(r1.status, 200);
  const d1 = await r1.json();
  assert.equal(d1.usage.remaining, 1);

  const r2 = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "Question 2" }),
  });
  assert.equal(r2.status, 200);
  const d2 = await r2.json();
  assert.equal(d2.usage.remaining, 0);

  const r3 = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "Question 3 should be blocked" }),
  });
  assert.equal(r3.status, 429);
  assert.equal(aiCalls, 2);
});

test("Returns clear 503 error without fake reply when Gemini API key is not configured", async () => {
  setAiAssistantFn(null);
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.GROQ_API_KEY;

  const { cookie } = await createAndLoginUser({
    name: "NoKey Student",
    email: "nokey-ai@skillsync.test",
    role: "student",
  });

  const sessionRes = await fetch(`${baseUrl}/api/ai-assistant/session`, {
    headers: { Cookie: cookie },
  });
  assert.equal(sessionRes.status, 200);
  const sessionData = await sessionRes.json();
  assert.equal(sessionData.configured, false);

  const chatRes = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "How can I improve my resume?" }),
  });
  assert.equal(chatRes.status, 503);
  const chatData = await chatRes.json();
  assert.equal(chatData.success, false);
  assert.equal(chatData.code, "AI_NOT_CONFIGURED");
  assert.equal(chatData.configured, false);
});

test("Handles upstream AI errors gracefully without fake responses", async () => {
  setAiAssistantFn(async () => {
    throw new AiServiceError("AI service could not process your request right now.", {
      statusCode: 502,
    });
  });

  const { cookie } = await createAndLoginUser({
    name: "Error Student",
    email: "err-ai@skillsync.test",
    role: "student",
  });

  const chatRes = await fetch(`${baseUrl}/api/ai-assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ message: "Help me prepare for interviews." }),
  });
  assert.equal(chatRes.status, 502);
  const errData = await chatRes.json();
  assert.equal(errData.success, false);
  assert.match(errData.message, /could not process/i);
});
