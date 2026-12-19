const express = require("express");
const router = express.Router();

const {
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
  logoutUser,
  forgotPassword,
} = require("../controllers/authController");
const {
  getGoogleStatus,
  startGoogleAuth,
  googleCallback,
  getGooglePending,
  linkGoogleAccount,
  completeGoogleSignup,
} = require("../controllers/googleAuthController");
const {
  getGithubStatus,
  startGithubAuth,
  githubCallback,
  getGithubPending,
  completeGithubSignup,
} = require("../controllers/githubAuthController");

const { protect } = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/logout", logoutUser);
router.post("/forgot-password", forgotPassword);
router.get("/profile", protect, getProfile);
router.put("/profile", protect, upload.single("profilePicture"), updateProfile);

// Google OAuth 2.0 routes
router.get("/google/status", getGoogleStatus);
router.get("/google", startGoogleAuth);
router.get("/google/callback", googleCallback);
router.get("/google/pending", getGooglePending);
router.post("/google/link", linkGoogleAccount);
router.post("/google/complete", completeGoogleSignup);

// GitHub OAuth 2.0 routes
router.get("/github/status", getGithubStatus);
router.get("/github", startGithubAuth);
router.get("/github/callback", githubCallback);
router.get("/github/pending", getGithubPending);
router.post("/github/complete", completeGithubSignup);

module.exports = router;
