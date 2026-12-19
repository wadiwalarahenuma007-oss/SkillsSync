const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/user");
const MentorApplication = require("../models/MentorApplication");
const generateToken = require("../utils/generateToken");
const { buildSafeUser } = require("./authController");

const OAUTH_STATE_COOKIE = "ss_oauth_state";
const OAUTH_PENDING_COOKIE = "ss_oauth_pending";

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

function resolveFrontendOrigin(candidate) {
  const allowed = getAllowedFrontendOrigins();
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
  if (process.env.GOOGLE_CALLBACK_URL) {
    return String(process.env.GOOGLE_CALLBACK_URL).trim();
  }
  if (process.env.BACKEND_URL) {
    return `${String(process.env.BACKEND_URL).trim().replace(/\/+$/, "")}/api/auth/google/callback`;
  }
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.get("host") || "localhost:3000";
  return `${proto}://${host}/api/auth/google/callback`;
}

function getGoogleCredentials() {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || "").trim();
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

async function defaultExchangeGoogleCode({ code, callbackUrl, clientId, clientSecret }) {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: callbackUrl,
      grant_type: "authorization_code",
    }).toString(),
  });

  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || "Google token exchange failed");
  }

  const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  const profile = await profileRes.json().catch(() => ({}));
  if (!profileRes.ok || !profile.sub || !profile.email) {
    throw new Error("Could not verify Google account profile");
  }
  return profile;
}

let customGoogleExchanger = null;
function setGoogleCodeExchanger(fn) {
  customGoogleExchanger = typeof fn === "function" ? fn : null;
}

const getGoogleStatus = (req, res) => {
  const { configured } = getGoogleCredentials();
  res.json({ success: true, configured });
};

const startGoogleAuth = (req, res) => {
  const mode = req.query.mode === "register" ? "register" : "login";
  const role = sanitizeRequestedRole(req.query.role);
  const frontendOrigin = resolveFrontendOrigin(req.query.origin || req.get("origin"));
  const { clientId, configured } = getGoogleCredentials();

  if (!configured) {
    const targetPath = mode === "register" ? "/register" : "/login";
    return res.redirect(`${frontendOrigin}${targetPath}?oauth_error=not_configured`);
  }

  const nonce = crypto.randomBytes(24).toString("hex");
  const callbackUrl = resolveCallbackUrl(req);

  const stateToken = jwt.sign(
    { nonce, mode, role, frontendOrigin, callbackUrl },
    process.env.JWT_SECRET,
    { expiresIn: "10m" }
  );

  setEphemeralCookie(res, OAUTH_STATE_COOKIE, nonce, 10 * 60 * 1000);

  const authParams = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
    state: stateToken,
  });

  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${authParams.toString()}`);
};

const googleCallback = async (req, res) => {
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

  const frontendOrigin = resolveFrontendOrigin(statePayload?.frontendOrigin);
  const targetAuthPath = statePayload?.mode === "register" ? "/register" : "/login";
  const cookieNonce = req.cookies?.[OAUTH_STATE_COOKIE];
  clearEphemeralCookie(res, OAUTH_STATE_COOKIE);

  if (req.query.error) {
    const code = req.query.error === "access_denied" ? "cancelled" : "oauth_failed";
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=${code}`);
  }

  if (!statePayload || !cookieNonce || cookieNonce !== statePayload.nonce) {
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=invalid_state`);
  }

  const code = String(req.query.code || "").trim();
  if (!code) {
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=oauth_failed`);
  }

  const { clientId, clientSecret, configured } = getGoogleCredentials();
  if (!configured && !customGoogleExchanger) {
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=not_configured`);
  }

  let profile;
  try {
    const exchanger = customGoogleExchanger || defaultExchangeGoogleCode;
    profile = await exchanger({
      code,
      callbackUrl: statePayload.callbackUrl || resolveCallbackUrl(req),
      clientId,
      clientSecret,
    });
  } catch {
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=oauth_failed`);
  }

  if (!profile?.email || profile.email_verified !== true || !profile.sub) {
    return res.redirect(`${frontendOrigin}${targetAuthPath}?oauth_error=unverified_email`);
  }

  const normalizedEmail = String(profile.email).toLowerCase().trim();
  const googleSub = String(profile.sub).trim();
  const displayName = String(profile.name || normalizedEmail.split("@")[0]).trim();
  const picture = String(profile.picture || "").trim();

  try {
    const existing = await User.findOne({
      $or: [{ googleId: googleSub }, { email: normalizedEmail }],
    });

    if (existing) {
      // Rule 5: Never allow Google OAuth to sign into or grant admin accounts
      if (existing.role === "admin") {
        return res.redirect(`${frontendOrigin}/login?oauth_error=admin_blocked`);
      }

      if (existing.isActive === false) {
        return res.redirect(`${frontendOrigin}/login?oauth_error=account_disabled`);
      }

      // If existing user has a different Google account linked, reject safely
      if (existing.googleId && existing.googleId !== googleSub) {
        return res.redirect(`${frontendOrigin}/login?oauth_error=google_mismatch`);
      }

      // Rule 6: Matching email without prior Google link — require password identity proof
      if (!existing.googleId) {
        const pendingToken = jwt.sign(
          {
            action: "link",
            sub: googleSub,
            email: normalizedEmail,
            name: displayName,
            picture,
          },
          process.env.JWT_SECRET,
          { expiresIn: "10m" }
        );
        setEphemeralCookie(res, OAUTH_PENDING_COOKIE, pendingToken, 10 * 60 * 1000);
        return res.redirect(
          `${frontendOrigin}/login?google_action=link_required&email=${encodeURIComponent(normalizedEmail)}`
        );
      }

      // Existing verified Google user — enforce mentor approval status before issuing token
      if (existing.role === "mentor" && existing.mentorApplicationStatus === "pending") {
        return res.redirect(`${frontendOrigin}/login?oauth_error=mentor_pending`);
      }
      if (existing.role === "mentor" && existing.mentorApplicationStatus === "rejected") {
        return res.redirect(`${frontendOrigin}/login?oauth_error=mentor_rejected`);
      }

      generateToken(res, existing._id);
      return res.redirect(`${frontendOrigin}/login?google_auth=success`);
    }

    // New user registration via Google
    const requestedRole = sanitizeRequestedRole(statePayload.role);

    // Mentor and Company require role-specific details before creating account
    if (requestedRole === "company" || requestedRole === "mentor") {
      const pendingToken = jwt.sign(
        {
          action: "complete_signup",
          role: requestedRole,
          sub: googleSub,
          email: normalizedEmail,
          name: displayName,
          picture,
        },
        process.env.JWT_SECRET,
        { expiresIn: "15m" }
      );
      setEphemeralCookie(res, OAUTH_PENDING_COOKIE, pendingToken, 15 * 60 * 1000);
      return res.redirect(
        `${frontendOrigin}/register?google_action=complete_signup&role=${requestedRole}`
      );
    }

    // Standard student onboarding completes directly
    const newUser = await User.create({
      name: displayName,
      email: normalizedEmail,
      googleId: googleSub,
      authProvider: "google",
      emailVerified: true,
      role: "student",
      isMentor: false,
      isCompany: false,
      canTeach: false,
      mentorApplicationStatus: "none",
      profilePicture: picture,
    });

    generateToken(res, newUser._id);
    return res.redirect(`${frontendOrigin}/login?google_auth=success`);
  } catch (err) {
    console.error("Google OAuth callback error:", err.message);
    return res.redirect(`${fallbackOrigin}${targetAuthPath}?oauth_error=oauth_failed`);
  }
};

const getGooglePending = (req, res) => {
  const token = req.cookies?.[OAUTH_PENDING_COOKIE];
  if (!token) {
    return res.status(404).json({ success: false, message: "No pending Google sign-in session." });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return res.json({
      success: true,
      pending: {
        action: decoded.action,
        role: decoded.role || "student",
        email: decoded.email,
        name: decoded.name || "",
      },
    });
  } catch {
    clearEphemeralCookie(res, OAUTH_PENDING_COOKIE);
    return res.status(401).json({ success: false, message: "Google confirmation session expired." });
  }
};

const linkGoogleAccount = async (req, res) => {
  try {
    const pendingToken = req.cookies?.[OAUTH_PENDING_COOKIE];
    if (!pendingToken) {
      return res.status(401).json({
        success: false,
        message: "Google linking session expired. Please try Continue with Google again.",
      });
    }

    let pending;
    try {
      pending = jwt.verify(pendingToken, process.env.JWT_SECRET);
    } catch {
      clearEphemeralCookie(res, OAUTH_PENDING_COOKIE);
      return res.status(401).json({
        success: false,
        message: "Google linking session expired. Please try Continue with Google again.",
      });
    }

    if (pending.action !== "link" || !pending.email || !pending.sub) {
      return res.status(400).json({ success: false, message: "Invalid Google linking request." });
    }

    const { password } = req.body || {};
    if (!password) {
      return res.status(400).json({ success: false, message: "Please enter your existing password to verify ownership." });
    }

    const user = await User.findOne({ email: String(pending.email).toLowerCase().trim() }).select("+password");
    if (!user) {
      clearEphemeralCookie(res, OAUTH_PENDING_COOKIE);
      return res.status(404).json({ success: false, message: "Account not found." });
    }

    if (user.role === "admin") {
      clearEphemeralCookie(res, OAUTH_PENDING_COOKIE);
      return res.status(403).json({ success: false, message: "Admin accounts cannot use Google Sign-In." });
    }

    if (user.isActive === false) {
      clearEphemeralCookie(res, OAUTH_PENDING_COOKIE);
      return res.status(403).json({ success: false, message: "Your account has been deactivated." });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Incorrect password. Google account was not linked." });
    }

    user.googleId = pending.sub;
    user.emailVerified = true;
    user.authProvider = user.password ? "hybrid" : "google";
    if (!user.profilePicture && pending.picture) {
      user.profilePicture = pending.picture;
    }
    await user.save();

    clearEphemeralCookie(res, OAUTH_PENDING_COOKIE);

    if (user.role === "mentor" && user.mentorApplicationStatus === "pending") {
      return res.status(403).json({
        success: false,
        pending: true,
        message: "Google account linked, and your mentor application is still pending admin review.",
      });
    }
    if (user.role === "mentor" && user.mentorApplicationStatus === "rejected") {
      return res.status(403).json({
        success: false,
        rejected: true,
        message: "Your mentor application was rejected by admin.",
      });
    }

    generateToken(res, user._id);
    return res.json({
      success: true,
      message: "Google account verified and linked successfully.",
      user: buildSafeUser(user),
    });
  } catch (err) {
    console.error("linkGoogleAccount error:", err.message);
    return res.status(500).json({ success: false, message: "Could not link Google account." });
  }
};

const completeGoogleSignup = async (req, res) => {
  try {
    const pendingToken = req.cookies?.[OAUTH_PENDING_COOKIE];
    if (!pendingToken) {
      return res.status(401).json({
        success: false,
        message: "Google registration session expired. Please try Continue with Google again.",
      });
    }

    let pending;
    try {
      pending = jwt.verify(pendingToken, process.env.JWT_SECRET);
    } catch {
      clearEphemeralCookie(res, OAUTH_PENDING_COOKIE);
      return res.status(401).json({
        success: false,
        message: "Google registration session expired. Please try Continue with Google again.",
      });
    }

    if (pending.action !== "complete_signup" || !pending.email || !pending.sub) {
      return res.status(400).json({ success: false, message: "Invalid Google signup session." });
    }

    const existing = await User.findOne({
      $or: [{ googleId: pending.sub }, { email: String(pending.email).toLowerCase().trim() }],
    });
    if (existing) {
      clearEphemeralCookie(res, OAUTH_PENDING_COOKIE);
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

    // Never permit admin creation via OAuth
    if (role === "admin") {
      return res.status(403).json({ success: false, message: "Admin registration is not allowed via Google." });
    }

    const resolvedRole = sanitizeRequestedRole(role || pending.role);
    if (resolvedRole === "company" && !String(companyName || "").trim()) {
      return res.status(400).json({ success: false, message: "Please enter your company name." });
    }

    const user = await User.create({
      name: String(name || pending.name || pending.email.split("@")[0]).trim(),
      email: String(pending.email).toLowerCase().trim(),
      googleId: pending.sub,
      authProvider: "google",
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

    clearEphemeralCookie(res, OAUTH_PENDING_COOKIE);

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
        message: "Mentor application submitted successfully via Google. Waiting for admin approval.",
      });
    }

    generateToken(res, user._id);
    return res.status(201).json({
      success: true,
      message:
        resolvedRole === "company"
          ? "Company account created successfully via Google."
          : "Student account created successfully via Google.",
      user: buildSafeUser(user),
    });
  } catch (err) {
    console.error("completeGoogleSignup error:", err.message);
    return res.status(500).json({ success: false, message: "Could not complete Google sign-up." });
  }
};

module.exports = {
  getGoogleStatus,
  startGoogleAuth,
  googleCallback,
  getGooglePending,
  linkGoogleAccount,
  completeGoogleSignup,
  setGoogleCodeExchanger,
};
