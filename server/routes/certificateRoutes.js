const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const {
  getMyCourseProgress,
  getMyCertificates,
  getMyCertificateById,
  generateCertificate,
  rejectStudentProgressTampering,
  verifyCertificatePublic,
} = require("../controllers/certificateController");

// Public verification endpoint (no auth required, no private student data exposed)
router.get("/verify/:certificateId", verifyCertificatePublic);

// Student authenticated endpoints
router.get("/my-progress", protect, getMyCourseProgress);
router.get("/mine", protect, getMyCertificates);
router.get("/mine/:certificateId", protect, getMyCertificateById);
router.post("/generate", protect, generateCertificate);
router.put("/progress", protect, rejectStudentProgressTampering);

module.exports = router;
