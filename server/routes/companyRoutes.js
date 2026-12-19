const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const { requireCompanyAccess, authorizeRoles } = require("../middleware/roleMiddleware");
const { companyAssetUpload } = require("../middleware/uploadMiddleware");
const {
  getCompanyDashboard,
  getMyJobs,
  createJob,
  updateMyJob,
  closeMyJob,
  deleteMyJob,
  getCompanyApplications,
  updateCompanyApplicationStatus,
  getShortlistedCandidates,
  findCandidates,
  getCandidateDetails,
  downloadCandidateResume,
  inviteCandidateToJob,
  getCompanyInterviews,
  scheduleInterview,
  updateInterviewStatus,
  getCompanyProfile,
  upsertCompanyProfile,
  uploadCompanyLogo,
} = require("../controllers/companyController");

router.get("/dashboard", protect, requireCompanyAccess, getCompanyDashboard);

router.get("/jobs", protect, requireCompanyAccess, getMyJobs);
router.post("/jobs", protect, requireCompanyAccess, createJob);
router.put("/jobs/:id", protect, requireCompanyAccess, updateMyJob);
router.put("/jobs/:id/close", protect, requireCompanyAccess, closeMyJob);
router.delete("/jobs/:id", protect, requireCompanyAccess, deleteMyJob);

router.get("/applications", protect, requireCompanyAccess, getCompanyApplications);
router.put(
  "/applications/:id/status",
  protect,
  authorizeRoles("company", "admin"),
  updateCompanyApplicationStatus
);

router.get("/shortlisted", protect, requireCompanyAccess, getShortlistedCandidates);
router.get("/candidates", protect, requireCompanyAccess, findCandidates);
router.get("/candidates/:studentId", protect, requireCompanyAccess, getCandidateDetails);
router.get("/candidates/:studentId/resume/download", protect, requireCompanyAccess, downloadCandidateResume);
router.post("/candidates/:studentId/invite", protect, requireCompanyAccess, inviteCandidateToJob);

router.get("/interviews", protect, requireCompanyAccess, getCompanyInterviews);
router.post("/interviews", protect, requireCompanyAccess, scheduleInterview);
router.put("/interviews/:id", protect, requireCompanyAccess, updateInterviewStatus);

router.get("/profile", protect, requireCompanyAccess, getCompanyProfile);
router.put("/profile", protect, requireCompanyAccess, upsertCompanyProfile);
router.post(
  "/profile/logo",
  protect,
  requireCompanyAccess,
  companyAssetUpload.single("logo"),
  uploadCompanyLogo
);

module.exports = router;
