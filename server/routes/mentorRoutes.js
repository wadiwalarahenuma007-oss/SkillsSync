const express = require("express");
const router = express.Router();

const { protect, softProtect } = require("../middleware/authMiddleware");
const { requireApprovedMentor } = require("../middleware/roleMiddleware");
const { mentorUpload } = require("../middleware/uploadMiddleware");
const { mentorUpdateStudentProgress } = require("../controllers/certificateController");

const {
  applyMentor,
  getMyMentorApplication,
  getMyApplicationFile,
  getApprovedMentors,
  getMentorProfile,
  getMentorRequests,
  acceptRequest,
  rejectRequest,
  getMyStudents,
} = require("../controllers/mentorController");

// Wrap multer middleware to return clean 400 JSON errors for file validation issues
const handleMentorUpload = (req, res, next) => {
  const uploader = mentorUpload.fields([
    { name: "certificateFile", maxCount: 1 },
    { name: "workSamples", maxCount: 5 },
  ]);
  uploader(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "File upload error",
      });
    }
    next();
  });
};

// ── Authenticated applicant routes (any logged-in user) ──
router.post("/apply", protect, handleMentorUpload, applyMentor);
router.get("/application/me", protect, getMyMentorApplication);
router.get("/application/file/:kind/:filename", protect, getMyApplicationFile);

// ── Authenticated APPROVED mentor routes MUST come before /:id wildcard ──
router.get("/requests/list", protect, requireApprovedMentor, getMentorRequests);
router.get("/students", protect, requireApprovedMentor, getMyStudents);
router.put("/students/:studentId/progress", protect, requireApprovedMentor, mentorUpdateStudentProgress);
router.put("/requests/:id/accept", protect, requireApprovedMentor, acceptRequest);
router.put("/requests/:id/reject", protect, requireApprovedMentor, rejectRequest);

// ── Public routes — softProtect optionally sets req.user for self-exclusion ──
router.get("/", softProtect, getApprovedMentors);
router.get("/:id", softProtect, getMentorProfile);

module.exports = router;
