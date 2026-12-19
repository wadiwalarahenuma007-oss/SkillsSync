const mongoose = require("mongoose");
const AiAssistantConversation = require("../models/AiAssistantConversation");
const {
  AiServiceError,
  getAiAnalyzerConfigStatus,
  getAiAssistantRoleProfile,
  generateAiAssistantReply,
} = require("../utils/aiResumeAnalyzer");

const MAX_MESSAGE_LENGTH = 2000;
const VALID_ROLES = ["student", "mentor", "company"];

// Per-user sliding window tracker for burst protection and test determinism
const userUsageTimestamps = new Map();

function parsePositiveInt(val, fallback) {
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback;
}

function getUsageLimitConfig() {
  return {
    windowLimit: parsePositiveInt(process.env.AI_ASSISTANT_WINDOW_LIMIT, 20),
    windowMs: parsePositiveInt(process.env.AI_ASSISTANT_WINDOW_MINUTES, 15) * 60 * 1000,
    dailyLimit: parsePositiveInt(process.env.AI_ASSISTANT_DAILY_LIMIT, 60),
  };
}

function resetAiAssistantUsageTracking() {
  userUsageTimestamps.clear();
}

function getEntitledAssistantRoles(user) {
  if (!user || user.role === "admin") return [];
  const roles = [];
  if (user.role === "student") roles.push("student");
  if (user.role === "mentor" || (user.isMentor === true && user.mentorApplicationStatus === "approved")) {
    roles.push("mentor");
  }
  if (user.role === "company" || user.isCompany === true) {
    roles.push("company");
  }
  return Array.from(new Set(roles));
}

/**
 * Resolves the user's assistant persona strictly from the authenticated backend session.
 * Never trusts an arbitrary `role` supplied by the client. For verified dual-role accounts,
 * accepts a valid `workspace` hint ONLY if that role is explicitly entitled in the DB user record.
 */
function resolveAuthorizedAssistantRole(user, workspaceHint = "") {
  const entitled = getEntitledAssistantRoles(user);
  if (entitled.length === 0) return null;

  const cleanHint = String(workspaceHint || "").trim().toLowerCase();
  if (entitled.length > 1 && VALID_ROLES.includes(cleanHint) && entitled.includes(cleanHint)) {
    return cleanHint;
  }

  if (VALID_ROLES.includes(user.role) && entitled.includes(user.role)) {
    return user.role;
  }
  return entitled[0];
}

function computeUserUsageStatus(userId) {
  const key = String(userId);
  const { windowLimit, windowMs, dailyLimit } = getUsageLimitConfig();
  const now = Date.now();
  const dayStart = now - 24 * 60 * 60 * 1000;
  const windowStart = now - windowMs;

  const recentAll = (userUsageTimestamps.get(key) || []).filter((ts) => ts >= dayStart);
  userUsageTimestamps.set(key, recentAll);

  const usedInWindow = recentAll.filter((ts) => ts >= windowStart).length;
  const usedInDay = recentAll.length;

  const remainingWindow = Math.max(0, windowLimit - usedInWindow);
  const remainingDay = Math.max(0, dailyLimit - usedInDay);
  const remaining = Math.min(remainingWindow, remainingDay);

  const effectiveLimit = Math.min(windowLimit, dailyLimit);
  const limitExceeded = usedInWindow >= windowLimit || usedInDay >= dailyLimit;

  let resetAt = null;
  if (usedInWindow >= windowLimit) {
    const oldestInWindow = recentAll.find((ts) => ts >= windowStart);
    resetAt = oldestInWindow ? new Date(oldestInWindow + windowMs).toISOString() : null;
  } else if (usedInDay >= dailyLimit && recentAll[0]) {
    resetAt = new Date(recentAll[0] + 24 * 60 * 60 * 1000).toISOString();
  }

  return {
    limitExceeded,
    remaining,
    limit: effectiveLimit,
    windowLimit,
    dailyLimit,
    usedInWindow,
    usedInDay,
    resetAt,
  };
}

function recordUserUsage(userId) {
  const key = String(userId);
  const now = Date.now();
  const dayStart = now - 24 * 60 * 60 * 1000;
  const existing = (userUsageTimestamps.get(key) || []).filter((ts) => ts >= dayStart);
  existing.push(now);
  userUsageTimestamps.set(key, existing);
}

function formatMessagesForClient(messages = []) {
  return messages.map((m) => ({
    id: String(m._id || ""),
    sender: m.sender,
    text: m.text,
    createdAt: m.createdAt,
  }));
}

exports.getAssistantSession = async (req, res) => {
  try {
    const role = resolveAuthorizedAssistantRole(req.user, req.query?.workspace);
    if (!role) {
      return res.status(403).json({
        success: false,
        message: "SkillSync AI Assistant is available only for Student, Mentor, and Company accounts.",
      });
    }

    const profile = getAiAssistantRoleProfile(role);
    const configStatus = getAiAnalyzerConfigStatus();
    const usage = computeUserUsageStatus(req.user._id);

    const activeConv = await AiAssistantConversation.findOne({
      user: req.user._id,
      role,
      isActive: true,
    })
      .sort({ updatedAt: -1 })
      .lean();

    return res.json({
      success: true,
      configured: configStatus.configured,
      provider: configStatus.provider,
      role: profile.role,
      assistantLabel: profile.assistantLabel,
      welcomeMessage: profile.welcomeMessage,
      suggestedQuestions: profile.suggestedQuestions,
      conversationId: activeConv ? String(activeConv._id) : null,
      messages: activeConv ? formatMessagesForClient(activeConv.messages) : [],
      usage: {
        remaining: usage.remaining,
        limit: usage.limit,
        resetAt: usage.resetAt,
      },
    });
  } catch (err) {
    console.error("getAssistantSession error:", err?.message || "Unexpected error");
    return res.status(500).json({
      success: false,
      message: "Could not load AI assistant session.",
    });
  }
};

exports.startNewConversation = async (req, res) => {
  try {
    const role = resolveAuthorizedAssistantRole(req.user, req.body?.workspace || req.query?.workspace);
    if (!role) {
      return res.status(403).json({
        success: false,
        message: "SkillSync AI Assistant is available only for Student, Mentor, and Company accounts.",
      });
    }

    await AiAssistantConversation.updateMany(
      { user: req.user._id, role, isActive: true },
      { $set: { isActive: false } }
    );

    const profile = getAiAssistantRoleProfile(role);
    const usage = computeUserUsageStatus(req.user._id);

    return res.json({
      success: true,
      role: profile.role,
      assistantLabel: profile.assistantLabel,
      welcomeMessage: profile.welcomeMessage,
      suggestedQuestions: profile.suggestedQuestions,
      conversationId: null,
      messages: [],
      usage: {
        remaining: usage.remaining,
        limit: usage.limit,
        resetAt: usage.resetAt,
      },
    });
  } catch (err) {
    console.error("startNewConversation error:", err?.message || "Unexpected error");
    return res.status(500).json({
      success: false,
      message: "Could not start a new conversation.",
    });
  }
};

exports.getConversationById = async (req, res) => {
  try {
    const role = resolveAuthorizedAssistantRole(req.user, req.query?.workspace);
    if (!role) {
      return res.status(403).json({
        success: false,
        message: "Access Denied",
      });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID.",
      });
    }

    const conv = await AiAssistantConversation.findById(id).lean();
    if (!conv) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found.",
      });
    }

    if (String(conv.user) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this conversation.",
      });
    }

    return res.json({
      success: true,
      conversationId: String(conv._id),
      role: conv.role,
      messages: formatMessagesForClient(conv.messages),
    });
  } catch (err) {
    console.error("getConversationById error:", err?.message || "Unexpected error");
    return res.status(500).json({
      success: false,
      message: "Could not fetch conversation.",
    });
  }
};

exports.sendChatMessage = async (req, res) => {
  try {
    // Strictly resolve role from authenticated user — never trust req.body.role
    const role = resolveAuthorizedAssistantRole(req.user, req.body?.workspace);
    if (!role) {
      return res.status(403).json({
        success: false,
        message: "SkillSync AI Assistant is available only for Student, Mentor, and Company accounts.",
      });
    }

    const rawMessage = req.body?.message;
    if (typeof rawMessage !== "string") {
      return res.status(400).json({
        success: false,
        code: "INVALID_MESSAGE",
        message: "Message must be a non-empty text string.",
      });
    }

    const cleanMessage = rawMessage.trim();
    if (!cleanMessage) {
      return res.status(400).json({
        success: false,
        code: "EMPTY_MESSAGE",
        message: "Please type a question before sending.",
      });
    }

    if (cleanMessage.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        success: false,
        code: "MESSAGE_TOO_LONG",
        message: `Message is too long. Please keep questions under ${MAX_MESSAGE_LENGTH} characters.`,
      });
    }

    const usageBefore = computeUserUsageStatus(req.user._id);
    if (usageBefore.limitExceeded) {
      return res.status(429).json({
        success: false,
        code: "USAGE_LIMIT_EXCEEDED",
        message: "You have reached your SkillSync AI usage limit. Please wait a little while before sending more messages.",
        usage: {
          remaining: 0,
          limit: usageBefore.limit,
          resetAt: usageBefore.resetAt,
        },
      });
    }

    let conversation = null;
    const requestedConvId = req.body?.conversationId;
    if (requestedConvId) {
      if (!mongoose.Types.ObjectId.isValid(requestedConvId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID.",
        });
      }
      conversation = await AiAssistantConversation.findById(requestedConvId);
      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found.",
        });
      }
      if (String(conversation.user) !== String(req.user._id) || conversation.role !== role) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to access this conversation.",
        });
      }
    } else {
      conversation = await AiAssistantConversation.findOne({
        user: req.user._id,
        role,
        isActive: true,
      }).sort({ updatedAt: -1 });
    }

    const priorHistory = conversation ? conversation.messages.slice(-12) : [];

    const { reply, provider } = await generateAiAssistantReply({
      role,
      userName: req.user.name || "",
      history: priorHistory,
      message: cleanMessage,
    });

    if (!conversation) {
      conversation = new AiAssistantConversation({
        user: req.user._id,
        role,
        isActive: true,
        messages: [],
      });
    }

    const now = new Date();
    conversation.messages.push(
      { sender: "user", text: cleanMessage, createdAt: now },
      { sender: "assistant", text: reply, createdAt: new Date(now.getTime() + 1) }
    );
    conversation.lastActiveAt = now;
    await conversation.save();

    recordUserUsage(req.user._id);
    const usageAfter = computeUserUsageStatus(req.user._id);
    const profile = getAiAssistantRoleProfile(role);

    const savedUserMsg = conversation.messages[conversation.messages.length - 2];
    const savedAssistantMsg = conversation.messages[conversation.messages.length - 1];

    return res.json({
      success: true,
      role: profile.role,
      assistantLabel: profile.assistantLabel,
      provider,
      conversationId: String(conversation._id),
      userMessage: {
        id: String(savedUserMsg._id),
        sender: "user",
        text: savedUserMsg.text,
        createdAt: savedUserMsg.createdAt,
      },
      assistantMessage: {
        id: String(savedAssistantMsg._id),
        sender: "assistant",
        text: savedAssistantMsg.text,
        createdAt: savedAssistantMsg.createdAt,
      },
      usage: {
        remaining: usageAfter.remaining,
        limit: usageAfter.limit,
        resetAt: usageAfter.resetAt,
      },
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      return res.status(err.statusCode).json({
        success: false,
        code: err.code,
        configured: err.code !== "AI_NOT_CONFIGURED",
        message: err.message,
      });
    }
    console.error("sendChatMessage error:", err?.message || "Unexpected error");
    return res.status(500).json({
      success: false,
      message: "Could not process your AI assistant request right now.",
    });
  }
};

exports.resetAiAssistantUsageTracking = resetAiAssistantUsageTracking;
exports.resolveAuthorizedAssistantRole = resolveAuthorizedAssistantRole;
