const express = require("express");
const router = express.Router();

const { protect, softProtect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const {
  listJobs,
  getJobDetails,
  applyToJob,
  toggleSaveJob,
} = require("../controllers/jobController");

router.get("/", softProtect, listJobs);
router.get("/:id", softProtect, getJobDetails);

router.post("/:id/apply", protect, authorizeRoles("student"), applyToJob);
router.post("/:id/save", protect, authorizeRoles("student"), toggleSaveJob);

module.exports = router;
