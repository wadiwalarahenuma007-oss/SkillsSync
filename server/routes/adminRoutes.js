const express = require("express");
const router = express.Router();

const {
  getDashboardStats,
  getAllUsers,
  deleteUser,
  getMembershipStats,
  getReportsStats,
  approveMentorApplication,
  approveMentor,
  rejectMentor,
  getMentorApplications,
  revokeMentor,
  streamMentorApplicationFile,
  updateMentorApplicationStatus,
  saveMentorQrScan,
  saveMentorAssessment,
  getAllRequests,
  deleteRequest,
} = require("../controllers/adminController");
const { protect } = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const { getAdminReviews, deleteReview } = require("../controllers/reviewController");
const {
  getAdminCertificates,
  adminVerifyCertificateLookup,
  adminMarkCertificateVerified,
  adminRevokeCertificate,
} = require("../controllers/certificateController");

router.get("/dashboard", getDashboardStats);
router.get("/users", getAllUsers);
router.delete("/users/:id", deleteUser);
router.get("/membership", getMembershipStats);
router.get("/reports", getReportsStats);

// Mentor Applications & Verification (admin protected)
router.get("/mentor-applications", protect, authorizeRoles("admin"), getMentorApplications);
router.get("/mentor-applications/:id/file/:kind/:filename", protect, authorizeRoles("admin"), streamMentorApplicationFile);
router.put("/mentor-applications/:id/approve", protect, authorizeRoles("admin"), approveMentorApplication);
router.put("/mentor-applications/:id/status", protect, authorizeRoles("admin"), updateMentorApplicationStatus);
router.put("/mentor-applications/:id/qr-scan", protect, authorizeRoles("admin"), saveMentorQrScan);
router.put("/mentor-applications/:id/assessment", protect, authorizeRoles("admin"), saveMentorAssessment);
router.put("/mentors/:id/approve", protect, authorizeRoles("admin"), approveMentor);
router.put("/mentors/:id/reject", protect, authorizeRoles("admin"), rejectMentor);
router.put("/mentors/:id/revoke", protect, authorizeRoles("admin"), revokeMentor);

// Student Certificate Management (admin protected)
router.get("/certificates", protect, authorizeRoles("admin"), getAdminCertificates);
router.get("/certificates/verify-lookup/:certificateId", protect, authorizeRoles("admin"), adminVerifyCertificateLookup);
router.put("/certificates/:certificateId/verify", protect, authorizeRoles("admin"), adminMarkCertificateVerified);
router.put("/certificates/:certificateId/revoke", protect, authorizeRoles("admin"), adminRevokeCertificate);

// Skill requests monitoring
router.get("/requests", protect, authorizeRoles("admin"), getAllRequests);
router.delete("/requests/:id", protect, authorizeRoles("admin"), deleteRequest);

router.get("/reviews", protect, authorizeRoles("admin"), getAdminReviews);
router.delete("/reviews/:id", protect, authorizeRoles("admin"), deleteReview);

module.exports = router;
