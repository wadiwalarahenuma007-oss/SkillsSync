const mongoose = require("mongoose");
const Job = require("../models/Job");
const Application = require("../models/Application");
const SavedJob = require("../models/SavedJob");
const Resume = require("../models/Resume");
const CompanyProfile = require("../models/CompanyProfile");
const { createNotification } = require("./notificationController");
const {
  jobFiltersFromQuery,
  buildJobMongoFilter,
  applyPostQueryJobFilters,
  getCategoryCounts,
  getPrimaryResumeForStudent,
  serializeJob,
} = require("../utils/placementHelpers");

async function buildCompanyProfileMap(jobs) {
  const companyIds = [
    ...new Set(jobs.map((j) => (j.company ? String(j.company) : "")).filter(Boolean)),
  ];
  if (!companyIds.length) return new Map();
  const profiles = await CompanyProfile.find({ user: { $in: companyIds } }).lean();
  const map = new Map();
  for (const p of profiles) {
    map.set(String(p.user), p);
  }
  return map;
}

/* ── GET /api/jobs ──────────────────────────────────────────── */
exports.listJobs = async (req, res) => {
  try {
    const filters = jobFiltersFromQuery(req.query);
    const mongoFilter = buildJobMongoFilter(filters);

    const [jobsRaw, locations, employmentTypes, departments, categories] = await Promise.all([
      Job.find(mongoFilter).sort({ createdAt: -1 }).lean(),
      Job.distinct("location", { status: "active", location: { $nin: [null, ""] } }),
      Job.distinct("employmentType", { status: "active", employmentType: { $nin: [null, ""] } }),
      Job.distinct("department", { status: "active", department: { $nin: [null, ""] } }),
      getCategoryCounts(),
    ]);

    const sortedJobs = applyPostQueryJobFilters(jobsRaw, filters);
    const profileMap = await buildCompanyProfileMap(sortedJobs);

    let savedSet = new Set();
    const appliedMap = new Map();

    if (req.user && req.user._id) {
      const [savedRows, appRows] = await Promise.all([
        SavedJob.find({ student: req.user._id }).select("job").lean(),
        Application.find({ student: req.user._id }).select("job status").lean(),
      ]);
      savedSet = new Set(savedRows.map((s) => String(s.job)));
      for (const a of appRows) {
        appliedMap.set(String(a.job), a.status);
      }
    }

    const jobs = sortedJobs.map((j) => {
      const dto = serializeJob(j, profileMap.get(String(j.company)));
      dto.isSaved = savedSet.has(dto.id);
      dto.hasApplied = appliedMap.has(dto.id);
      dto.applicationStatus = appliedMap.get(dto.id) || null;
      return dto;
    });

    res.json({
      success: true,
      count: jobs.length,
      jobs,
      filters: {
        locations: locations.sort(),
        employmentTypes: employmentTypes.sort(),
        departments: departments.sort(),
        categories,
      },
    });
  } catch (err) {
    console.error("listJobs error:", err);
    res.status(500).json({ success: false, message: "Could not load job listings." });
  }
};

/* ── GET /api/jobs/:id ──────────────────────────────────────── */
exports.getJobDetails = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const job = await Job.findById(id).lean();
    if (!job) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const isOwner = req.user && String(job.company) === String(req.user._id);
    const isAdmin = req.user && req.user.role === "admin";
    if (job.status !== "active" && !isOwner && !isAdmin) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const [companyProfile, applicantCount, similarRaw] = await Promise.all([
      CompanyProfile.findOne({ user: job.company }).lean(),
      Application.countDocuments({ job: job._id }),
      Job.find({
        _id: { $ne: job._id },
        status: "active",
        ...(job.department ? { department: job.department } : {}),
      })
        .sort({ createdAt: -1 })
        .limit(4)
        .lean(),
    ]);

    let isSaved = false;
    let application = null;

    if (req.user && req.user._id) {
      const [savedDoc, appDoc] = await Promise.all([
        SavedJob.findOne({ student: req.user._id, job: job._id }).select("_id").lean(),
        Application.findOne({ student: req.user._id, job: job._id }).lean(),
      ]);
      isSaved = Boolean(savedDoc);
      application = appDoc;
    }

    const dto = serializeJob(job, companyProfile);
    dto.applicantCount = applicantCount;
    dto.isSaved = isSaved;
    dto.hasApplied = Boolean(application);
    dto.applicationStatus = application ? application.status : null;
    dto.applicationId = application ? String(application._id) : null;

    const similarProfileMap = await buildCompanyProfileMap(similarRaw);
    const similarJobs = similarRaw.map((s) =>
      serializeJob(s, similarProfileMap.get(String(s.company)))
    );

    res.json({
      success: true,
      job: dto,
      companyProfile: companyProfile || null,
      similarJobs,
    });
  } catch (err) {
    console.error("getJobDetails error:", err);
    res.status(500).json({ success: false, message: "Could not load job details." });
  }
};

/* ── POST /api/jobs/:id/apply ───────────────────────────────── */
exports.applyToJob = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const job = await Job.findById(id).lean();
    if (!job || job.status !== "active") {
      return res.status(404).json({
        success: false,
        message: "This job is not open for applications.",
      });
    }

    if (String(job.company) === String(req.user._id)) {
      return res.status(400).json({
        success: false,
        message: "You cannot apply to your own job posting.",
      });
    }

    const existing = await Application.findOne({
      job: job._id,
      student: req.user._id,
    }).lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "You have already applied for this job.",
      });
    }

    const body = req.body || {};
    const coverLetter = String(body.coverLetter || "").trim();
    const resumeIdRaw = body.resumeId;
    let resumeDoc = null;

    if (resumeIdRaw && mongoose.Types.ObjectId.isValid(resumeIdRaw)) {
      resumeDoc = await Resume.findOne({
        _id: resumeIdRaw,
        user: req.user._id,
      }).lean();
    } else {
      resumeDoc = await getPrimaryResumeForStudent(req.user._id);
    }

    const application = await Application.create({
      job: job._id,
      student: req.user._id,
      resume: resumeDoc ? resumeDoc._id : null,
      coverLetter,
      status: "review",
      appliedAt: new Date(),
    });

    await createNotification({
      userId: job.company,
      title: "New Application Received",
      message: `${req.user.name} applied for ${job.title}.`,
      type: "Applications",
      link: "/company/applications",
      button: "Review Candidate",
      targetRole: "company",
    });

    res.status(201).json({
      success: true,
      message: "Application submitted successfully.",
      application: {
        id: String(application._id),
        jobId: String(job._id),
        status: application.status,
        appliedAt: application.appliedAt,
      },
    });
  } catch (err) {
    console.error("applyToJob error:", err);
    res.status(500).json({ success: false, message: "Could not submit application." });
  }
};

/* ── POST /api/jobs/:id/save ────────────────────────────────── */
exports.toggleSaveJob = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const job = await Job.findById(id).select("_id status").lean();
    if (!job || job.status !== "active") {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const existing = await SavedJob.findOne({
      student: req.user._id,
      job: job._id,
    }).lean();

    if (existing) {
      await SavedJob.deleteOne({ _id: existing._id });
      return res.json({ success: true, saved: false, message: "Job removed from saved list." });
    }

    await SavedJob.create({ student: req.user._id, job: job._id, savedAt: new Date() });
    res.json({ success: true, saved: true, message: "Job saved." });
  } catch (err) {
    console.error("toggleSaveJob error:", err);
    res.status(500).json({ success: false, message: "Could not update saved job." });
  }
};
