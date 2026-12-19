const User = require("../models/user");
const Skill = require("../models/skill");
const Session = require("../models/Session");
const Review = require("../models/Review");
const Job = require("../models/Job");
const CompanyProfile = require("../models/CompanyProfile");
const Testimonial = require("../models/Testimonial");
const { serializeJob } = require("../utils/placementHelpers");

const getPublicStats = async (req, res) => {
  try {
    const [
      verifiedStudents,
      skillsAvailable,
      successfulExchanges,
      activeJobs,
      verifiedCompanies,
    ] = await Promise.all([
      User.countDocuments({ role: { $ne: "admin" } }),
      Skill.countDocuments(),
      Session.countDocuments({ status: "completed" }),
      Job.countDocuments({ status: "active" }),
      CompanyProfile.countDocuments({ isVerified: true }),
    ]);

    let averageRating = null;
    const reviewCount = await Review.countDocuments();
    if (reviewCount > 0) {
      const agg = await Review.aggregate([{ $group: { _id: null, avg: { $avg: "$rating" } } }]);
      averageRating = agg[0] ? agg[0].avg : null;
    }

    res.json({
      success: true,
      verifiedStudents,
      skillsAvailable,
      successfulExchanges,
      activeJobs,
      verifiedCompanies,
      averageRating: averageRating !== null ? Math.round(averageRating * 10) / 10 : null,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getPublicTestimonials = async (req, res) => {
  try {
    const testimonials = await Testimonial.find({ isActive: true })
      .select("name role quote rating sortOrder")
      .sort({ sortOrder: 1, _id: 1 })
      .lean();

    res.json({
      success: true,
      testimonials: testimonials.map((t) => ({ ...t, id: String(t._id) })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getCareerHighlights = async (req, res) => {
  try {
    const featuredJobs = await Job.find({ status: "active" })
      .sort({ createdAt: -1 })
      .limit(8)
      .lean();

    res.json({
      success: true,
      jobs: featuredJobs.map((j) => serializeJob(j)),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getPublicStats, getPublicTestimonials, getCareerHighlights };
