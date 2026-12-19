const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const { resumeUpload, resumeAnalyzerUpload } = require("../middleware/uploadMiddleware");
const {
  getStudentCareerDashboard,
  getSavedJobs,
  getMyApplications,
  withdrawApplication,
  getMyJobInvitations,
  respondToJobInvitation,
  getShortlistedJobs,
  getMyInterviews,
  getCareerTips,
  getCareerProfile,
  updateCareerProfile,
  addProfileItem,
  updateProfileItem,
  deleteProfileItem,
  listMyResumes,
  uploadResume,
  deleteResume,
  downloadResume,
  getResumeStudio,
  createStudioResume,
  updateStudioResume,
  getResumeAnalyzerStatus,
  analyzeUploadedResume,
} = require("../controllers/placementController");

router.get("/dashboard", protect, authorizeRoles("student"), getStudentCareerDashboard);
router.get("/saved-jobs", protect, authorizeRoles("student"), getSavedJobs);
router.get("/applications", protect, authorizeRoles("student"), getMyApplications);
router.delete("/applications/:id", protect, authorizeRoles("student"), withdrawApplication);
router.get("/invitations", protect, authorizeRoles("student"), getMyJobInvitations);
router.post("/invitations/:id/respond", protect, authorizeRoles("student"), respondToJobInvitation);
router.get("/shortlisted", protect, authorizeRoles("student"), getShortlistedJobs);
router.get("/interviews", protect, authorizeRoles("student"), getMyInterviews);
router.get("/career-tips", protect, authorizeRoles("student", "mentor", "company", "admin"), getCareerTips);

router.get("/profile", protect, authorizeRoles("student"), getCareerProfile);
router.put("/profile", protect, authorizeRoles("student"), updateCareerProfile);

router.post("/profile-items/:section", protect, authorizeRoles("student"), addProfileItem);
router.put("/profile-items/:section/:itemId", protect, authorizeRoles("student"), updateProfileItem);
router.delete("/profile-items/:section/:itemId", protect, authorizeRoles("student"), deleteProfileItem);

router.get("/resume-studio", protect, authorizeRoles("student"), getResumeStudio);
router.post("/resume-studio", protect, authorizeRoles("student"), createStudioResume);
router.put("/resume-studio/:id", protect, authorizeRoles("student"), updateStudioResume);

router.get("/resume-analyzer/status", protect, authorizeRoles("student"), getResumeAnalyzerStatus);
router.post(
  "/resume-analyzer/analyze",
  protect,
  authorizeRoles("student"),
  resumeAnalyzerUpload.single("resume"),
  analyzeUploadedResume
);

router.get("/resumes", protect, authorizeRoles("student"), listMyResumes);
router.post(
  "/resumes",
  protect,
  authorizeRoles("student"),
  resumeUpload.single("resume"),
  uploadResume
);
router.delete("/resumes/:id", protect, authorizeRoles("student"), deleteResume);
router.get("/resumes/:id/download", protect, downloadResume);

module.exports = router;
