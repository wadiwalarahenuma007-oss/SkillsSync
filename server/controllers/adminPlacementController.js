const mongoose = require("mongoose");
const User = require("../models/user");
const CompanyProfile = require("../models/CompanyProfile");
const Job = require("../models/Job");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const SavedJob = require("../models/SavedJob");
const { createNotification } = require("./notificationController");
const {
  escapeRegex,
  parseSkillsList,
  adminPct,
  adminGrowthPct,
  serializeJob,
} = require("../utils/placementHelpers");

const COMPANY_USER_FILTER = { $or: [{ role: "company" }, { isCompany: true }] };

/* ── Manage Companies ───────────────────────────────────────── */
exports.getCompanies = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim().toLowerCase();
    const filterIndustry = String(req.query.industry || "").trim();
    const filterStatus = String(req.query.status || "").trim();

    const [users, profiles, jobCounts] = await Promise.all([
      User.find(COMPANY_USER_FILTER).select("-password").sort({ createdAt: -1 }).lean(),
      CompanyProfile.find().lean(),
      Job.aggregate([{ $group: { _id: "$company", count: { $sum: 1 } } }]),
    ]);

    const profileMap = new Map(profiles.map((p) => [String(p.user), p]));
    const jobCountMap = new Map(jobCounts.map((c) => [String(c._id), c.count]));
    const industriesSet = new Set();

    let companies = users.map((u) => {
      const p = profileMap.get(String(u._id));
      if (p?.industry) industriesSet.add(p.industry);
      const verified = Boolean(p?.isVerified);
      return {
        id: String(u._id),
        name: u.name,
        email: u.email,
        phone: p?.phone || u.phone || "",
        companyName: p?.companyName || u.companyName || u.name,
        industry: p?.industry || "",
        location: p?.location || u.location || "",
        website: p?.website || u.companyWebsite || "",
        logoUrl: p?.logoUrl || "",
        isVerified: verified,
        hasProfile: Boolean(p),
        jobsCount: jobCountMap.get(String(u._id)) || 0,
        createdAt: u.createdAt,
      };
    });

    const stats = {
      totalCompanies: companies.length,
      verifiedCompanies: companies.filter((c) => c.isVerified).length,
      pendingCompanies: companies.filter((c) => !c.isVerified).length,
      totalJobsPosted: jobCounts.reduce((acc, r) => acc + r.count, 0),
    };

    if (search) {
      companies = companies.filter(
        (c) =>
          c.name.toLowerCase().includes(search) ||
          c.email.toLowerCase().includes(search) ||
          c.companyName.toLowerCase().includes(search)
      );
    }
    if (filterIndustry) companies = companies.filter((c) => c.industry === filterIndustry);
    if (filterStatus === "verified") companies = companies.filter((c) => c.isVerified);
    if (filterStatus === "pending") companies = companies.filter((c) => !c.isVerified);

    res.json({
      success: true,
      stats,
      industries: Array.from(industriesSet).sort(),
      companies,
    });
  } catch (err) {
    console.error("admin getCompanies error:", err);
    res.status(500).json({ success: false, message: "Could not load companies." });
  }
};

exports.verifyCompany = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Company not found." });
    }

    const user = await User.findOne({ _id: id, ...COMPANY_USER_FILTER }).lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "Company not found." });
    }

    const body = req.body || {};
    const companyName = String(
      body.companyName || user.companyName || user.name || "Company"
    ).trim();

    const profile = await CompanyProfile.findOneAndUpdate(
      { user: id },
      {
        $set: { isVerified: true },
        $setOnInsert: { user: id, companyName },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();

    await createNotification({
      userId: user._id,
      title: "Company Account Verified",
      message: `${companyName} has been verified by SkillSync administrators.`,
      type: "System",
      link: "/company/dashboard",
      button: "Open Dashboard",
      targetRole: "company",
    });

    res.json({ success: true, message: "Company verified.", profile: { ...profile, id: String(profile._id) } });
  } catch (err) {
    console.error("admin verifyCompany error:", err);
    res.status(500).json({ success: false, message: "Could not verify company." });
  }
};

exports.getCompanyById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Company not found." });
    }

    const company = await User.findOne({ _id: id, ...COMPANY_USER_FILTER })
      .select("-password")
      .lean();
    if (!company) {
      return res.status(404).json({ success: false, message: "Company not found." });
    }

    const [profile, jobs] = await Promise.all([
      CompanyProfile.findOne({ user: id }).lean(),
      Job.find({ company: id }).sort({ createdAt: -1 }).lean(),
    ]);

    const jobIds = jobs.map((j) => j._id);
    const appCounts = jobIds.length
      ? await Application.aggregate([
          { $match: { job: { $in: jobIds } } },
          { $group: { _id: "$job", count: { $sum: 1 } } },
        ])
      : [];
    const countMap = new Map(appCounts.map((c) => [String(c._id), c.count]));

    res.json({
      success: true,
      company: { ...company, id: String(company._id) },
      profile: profile ? { ...profile, id: String(profile._id) } : null,
      jobs: jobs.map((j) => ({
        ...serializeJob(j, profile),
        applicationsCount: countMap.get(String(j._id)) || 0,
      })),
    });
  } catch (err) {
    console.error("admin getCompanyById error:", err);
    res.status(500).json({ success: false, message: "Could not load company details." });
  }
};

exports.updateCompany = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Company not found." });
    }

    const body = req.body || {};
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const companyName = String(body.companyName || name).trim();

    if (email) {
      const dup = await User.findOne({ email, _id: { $ne: id } }).select("_id").lean();
      if (dup) {
        return res.status(409).json({ success: false, message: "Email is already in use." });
      }
    }

    const userUpdates = { companyName };
    if (name) userUpdates.name = name;
    if (email) userUpdates.email = email;
    if (body.phone !== undefined) userUpdates.phone = String(body.phone).trim();

    await User.updateOne({ _id: id, ...COMPANY_USER_FILTER }, { $set: userUpdates });

    const profileUpdates = { companyName };
    ["industry", "location", "website", "description", "companySize", "foundedYear", "phone"].forEach(
      (k) => {
        if (body[k] !== undefined) profileUpdates[k] = String(body[k]).trim();
      }
    );
    if (body.isVerified !== undefined) {
      profileUpdates.isVerified = Boolean(body.isVerified);
    }

    await CompanyProfile.updateOne(
      { user: id },
      { $set: profileUpdates, $setOnInsert: { user: id } },
      { upsert: true }
    );

    res.json({ success: true, message: "Company updated successfully." });
  } catch (err) {
    console.error("admin updateCompany error:", err);
    res.status(500).json({ success: false, message: "Could not update company." });
  }
};

exports.deleteCompany = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Company not found." });
    }

    const compJobs = await Job.find({ company: id }).select("_id").lean();
    const jobIds = compJobs.map((j) => j._id);

    await Promise.all([
      jobIds.length ? Application.deleteMany({ job: { $in: jobIds } }) : Promise.resolve(),
      jobIds.length ? SavedJob.deleteMany({ job: { $in: jobIds } }) : Promise.resolve(),
      Interview.deleteMany({ company: id }),
      Job.deleteMany({ company: id }),
      CompanyProfile.deleteMany({ user: id }),
      User.deleteOne({ _id: id, role: "company" }),
    ]);

    res.json({ success: true, message: "Company and related postings removed." });
  } catch (err) {
    console.error("admin deleteCompany error:", err);
    res.status(500).json({ success: false, message: "Could not delete company." });
  }
};

/* ── Manage Jobs ────────────────────────────────────────────── */
exports.getJobs = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const filterType = String(req.query.type || "").trim();
    const filterStatus = String(req.query.status || "").trim();

    const [totalJobs, activeJobs, draftJobs, totalApplications, employmentTypes] = await Promise.all([
      Job.countDocuments(),
      Job.countDocuments({ status: "active" }),
      Job.countDocuments({ status: "draft" }),
      Application.countDocuments(),
      Job.distinct("employmentType", { employmentType: { $nin: [null, ""] } }),
    ]);

    const filter = {};
    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ title: rx }, { companyName: rx }];
    }
    if (filterType) filter.employmentType = filterType;
    if (filterStatus) filter.status = filterStatus;

    const [jobsRaw, appCounts] = await Promise.all([
      Job.find(filter).sort({ createdAt: -1 }).lean(),
      Application.aggregate([{ $group: { _id: "$job", count: { $sum: 1 } } }]),
    ]);
    const countMap = new Map(appCounts.map((c) => [String(c._id), c.count]));

    res.json({
      success: true,
      stats: { totalJobs, activeJobs, draftJobs, totalApplications },
      employmentTypes: employmentTypes.sort(),
      jobs: jobsRaw.map((j) => ({
        ...serializeJob(j),
        applicationsCount: countMap.get(String(j._id)) || 0,
      })),
    });
  } catch (err) {
    console.error("admin getJobs error:", err);
    res.status(500).json({ success: false, message: "Could not load jobs." });
  }
};

exports.approveJob = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const job = await Job.findByIdAndUpdate(
      id,
      { $set: { status: "active" } },
      { returnDocument: "after" }
    ).lean();
    if (!job) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    await createNotification({
      userId: job.company,
      title: "Job Approved",
      message: `Your job posting "${job.title}" is now active on SkillSync.`,
      type: "System",
      link: "/company/jobs",
      button: "View Jobs",
      targetRole: "company",
    });

    res.json({ success: true, message: "Job approved and activated." });
  } catch (err) {
    console.error("admin approveJob error:", err);
    res.status(500).json({ success: false, message: "Could not approve job." });
  }
};

exports.updateJob = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const body = req.body || {};
    const updates = {};
    ["title", "department", "location", "employmentType", "workMode", "salary", "experience", "description"].forEach(
      (k) => {
        if (body[k] !== undefined) updates[k] = String(body[k]).trim();
      }
    );
    if (body.skills !== undefined) updates.skills = parseSkillsList(body.skills);
    if (body.status && ["active", "draft", "closed"].includes(body.status)) {
      updates.status = body.status;
    }

    const job = await Job.findByIdAndUpdate(id, { $set: updates }, { returnDocument: "after" }).lean();
    if (!job) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    if (job.company && updates.status) {
      await createNotification({
        userId: job.company,
        title: "Job Status Updated",
        message: `Admin updated "${job.title}" status to ${updates.status}.`,
        type: "System",
        link: "/company/jobs",
        button: "View Jobs",
        targetRole: "company",
      });
    }

    res.json({ success: true, message: "Job updated.", job: serializeJob(job) });
  } catch (err) {
    console.error("admin updateJob error:", err);
    res.status(500).json({ success: false, message: "Could not update job." });
  }
};

exports.deleteJob = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    await Promise.all([
      Application.deleteMany({ job: id }),
      Interview.deleteMany({ job: id }),
      SavedJob.deleteMany({ job: id }),
      Job.deleteOne({ _id: id }),
    ]);

    res.json({ success: true, message: "Job deleted." });
  } catch (err) {
    console.error("admin deleteJob error:", err);
    res.status(500).json({ success: false, message: "Could not delete job." });
  }
};

/* ── Manage Applications & Interviews ───────────────────────── */
exports.getApplications = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim().toLowerCase();
    const filterStatus = String(req.query.status || "").trim();
    const filterCompany = String(req.query.company || "").trim();

    const [appsRaw, companyNames] = await Promise.all([
      Application.find()
        .populate("student", "name email")
        .populate("job", "title companyName")
        .sort({ appliedAt: -1 })
        .lean(),
      Job.distinct("companyName", { companyName: { $nin: [null, ""] } }),
    ]);

    let applications = appsRaw
      .filter((a) => a.student && a.job)
      .map((a) => ({
        id: String(a._id),
        status: a.status,
        appliedAt: a.appliedAt,
        studentName: a.student.name,
        studentEmail: a.student.email,
        jobTitle: a.job.title,
        companyName: a.job.companyName || "",
      }));

    const stats = {
      totalApplications: applications.length,
      pendingApplications: applications.filter((a) => a.status === "review").length,
      interviewApplications: applications.filter((a) => a.status === "interview").length,
      selectedApplications: applications.filter((a) => ["selected", "offered"].includes(a.status)).length,
    };

    if (search) {
      applications = applications.filter(
        (a) =>
          a.studentName.toLowerCase().includes(search) ||
          a.studentEmail.toLowerCase().includes(search) ||
          a.jobTitle.toLowerCase().includes(search)
      );
    }
    if (filterStatus) applications = applications.filter((a) => a.status === filterStatus);
    if (filterCompany) applications = applications.filter((a) => a.companyName === filterCompany);

    res.json({
      success: true,
      stats,
      companies: companyNames.sort(),
      applications,
    });
  } catch (err) {
    console.error("admin getApplications error:", err);
    res.status(500).json({ success: false, message: "Could not load applications." });
  }
};

exports.getInterviews = async (req, res) => {
  try {
    const rows = await Interview.find()
      .populate("student", "name email")
      .populate("job", "title companyName")
      .sort({ interviewDate: -1, interviewTime: -1 })
      .lean();

    const interviews = rows
      .filter((iv) => iv.student && iv.job)
      .map((iv) => ({
        id: String(iv._id),
        interviewDate: iv.interviewDate,
        interviewTime: iv.interviewTime,
        interviewType: iv.interviewType,
        status: iv.status,
        meetingLink: iv.meetingLink || "",
        interviewerName: iv.interviewerName || "",
        studentName: iv.student.name,
        studentEmail: iv.student.email,
        jobTitle: iv.job.title,
        companyName: iv.job.companyName || "",
      }));

    res.json({ success: true, count: interviews.length, interviews });
  } catch (err) {
    console.error("admin getInterviews error:", err);
    res.status(500).json({ success: false, message: "Could not load interviews." });
  }
};

/* ── Placement Reports & Analytics ──────────────────────────── */
exports.getPlacementReports = async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    let selectedYear = parseInt(req.query.year, 10) || currentYear;
    if (selectedYear < 2020 || selectedYear > 2035) selectedYear = currentYear;

    const [
      totalStudents,
      totalCompanies,
      totalJobs,
      activeJobs,
      totalApplications,
      placements,
      totalInterviews,
      growthStudents,
      growthCompanies,
      growthApplications,
      monthAgg,
    ] = await Promise.all([
      User.countDocuments({ role: "student" }),
      User.countDocuments(COMPANY_USER_FILTER),
      Job.countDocuments(),
      Job.countDocuments({ status: "active" }),
      Application.countDocuments(),
      Application.countDocuments({ status: { $in: ["selected", "offered"] } }),
      Interview.countDocuments(),
      adminGrowthPct(User, "createdAt", { role: "student" }),
      adminGrowthPct(User, "createdAt", COMPANY_USER_FILTER),
      adminGrowthPct(Application, "appliedAt", {}),
      Application.aggregate([
        {
          $match: {
            appliedAt: {
              $gte: new Date(selectedYear, 0, 1),
              $lt: new Date(selectedYear + 1, 0, 1),
            },
          },
        },
        { $group: { _id: { $month: "$appliedAt" }, count: { $sum: 1 } } },
      ]),
    ]);

    const monthlyApplications = new Array(12).fill(0);
    for (const m of monthAgg) {
      if (m._id >= 1 && m._id <= 12) monthlyApplications[m._id - 1] = m.count;
    }

    res.json({
      success: true,
      selectedYear,
      stats: {
        totalStudents,
        totalCompanies,
        totalJobs,
        activeJobs,
        totalApplications,
        placements,
        totalInterviews,
        placementRatePct: adminPct(placements, Math.max(1, totalApplications)),
      },
      growth: {
        students: growthStudents,
        companies: growthCompanies,
        applications: growthApplications,
      },
      monthlyApplications,
    });
  } catch (err) {
    console.error("admin getPlacementReports error:", err);
    res.status(500).json({ success: false, message: "Could not load placement reports." });
  }
};
