const express = require("express");
const router  = express.Router();
const {
  getPublicStats,
  getPublicTestimonials,
  getCareerHighlights,
} = require("../controllers/publicController");

router.get("/stats", getPublicStats);
router.get("/testimonials", getPublicTestimonials);
router.get("/career-highlights", getCareerHighlights);

module.exports = router;
