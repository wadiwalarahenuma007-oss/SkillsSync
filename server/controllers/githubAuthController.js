const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/user");
const MentorApplication = require("../models/MentorApplication");
const generateToken = require("../utils/generateToken");
const { buildSafeUser } = require("./authController");

const GITHUB_STATE_COOKIE = "ss_github_oauth_state";
const GITHUB_PENDING_COOKIE = "ss_github_oauth_pending";

function getAllowedFrontendOrigins() {
  const extra = String(process.env.FRONTEND_URL || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return Array.from(
    new Set([
      "https://skills-sync-psi.vercel.app",
      "http://localhost:5173",
      "http://localhost:5174",
      "http://127.0.0.1:5173",
      "http://127.0.0.1:5174",
      ...extra,
    ])
  );
}

function resolveFrontendOrigin(candidate, req = null) {
  const allowed = getAllowedFrontendOrigins();
  if (req) {
    const reqHost = req.get?.("host");
    if (reqHost) {
      const proto = req.headers?.["x-forwarded-proto"] || req.protocol || "http";
      allowed.push(`${proto}://${reqHost}`.replace(/\/+$/, ""));
    }
  }
  if (candidate) {
    const clean = String(candidate).trim().replace(/\/+$/, "");
    if (allowed.includes(clean)) return clean;
  }
  const envPrimary = String(process.env.FRONTEND_URL || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean)[0];
  return envPrimary || "http://localhost:5173";
}

function resolveCallbackUrl(req) {
  if (process.env.GITHUB_CALLBACK_URL) {
    return String(process.env.GITHUB_CALLBACK_URL).trim();
  }
  if (process.env.BACKEND_URL) {
    return `${String(process.env.BACKEND_URL).trim().replace(/\/+$/, "")}/api/auth/github/callback`;
  }
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.get("host") || "localhost:3000";
  return `${proto}://${host}/api/auth/github/callback`;
}

function getGithubCredentials() {
  const clientId = String(process.env.GITHUB_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.GITHUB_CLIENT_SECRET || "").trim();
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

function setEphemeralCookie(res, name, value, maxAgeMs) {
  const isProduction = process.env.NODE_ENV === "production";
  res.cookie(name, value, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    maxAge: maxAgeMs,
  });
}

function clearEphemeralCookie(res, name) {
  const isProduction = process.env.NODE_ENV === "production";
  res.cookie(name, "", {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    expires: new Date(0),
  });
}

function sanitizeRequestedRole(rawRole) {
  if (rawRole === "mentor") return "mentor";
  if (rawRole === "company") return "company";
  return "student";
}

async function defaultExchangeGithubCode({ code, callbackUrl, clientId, clientSecret }) {
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: callbackUrl,
    }),
    signal: AbortSignal.timeout(20000),
  });

  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || "GitHub token exchange failed");
  }

  const ghHeaders = {
    Authorization: `Bearer ${tokenData.access_token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "SkillSync-OAuth",
  };

  const [userRes, emailsRes] = await Promise.all([
    fetch("https://api.github.com/user", {
      headers: ghHeaders,
      signal: AbortSignal.timeout(20000),
    }),
    fetch("https://api.github.com/user/emails", {
      headers: ghHeaders,
      signal: AbortSignal.timeout(20000),
    }),
  ]);

  const userProfile = await userRes.json().catch(() => ({}));
  if (!userRes.ok || !userProfile?.id) {
    throw new Error("Could not fetch GitHub profile");
  }

  const emailsData = emailsRes.ok ? await emailsRes.json().catch(() => []) : [];
  const emailList = Array.isArray(emailsData) ? emailsData : [];

  const primaryVerified = emailList.find((e) => e && e.verified === true && e.primary === true && e.email);
  const anyVerified = primaryVerified || emailList.find((e) => e && e.verified === true && e.email);
  const hadUnverifiedEmail =
    !anyVerified &&
    (emailList.some((e) => e && e.email && e.verified !== true) || Boolean(userProfile.email));

  return {
    id: String(userProfile.id),
    login: String(userProfile.login || "").trim(),
    name: String(userProfile.name || userProfile.login || "").trim(),
    avatar_url: String(userProfile.avatar_url || "").trim(),
    email: anyVerified ? String(anyVerified.email).toLowerCase().trim() : null,
    emailVerified: Boolean(anyVerified),
    hadUnverifiedEmail,
  };
}

let customGithubExchanger = null;
function setGithubCodeExchanger(fn) {
  customGithubExchanger = typeof fn === "function" ? fn : null;
}

const getGithubStatus = (req, res) => {
  const { configured } = getGithubCredentials();
  res.json({ success: true, configured });
};

const startGithubAuth = (req, res) => {
  const mode = req.query.mode === "register" ? "register" : "login";
  const role = sanitizeRequestedRole(req.query.role);
  const frontendOrigin = resolveFrontendOrigin(req.query.origin || req.get("origin"), req);
  const { clientId, configured } = getGithubCredentials();

  if (!configured) {
    const targetPath = mode === "register" ? "/register" : "/login";
    return res.redirect(`${frontendOrigin}${targetPath}?oauth_error=github_not_configured`);
  }

  const nonce = crypto.randomBytes(24).toString("hex");
  const callbackUrl = resolveCallbackUrl(req);

  const stateToken = jwt.sign(
    { nonce, mode, role, frontendOrigin, callbackUrl, provider: "github" },
    process.env.JWT_SECRET,
    { expiresIn: "10m" }
  );

  setEphemeralCookie(res, GITHUB_STATE_COOKIE, nonce, 10 * 60 * 1000);

  const authParams = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    scope: "read:user user:email",
    state: stateToken,
    allow_signup: mode === "register" ? "true" : "true",
  });

  return res.redirect(`https://github.com/login/oauth/authorize?${authParams.toString()}`);
};

const githubCallback = async (req, res) => {
  const rawState = req.query.state;
  const fallbackOrigin = resolveFrontendOrigin(null);
  let statePayload = null;

  try {
    if (rawState) {
      statePayload = jwt.verify(String(rawState), process.env.JWT_SECRET);
    }
  } catch {
    statePayload = null;
  }

  const frontendOrigin = resolveFrontendOrigin(statePayload?.frontendOrigin, req);
  const targetAuthPath = statePayload?.mode === "register" ? "/register" : "/login";
  const cookieNonce = req.cookies?.[GITHUB_STATE_COOKIE];
  clearEphemeralCookie(res, GITHUB_STATE_COOKIE);

  if (req.query.error) {
    const code = req.query.error === "access_denied" ? "github_cancelled" : "github_oauth_failed";
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=${code}`);
  }

  if (!statePayload || !cookieNonce || cookieNonce !== statePayload.nonce) {
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=invalid_state`);
  }

  const code = String(req.query.code || "").trim();
  if (!code) {
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=github_oauth_failed`);
  }

  const { clientId, clientSecret, configured } = getGithubCredentials();
  if (!configured && !customGithubExchanger) {
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=github_not_configured`);
  }

  let profile;
  try {
    const exchanger = customGithubExchanger || defaultExchangeGithubCode;
    profile = await exchanger({
      code,
      callbackUrl: statePayload.callbackUrl || resolveCallbackUrl(req),
      clientId,
      clientSecret,
    });
  } catch {
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=github_oauth_failed`);
  }

  if (!profile?.id) {
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=github_oauth_failed`);
  }

  // Strictly enforce verified GitHub email before authentication or linking
  if (profile.emailVerified !== true || !profile.email) {
    const emailErrCode = profile.hadUnverifiedEmail ? "github_unverified_email" : "github_no_email";
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=${emailErrCode}`);
  }

  const githubId = String(profile.id).trim();
  const normalizedEmail = String(profile.email).toLowerCase().trim();
  const displayName = String(profile.name || profile.login || normalizedEmail.split("@")[0]).trim();
  const picture = String(profile.avatar_url || "").trim();

  try {
    const [byGithub, byEmail] = await Promise.all([
      User.findOne({ githubId }).select("+password"),
      User.findOne({ email: normalizedEmail }).select("+password"),
    ]);

    if (byGithub && byEmail && String(byGithub._id) !== String(byEmail._id)) {
      return res.redirect(`${frontendOrigin}/login?oauth_error=github_conflict`);
    }

    const existing = byGithub || byEmail;

    if (existing) {
      if (existing.role === "admin") {
        return res.redirect(`${frontendOrigin}/login?oauth_error=admin_blocked`);
      }

      if (existing.isActive === false) {
        return res.redirect(`${frontendOrigin}/login?oauth_error=account_disabled`);
      }

      if (existing.githubId && existing.githubId !== githubId) {
        return res.redirect(`${frontendOrigin}/login?oauth_error=github_mismatch`);
      }

      // Verified email matches existing non-admin account: link securely without overwriting profile info
      if (!existing.githubId) {
        const hadOtherAuth =
          Boolean(existing.password) ||
          Boolean(existing.googleId) ||
          existing.authProvider === "local" ||
          existing.authProvider === "google" ||
          existing.authProvider === "hybrid";
        existing.githubId = githubId;
        existing.emailVerified = true;
        existing.authProvider = hadOtherAuth ? "hybrid" : "github";
        if (!existing.profilePicture && picture) {
          existing.profilePicture = picture;
        }
        await existing.save();
      }

      if (existing.role === "mentor" && existing.mentorApplicationStatus === "pending") {
        return res.redirect(`${frontendOrigin}/login?oauth_error=mentor_pending`);
      }
      if (existing.role === "mentor" && existing.mentorApplicationStatus === "rejected") {
        return res.redirect(`${frontendOrigin}/login?oauth_error=mentor_rejected`);
      }

      generateToken(res, existing._id);
      return res.redirect(`${frontendOrigin}/login?github_auth=success`);
    }

    // New user registration via GitHub
    const requestedRole = sanitizeRequestedRole(statePayload.role);

    if (requestedRole === "company" || requestedRole === "mentor") {
      const pendingToken = jwt.sign(
        {
          action: "complete_signup",
          provider: "github",
          role: requestedRole,
          githubId,
          email: normalizedEmail,
          name: displayName,
          picture,
        },
        process.env.JWT_SECRET,
        { expiresIn: "15m" }
      );
      setEphemeralCookie(res, GITHUB_PENDING_COOKIE, pendingToken, 15 * 60 * 1000);
      return res.redirect(
        `${frontendOrigin}/register?github_action=complete_signup&role=${requestedRole}`
      );
    }

    const newUser = await User.create({
      name: displayName,
      email: normalizedEmail,
      githubId,
      authProvider: "github",
      emailVerified: true,
      role: "student",
      isMentor: false,
      isCompany: false,
      canTeach: false,
      mentorApplicationStatus: "none",
      profilePicture: picture,
    });

    generateToken(res, newUser._id);
    return res.redirect(`${frontendOrigin}/login?github_auth=success`);
  } catch (err) {
    console.error("GitHub OAuth callback error:", err.message);
    return res.redirect(`${fallbackOrigin}${targetAuthPath}?oauth_error=github_oauth_failed`);
  }
};

const getGithubPending = (req, res) => {
  const token = req.cookies?.[GITHUB_PENDING_COOKIE];
  if (!token) {
    return res.status(404).json({ success: false, message: "No pending GitHub sign-up session." });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return res.json({
      success: true,
      pending: {
        action: decoded.action,
        provider: "github",
        role: decoded.role || "student",
        email: decoded.email,
        name: decoded.name || "",
      },
    });
  } catch {
    clearEphemeralCookie(res, GITHUB_PENDING_COOKIE);
    return res.status(401).json({ success: false, message: "GitHub confirmation session expired." });
  }
};

const completeGithubSignup = async (req, res) => {
  try {
    const pendingToken = req.cookies?.[GITHUB_PENDING_COOKIE];
    if (!pendingToken) {
      return res.status(401).json({
        success: false,
        message: "GitHub registration session expired. Please try Continue with GitHub again.",
      });
    }

    let pending;
    try {
      pending = jwt.verify(pendingToken, process.env.JWT_SECRET);
    } catch {
      clearEphemeralCookie(res, GITHUB_PENDING_COOKIE);
      return res.status(401).json({
        success: false,
        message: "GitHub registration session expired. Please try Continue with GitHub again.",
      });
    }

    if (pending.action !== "complete_signup" || !pending.email || !pending.githubId) {
      return res.status(400).json({ success: false, message: "Invalid GitHub signup session." });
    }

    const existing = await User.findOne({
      $or: [{ githubId: pending.githubId }, { email: String(pending.email).toLowerCase().trim() }],
    });
    if (existing) {
      clearEphemeralCookie(res, GITHUB_PENDING_COOKIE);
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists. Please sign in on the Login page.",
      });
    }

    const {
      role,
      name,
      phone,
      companyName,
      companyWebsite,
      qualification,
      experience,
      skills,
      bio,
    } = req.body || {};

    if (role === "admin") {
      return res.status(403).json({ success: false, message: "Admin registration is not allowed via GitHub." });
    }

    const resolvedRole = sanitizeRequestedRole(role || pending.role);
    if (resolvedRole === "company" && !String(companyName || "").trim()) {
      return res.status(400).json({ success: false, message: "Please enter your company name." });
    }

    const user = await User.create({
      name: String(name || pending.name || pending.email.split("@")[0]).trim(),
      email: String(pending.email).toLowerCase().trim(),
      githubId: pending.githubId,
      authProvider: "github",
      emailVerified: true,
      role: resolvedRole,
      mentorApplicationStatus: resolvedRole === "mentor" ? "pending" : "none",
      isMentor: false,
      isCompany: resolvedRole === "company",
      canTeach: false,
      phone: phone ? String(phone).trim() : "",
      companyName: resolvedRole === "company" ? String(companyName).trim() : "",
      companyWebsite: resolvedRole === "company" && companyWebsite ? String(companyWebsite).trim() : "",
      profilePicture: pending.picture || "",
    });

    clearEphemeralCookie(res, GITHUB_PENDING_COOKIE);

    if (resolvedRole === "mentor") {
      await MentorApplication.create({
        user: user._id,
        qualification: qualification ? String(qualification).trim() : "",
        experience: experience ? String(experience).trim() : "",
        skills: skills ? String(skills).trim() : "",
        bio: bio ? String(bio).trim() : "",
        status: "pending",
      });
      return res.status(201).json({
        success: true,
        mentorPending: true,
        message: "Mentor application submitted successfully via GitHub. Waiting for admin approval.",
      });
    }

    generateToken(res, user._id);
    return res.status(201).json({
      success: true,
      message:
        resolvedRole === "company"
          ? "Company account created successfully via GitHub."
          : "Student account created successfully via GitHub.",
      user: buildSafeUser(user),
    });
  } catch (err) {
    console.error("completeGithubSignup error:", err.message);
    return res.status(500).json({ success: false, message: "Could not complete GitHub sign-up." });
  }
};

module.exports = {
  getGithubStatus,
  startGithubAuth,
  githubCallback,
  getGithubPending,
  completeGithubSignup,
  setGithubCodeExchanger,
};
