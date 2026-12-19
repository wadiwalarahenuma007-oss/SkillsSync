const mongoose = require("mongoose");
const User = require("../models/user");
const CompanyProfile = require("../models/CompanyProfile");
const Job = require("../models/Job");
const JobInvite = require("../models/JobInvite");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const Resume = require("../models/Resume");
const StudentEducation = require("../models/StudentEducation");
const StudentExperience = require("../models/StudentExperience");
const StudentProject = require("../models/StudentProject");
const ExternalCertificate = require("../models/ExternalCertificate");
const { createNotification } = require("./notificationController");
const {
  escapeRegex,
  parseSkillsList,
  formatSkillsCsv,
  resolveResumeFilePath,
  serializeJob,
  timeAgo,
} = require("../utils/placementHelpers");
const { generateAtsPdfBuffer } = require("../utils/atsPdfGenerator");

const ALLOWED_APPLICATION_STATUSES = [
  "review",
  "shortlisted",
  "interview",
  "selected",
  "offered",
  "rejected",
];

function buildApplicationNotification(status, jobTitle) {
  switch (status) {
    case "shortlisted":
      return {
        type: "Applications",
        title: "Application Shortlisted",
        message: `Congratulations! You've been shortlisted for ${jobTitle}.`,
        link: "/shortlisted",
        button: "View Shortlisted",
      };
    case "rejected":
      return {
        type: "Applications",
        title: "Application Update",
        message: `Your application for ${jobTitle} was not selected.`,
        link: "/applications",
        button: "View Applications",
      };
    case "interview":
      return {
        type: "Interviews",
        title: "Interview Stage Reached",
        message: `Your application for ${jobTitle} moved to the interview stage.`,
        link: "/interviews",
        button: "View Interviews",
      };
    case "selected":
    case "offered":
      return {
        type: "Applications",
        title: "Offer Received",
        message: `Congratulations! You have received an offer for ${jobTitle}.`,
        link: "/applications",
        button: "View Offer",
      };
    default:
      return {
        type: "Applications",
        title: "Application Status Updated",
        message: `Your application status for ${jobTitle} changed to ${status}.`,
        link: "/applications",
        button: "View Status",
      };
  }
}

/* ── GET /api/company/dashboard ─────────────────────────────── */
exports.getCompanyDashboard = async (req, res) => {
  try {
    const companyId = req.user._id;
    const [profile, jobs, interviews] = await Promise.all([
      CompanyProfile.findOne({ user: companyId }).lean(),
      Job.find({ company: companyId }).sort({ createdAt: -1 }).lean(),
      Interview.find({ company: companyId }).sort({ interviewDate: 1 }).lean(),
    ]);

    const jobIds = jobs.map((j) => j._id);
    const applications = jobIds.length
      ? await Application.find({ job: { $in: jobIds } })
          .populate("student", "name email profilePicture course careerSkills")
          .populate("job", "title")
          .sort({ appliedAt: -1 })
          .lean()
      : [];

    const activeJobs = jobs.filter((j) => j.status === "active").length;
    const shortlistedCount = applications.filter((a) => a.status === "shortlisted").length;
    const offersCount = applications.filter((a) =>
      ["selected", "offered"].includes(a.status)
    ).length;
    const upcomingInterviewsCount = interviews.filter((iv) => iv.status === "upcoming").length;

    const appByJob = new Map();
    for (const app of applications) {
      const k = String(app.job?._id || app.job);
      const entry = appByJob.get(k) || { total: 0, shortlisted: 0, interviews: 0 };
      entry.total += 1;
      if (app.status === "shortlisted") entry.shortlisted += 1;
      if (app.status === "interview") entry.interviews += 1;
      appByJob.set(k, entry);
    }

    const jobsOverview = jobs.slice(0, 6).map((j) => {
      const counts = appByJob.get(String(j._id)) || { total: 0, shortlisted: 0, interviews: 0 };
      return {
        ...serializeJob(j, profile),
        applicationsCount: counts.total,
        shortlistedCount: counts.shortlisted,
        interviewsCount: counts.interviews,
      };
    });

    res.json({
      success: true,
      company: {
        name: profile?.companyName || req.user.companyName || req.user.name,
        isVerified: Boolean(profile?.isVerified),
        logoUrl: profile?.logoUrl || "",
      },
      stats: {
        totalJobs: jobs.length,
        activeJobs,
        totalApplications: applications.length,
        shortlistedCount,
        upcomingInterviewsCount,
        offersCount,
      },
      jobsOverview,
      recentApplications: applications.slice(0, 6).map((a) => ({
        id: String(a._id),
        status: a.status,
        appliedAt: a.appliedAt,
        appliedAgo: timeAgo(a.appliedAt),
        jobTitle: a.job?.title || "",
        candidate: a.student
          ? {
              id: String(a.student._id),
              name: a.student.name,
              email: a.student.email,
              course: a.student.course || "",
            }
          : null,
      })),
    });
  } catch (err) {
    console.error("getCompanyDashboard error:", err);
    res.status(500).json({ success: false, message: "Could not load company dashboard." });
  }
};

/* ── Jobs CRUD (company owned) ──────────────────────────────── */
exports.getMyJobs = async (req, res) => {
  try {
    const companyId = req.user._id;
    const statusFilter = String(req.query.status || "").trim();
    const search = String(req.query.search || "").trim().toLowerCase();

    const query = { company: companyId };
    if (statusFilter) query.status = statusFilter;

    const [profile, jobsRaw] = await Promise.all([
      CompanyProfile.findOne({ user: companyId }).lean(),
      Job.find(query).sort({ createdAt: -1 }).lean(),
    ]);

    const jobIds = jobsRaw.map((j) => j._id);
    const appCounts = jobIds.length
      ? await Application.aggregate([
          { $match: { job: { $in: jobIds } } },
          { $group: { _id: "$job", count: { $sum: 1 } } },
        ])
      : [];
    const countMap = new Map(appCounts.map((c) => [String(c._id), c.count]));

    let jobs = jobsRaw.map((j) => ({
      ...serializeJob(j, profile),
      applicationsCount: countMap.get(String(j._id)) || 0,
    }));

    if (search) {
      jobs = jobs.filter(
        (j) =>
          j.title.toLowerCase().includes(search) ||
          j.department.toLowerCase().includes(search) ||
          j.location.toLowerCase().includes(search)
      );
    }

    res.json({ success: true, count: jobs.length, jobs });
  } catch (err) {
    console.error("getMyJobs error:", err);
    res.status(500).json({ success: false, message: "Could not load jobs." });
  }
};

exports.createJob = async (req, res) => {
  try {
    const body = req.body || {};
    const title = String(body.title || "").trim();
    if (!title) {
      return res.status(400).json({ success: false, message: "Job title is required." });
    }

    const profile = await CompanyProfile.findOne({ user: req.user._id }).lean();
    const companyName =
      String(body.companyName || "").trim() ||
      profile?.companyName ||
      req.user.companyName ||
      req.user.name;

    let deadline = null;
    if (body.deadline) {
      const parsed = new Date(body.deadline);
      if (!Number.isNaN(parsed.getTime())) deadline = parsed;
    }

    const status = ["active", "draft", "closed"].includes(body.status)
      ? body.status
      : "active";

    const job = await Job.create({
      company: req.user._id,
      companyName,
      title,
      department: String(body.department || "").trim(),
      location: String(body.location || "").trim(),
      employmentType: String(body.employmentType || "Full Time").trim(),
      workMode: String(body.workMode || "On-site").trim(),
      salary: String(body.salary || "").trim(),
      experience: String(body.experience || "").trim(),
      skills: parseSkillsList(body.skills),
      description: String(body.description || "").trim(),
      requirements: String(body.requirements || "").trim(),
      responsibilities: String(body.responsibilities || "").trim(),
      deadline,
      status,
    });

    res.status(201).json({
      success: true,
      message: "Job posted successfully.",
      job: serializeJob(job.toObject(), profile),
    });
  } catch (err) {
    console.error("createJob error:", err);
    res.status(500).json({ success: false, message: "Could not create job." });
  }
};

exports.updateMyJob = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const job = await Job.findById(id);
    if (!job) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }
    if (String(job.company) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify this job posting.",
      });
    }

    const body = req.body || {};
    const fields = [
      "title",
      "department",
      "location",
      "employmentType",
      "workMode",
      "salary",
      "experience",
      "description",
      "requirements",
      "responsibilities",
    ];
    for (const f of fields) {
      if (body[f] !== undefined) job[f] = String(body[f]).trim();
    }
    if (body.skills !== undefined) {
      job.skills = parseSkillsList(body.skills);
    }
    if (body.status && ["active", "draft", "closed"].includes(body.status)) {
      job.status = body.status;
    }
    if (body.deadline !== undefined) {
      if (!body.deadline) {
        job.deadline = null;
      } else {
        const d = new Date(body.deadline);
        if (!Number.isNaN(d.getTime())) job.deadline = d;
      }
    }

    await job.save();
    res.json({ success: true, message: "Job updated successfully.", job: serializeJob(job.toObject()) });
  } catch (err) {
    console.error("updateMyJob error:", err);
    res.status(500).json({ success: false, message: "Could not update job." });
  }
};

exports.closeMyJob = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const job = await Job.findById(id);
    if (!job) return res.status(404).json({ success: false, message: "Job not found." });
    if (String(job.company) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }

    job.status = "closed";
    await job.save();
    res.json({ success: true, message: "Job closed successfully." });
  } catch (err) {
    console.error("closeMyJob error:", err);
    res.status(500).json({ success: false, message: "Could not close job." });
  }
};

exports.deleteMyJob = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Job not found." });
    }

    const job = await Job.findById(id).lean();
    if (!job) return res.status(404).json({ success: false, message: "Job not found." });
    if (String(job.company) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }

    await Promise.all([
      Application.deleteMany({ job: job._id }),
      JobInvite.deleteMany({ job: job._id }),
      Interview.deleteMany({ job: job._id }),
      Job.deleteOne({ _id: job._id }),
    ]);
    res.json({ success: true, message: "Job deleted." });
  } catch (err) {
    console.error("deleteMyJob error:", err);
    res.status(500).json({ success: false, message: "Could not delete job." });
  }
};

/* ── Applications Management ────────────────────────────────── */
exports.getCompanyApplications = async (req, res) => {
  try {
    const companyJobs = await Job.find({ company: req.user._id }).select("_id title").lean();
    const jobIds = companyJobs.map((j) => j._id);
    if (!jobIds.length) {
      return res.json({ success: true, count: 0, applications: [] });
    }

    const filter = { job: { $in: jobIds } };
    if (req.query.jobId && mongoose.Types.ObjectId.isValid(req.query.jobId)) {
      filter.job = req.query.jobId;
    }
    if (req.query.status) {
      filter.status = String(req.query.status).trim();
    }

    const appsRaw = await Application.find(filter)
      .populate("student", "name email phone course location careerSkills profilePicture")
      .populate("job", "title department location employmentType")
      .populate("resume", "title originalName storedName atsScore")
      .sort({ appliedAt: -1 })
      .lean();

    const search = String(req.query.search || "").trim().toLowerCase();
    let applications = appsRaw
      .filter((a) => a.student && a.job)
      .map((a) => ({
        id: String(a._id),
        status: a.status,
        coverLetter: a.coverLetter || "",
        appliedAt: a.appliedAt,
        appliedAgo: timeAgo(a.appliedAt),
        job: {
          id: String(a.job._id),
          title: a.job.title,
          department: a.job.department || "",
          employmentType: a.job.employmentType || "",
        },
        student: {
          id: String(a.student._id),
          name: a.student.name,
          email: a.student.email,
          phone: a.student.phone || "",
          course: a.student.course || "",
          location: a.student.location || "",
          skills: formatSkillsCsv(a.student),
          profilePicture: a.student.profilePicture || "",
        },
        resume: a.resume
          ? {
              id: String(a.resume._id),
              title: a.resume.title,
              originalName: a.resume.originalName,
              downloadUrl: `/api/placement/resumes/${a.resume._id}/download`,
            }
          : null,
      }));

    if (search) {
      applications = applications.filter(
        (a) =>
          a.student.name.toLowerCase().includes(search) ||
          a.student.email.toLowerCase().includes(search) ||
          a.job.title.toLowerCase().includes(search)
      );
    }

    res.json({ success: true, count: applications.length, applications });
  } catch (err) {
    console.error("getCompanyApplications error:", err);
    res.status(500).json({ success: false, message: "Could not load company applications." });
  }
};

exports.updateCompanyApplicationStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const status = String(body.status || "").trim();

    if (!mongoose.Types.ObjectId.isValid(id) || !ALLOWED_APPLICATION_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid application status." });
    }

    const app = await Application.findById(id).populate("job", "title company");
    if (!app || !app.job) {
      return res.status(404).json({ success: false, message: "Application not found." });
    }

    const isOwner = String(app.job.company) === String(req.user._id);
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update this application.",
      });
    }

    const oldStatus = app.status;
    app.status = status;
    await app.save();

    if (status !== oldStatus && app.student) {
      const notif = buildApplicationNotification(status, app.job.title);
      await createNotification({
        userId: app.student,
        ...notif,
        targetRole: "student",
      });
    }

    res.json({
      success: true,
      message: `Application updated to ${status}.`,
      application: { id: String(app._id), status: app.status },
    });
  } catch (err) {
    console.error("updateCompanyApplicationStatus error:", err);
    res.status(500).json({ success: false, message: "Could not update application status." });
  }
};

exports.getShortlistedCandidates = async (req, res) => {
  try {
    const companyJobs = await Job.find({ company: req.user._id }).select("_id").lean();
    const jobIds = companyJobs.map((j) => j._id);
    if (!jobIds.length) {
      return res.json({ success: true, count: 0, candidates: [] });
    }

    const apps = await Application.find({
      job: { $in: jobIds },
      status: { $in: ["shortlisted", "interview", "selected", "offered"] },
    })
      .populate("student", "name email phone course location careerSkills profilePicture")
      .populate("job", "title department")
      .populate("resume", "title originalName atsScore")
      .sort({ updatedAt: -1 })
      .lean();

    const candidates = apps
      .filter((a) => a.student && a.job)
      .map((a) => ({
        applicationId: String(a._id),
        status: a.status,
        appliedAt: a.appliedAt,
        jobTitle: a.job.title,
        student: {
          id: String(a.student._id),
          name: a.student.name,
          email: a.student.email,
          course: a.student.course || "",
          location: a.student.location || "",
          skills: formatSkillsCsv(a.student),
          profilePicture: a.student.profilePicture || "",
        },
        resume: a.resume
          ? {
              id: String(a.resume._id),
              originalName: a.resume.originalName,
              downloadUrl: `/api/placement/resumes/${a.resume._id}/download`,
            }
          : null,
      }));

    res.json({ success: true, count: candidates.length, candidates });
  } catch (err) {
    console.error("getShortlistedCandidates error:", err);
    res.status(500).json({ success: false, message: "Could not load shortlisted candidates." });
  }
};

/* ── Candidate Discovery ────────────────────────────────────── */
exports.findCandidates = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const location = String(req.query.location || "").trim();
    const availability = String(req.query.availability || "").trim();

    const query = { role: "student", isActive: { $ne: false } };
    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      query.$or = [
        { name: rx },
        { course: rx },
        { bio: rx },
        { careerSkills: rx },
        { skills_offered: rx },
      ];
    }
    if (location) query.location = new RegExp(escapeRegex(location), "i");
    if (availability) query.availability = new RegExp(escapeRegex(availability), "i");

    const students = await User.find(query)
      .select("name email phone course university location bio availability careerSkills skills_offered profilePicture resumeFilename")
      .sort({ createdAt: -1 })
      .lean();

    const studentIds = students.map((s) => s._id);
    const [resumes, companyJobs] = await Promise.all([
      studentIds.length
        ? Resume.find({ user: { $in: studentIds } }).sort({ isPrimary: -1, createdAt: -1 }).lean()
        : Promise.resolve([]),
      Job.find({ company: req.user._id }).select("_id title").lean(),
    ]);
    const resumeMap = new Map();
    for (const r of resumes) {
      const k = String(r.user);
      if (!resumeMap.has(k)) resumeMap.set(k, r);
    }

    const companyJobIds = companyJobs.map((j) => j._id);
    const [invites, existingApps] =
      studentIds.length && companyJobIds.length
        ? await Promise.all([
            JobInvite.find({ company: req.user._id, student: { $in: studentIds } })
              .populate("job", "title")
              .sort({ createdAt: -1 })
              .lean(),
            Application.find({ job: { $in: companyJobIds }, student: { $in: studentIds } })
              .select("job student status")
              .lean(),
          ])
        : [[], []];

    const inviteMap = new Map();
    for (const inv of invites) {
      const k = String(inv.student);
      if (!inviteMap.has(k)) inviteMap.set(k, []);
      inviteMap.get(k).push({
        id: String(inv._id),
        jobId: String(inv.job?._id || inv.job),
        jobTitle: inv.job?.title || "",
        status: inv.status,
        createdAt: inv.createdAt,
      });
    }

    const appMap = new Map();
    for (const ap of existingApps) {
      const k = String(ap.student);
      if (!appMap.has(k)) appMap.set(k, []);
      appMap.get(k).push({
        jobId: String(ap.job),
        status: ap.status,
      });
    }

    res.json({
      success: true,
      count: students.length,
      candidates: students.map((s) => {
        const sid = String(s._id);
        const resDoc = resumeMap.get(sid);
        return {
          id: sid,
          name: s.name,
          email: s.email,
          course: s.course || "",
          university: s.university || "",
          location: s.location || "",
          bio: s.bio || "",
          availability: s.availability || "",
          skills: parseSkillsList(s.careerSkills?.length ? s.careerSkills : s.skills_offered),
          profilePicture: s.profilePicture || "",
          hasResume: Boolean(resDoc || s.resumeFilename),
          resumeDownloadUrl: resDoc ? `/api/placement/resumes/${resDoc._id}/download` : null,
          invitations: inviteMap.get(sid) || [],
          appliedJobs: appMap.get(sid) || [],
        };
      }),
    });
  } catch (err) {
    console.error("findCandidates error:", err);
    res.status(500).json({ success: false, message: "Could not search candidates." });
  }
};

exports.getCandidateDetails = async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(404).json({ success: false, message: "Candidate not found." });
    }

    const student = await User.findOne({ _id: studentId, role: "student" })
      .select("-password")
      .lean();
    if (!student) {
      return res.status(404).json({ success: false, message: "Candidate not found." });
    }

    const [education, experience, projects, certificates, resumes, invitations, companyJobs] =
      await Promise.all([
        StudentEducation.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
        StudentExperience.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
        StudentProject.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
        ExternalCertificate.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
        Resume.find({ user: studentId }).sort({ isPrimary: -1, createdAt: -1 }).lean(),
        JobInvite.find({ company: req.user._id, student: studentId })
          .populate("job", "title status")
          .sort({ createdAt: -1 })
          .lean(),
        Job.find({ company: req.user._id }).select("_id").lean(),
      ]);

    const companyJobIds = companyJobs.map((j) => j._id);
    const appliedJobs = companyJobIds.length
      ? await Application.find({ job: { $in: companyJobIds }, student: studentId })
          .populate("job", "title")
          .lean()
      : [];

    res.json({
      success: true,
      candidate: {
        id: String(student._id),
        name: student.name,
        email: student.email,
        phone: student.phone || "",
        course: student.course || "",
        university: student.university || "",
        location: student.location || "",
        bio: student.bio || "",
        availability: student.availability || "",
        skills: parseSkillsList(
          student.careerSkills?.length ? student.careerSkills : student.skills_offered
        ),
        socialLinks: student.socialLinks || {},
        profilePicture: student.profilePicture || "",
      },
      education: education.map((e) => ({ ...e, id: String(e._id) })),
      experience: experience.map((e) => ({ ...e, id: String(e._id) })),
      projects: projects.map((p) => ({ ...p, id: String(p._id) })),
      certificates: certificates.map((c) => ({ ...c, id: String(c._id) })),
      resumes: resumes.map((r) => ({
        ...r,
        id: String(r._id),
        downloadUrl: `/api/placement/resumes/${r._id}/download`,
      })),
      invitations: invitations.map((inv) => ({
        id: String(inv._id),
        jobId: String(inv.job?._id || inv.job),
        jobTitle: inv.job?.title || "",
        status: inv.status,
        message: inv.message || "",
        createdAt: inv.createdAt,
        respondedAt: inv.respondedAt || null,
      })),
      appliedJobs: appliedJobs.map((ap) => ({
        id: String(ap._id),
        jobId: String(ap.job?._id || ap.job),
        jobTitle: ap.job?.title || "",
        status: ap.status,
      })),
    });
  } catch (err) {
    console.error("getCandidateDetails error:", err);
    res.status(500).json({ success: false, message: "Could not load candidate details." });
  }
};

exports.downloadCandidateResume = async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(404).json({ success: false, message: "Candidate resume not found." });
    }

    const doc = await Resume.findOne({ user: studentId })
      .sort({ isPrimary: -1, createdAt: -1 })
      .lean();
    if (!doc) {
      return res.status(404).json({ success: false, message: "Candidate has not uploaded a resume." });
    }

    const fullPath = resolveResumeFilePath(doc);
    if (!fullPath) {
      if (doc.source === "builder" && doc.builderData) {
        const pdfBuf = generateAtsPdfBuffer(doc.builderData);
        const dlName = (doc.originalName || `${doc.title || "Resume"}.pdf`).replace(/"/g, "");
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${dlName}"`);
        return res.send(pdfBuf);
      }
      return res.status(404).json({ success: false, message: "Resume file not found." });
    }

    res.download(fullPath, doc.originalName || doc.storedName);
  } catch (err) {
    console.error("downloadCandidateResume error:", err);
    res.status(500).json({ success: false, message: "Could not download candidate resume." });
  }
};

/* ── Company -> Student Job Invitation ──────────────────────── */
exports.inviteCandidateToJob = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { jobId, message } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(404).json({ success: false, message: "Candidate not found." });
    }
    if (!mongoose.Types.ObjectId.isValid(jobId)) {
      return res.status(400).json({ success: false, message: "Please select an active job posting." });
    }

    const [student, job, profile] = await Promise.all([
      User.findOne({ _id: studentId, role: "student", isActive: { $ne: false } })
        .select("_id name email")
        .lean(),
      Job.findById(jobId).lean(),
      CompanyProfile.findOne({ user: req.user._id }).select("companyName").lean(),
    ]);

    if (!student) {
      return res.status(404).json({ success: false, message: "Candidate not found." });
    }
    if (!job) {
      return res.status(404).json({ success: false, message: "Selected job posting not found." });
    }
    if (String(job.company) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "You can only send invitations for your own company's job postings.",
      });
    }
    if (job.status !== "active") {
      return res.status(400).json({
        success: false,
        message: "You can only invite candidates to active job postings.",
      });
    }

    const existingApp = await Application.findOne({ job: job._id, student: student._id }).lean();
    if (existingApp) {
      return res.status(409).json({
        success: false,
        message: `${student.name} has already applied for ${job.title}.`,
      });
    }

    const existingInvite = await JobInvite.findOne({ job: job._id, student: student._id }).lean();
    if (existingInvite) {
      const msg =
        existingInvite.status === "declined"
          ? `${student.name} previously declined the invitation for ${job.title}.`
          : `You have already invited ${student.name} for ${job.title}.`;
      return res.status(409).json({ success: false, message: msg });
    }

    const cleanNote = String(message || "").trim().slice(0, 2000);
    const invite = await JobInvite.create({
      company: req.user._id,
      student: student._id,
      job: job._id,
      message: cleanNote,
      status: "pending",
    });

    const companyLabel = profile?.companyName || req.user.companyName || req.user.name || "A company";
    await createNotification({
      userId: student._id,
      type: "Applications",
      title: "Job Invitation Received",
      message: `${companyLabel} invited you to apply for ${job.title}.`,
      link: "/applications",
      button: "View Invitation",
      targetRole: "student",
    });

    return res.status(201).json({
      success: true,
      message: `Job invitation sent to ${student.name} for ${job.title}!`,
      invitation: {
        id: String(invite._id),
        studentId: String(student._id),
        jobId: String(job._id),
        jobTitle: job.title,
        status: invite.status,
        message: invite.message,
        createdAt: invite.createdAt,
      },
    });
  } catch (err) {
    console.error("inviteCandidateToJob error:", err);
    res.status(500).json({ success: false, message: "Could not send job invitation." });
  }
};

/* ── Interviews Management ──────────────────────────────────── */
exports.getCompanyInterviews = async (req, res) => {
  try {
    const filter = { company: req.user._id };
    if (req.query.status) filter.status = String(req.query.status).trim();

    const rows = await Interview.find(filter)
      .populate("student", "name email phone course profilePicture")
      .populate("job", "title department")
      .sort({ interviewDate: 1, interviewTime: 1 })
      .lean();

    const interviews = rows
      .filter((iv) => iv.student && iv.job)
      .map((iv) => ({
        id: String(iv._id),
        applicationId: String(iv.application),
        interviewDate: iv.interviewDate,
        interviewTime: iv.interviewTime,
        interviewType: iv.interviewType,
        meetingLink: iv.meetingLink || "",
        interviewerName: iv.interviewerName || "",
        notes: iv.notes || "",
        status: iv.status,
        student: {
          id: String(iv.student._id),
          name: iv.student.name,
          email: iv.student.email,
          course: iv.student.course || "",
        },
        job: {
          id: String(iv.job._id),
          title: iv.job.title,
        },
      }));

    res.json({ success: true, count: interviews.length, interviews });
  } catch (err) {
    console.error("getCompanyInterviews error:", err);
    res.status(500).json({ success: false, message: "Could not load interviews." });
  }
};

exports.scheduleInterview = async (req, res) => {
  try {
    const body = req.body || {};
    const {
      applicationId,
      interviewDate,
      interviewTime,
      interviewType,
      meetingLink,
      interviewerName,
      notes,
    } = body;

    if (!mongoose.Types.ObjectId.isValid(applicationId)) {
      return res.status(400).json({ success: false, message: "Valid applicationId is required." });
    }
    if (!String(interviewDate || "").trim() || !String(interviewTime || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Interview date and time are required.",
      });
    }

    const app = await Application.findById(applicationId).populate("job", "title company");
    if (!app || !app.job) {
      return res.status(404).json({ success: false, message: "Application not found." });
    }
    if (String(app.job.company) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to schedule an interview for this application.",
      });
    }

    const interview = await Interview.findOneAndUpdate(
      { application: app._id },
      {
        $set: {
          job: app.job._id,
          student: app.student,
          company: req.user._id,
          interviewDate: String(interviewDate).trim(),
          interviewTime: String(interviewTime).trim(),
          interviewType: String(interviewType || "Online Video").trim(),
          meetingLink: String(meetingLink || "").trim(),
          interviewerName: String(interviewerName || "").trim(),
          notes: String(notes || "").trim(),
          status: "upcoming",
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true }
    );

    if (app.status !== "interview") {
      app.status = "interview";
      await app.save();
    }

    await createNotification({
      userId: app.student,
      title: "Interview Scheduled",
      message: `Your interview for ${app.job.title} is scheduled on ${interview.interviewDate} at ${interview.interviewTime}.`,
      type: "Interviews",
      link: "/interviews",
      button: "View Interview",
      targetRole: "student",
    });

    res.status(201).json({
      success: true,
      message: "Interview scheduled successfully.",
      interview: { ...interview.toObject(), id: String(interview._id) },
    });
  } catch (err) {
    console.error("scheduleInterview error:", err);
    res.status(500).json({ success: false, message: "Could not schedule interview." });
  }
};

exports.updateInterviewStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const status = String(body.status || "").trim();
    if (
      !mongoose.Types.ObjectId.isValid(id) ||
      !["upcoming", "completed", "cancelled", "rescheduled"].includes(status)
    ) {
      return res.status(400).json({ success: false, message: "Invalid interview update." });
    }

    const interview = await Interview.findOne({ _id: id, company: req.user._id }).populate("job", "title");
    if (!interview) {
      return res.status(404).json({ success: false, message: "Interview not found." });
    }

    const oldStatus = interview.status;
    interview.status = status;
    if (body.interviewDate) interview.interviewDate = String(body.interviewDate).trim();
    if (body.interviewTime) interview.interviewTime = String(body.interviewTime).trim();
    if (body.meetingLink !== undefined) interview.meetingLink = String(body.meetingLink).trim();
    await interview.save();

    if (interview.student) {
      const jobTitle = interview.job?.title || "your application";
      const label = status.charAt(0).toUpperCase() + status.slice(1);
      const message =
        status === "rescheduled" || (oldStatus === status && (body.interviewDate || body.interviewTime))
          ? `Your interview for ${jobTitle} was updated to ${interview.interviewDate} at ${interview.interviewTime}.`
          : `Your interview status for ${jobTitle} changed to ${label}.`;

      await createNotification({
        userId: interview.student,
        title: `Interview ${label}`,
        message,
        type: "Interviews",
        link: "/interviews",
        button: "View Interview",
        targetRole: "student",
      });
    }

    res.json({ success: true, message: "Interview updated.", interview: { ...interview.toObject(), id: String(interview._id) } });
  } catch (err) {
    console.error("updateInterviewStatus error:", err);
    res.status(500).json({ success: false, message: "Could not update interview." });
  }
};

/* ── Company Profile Management ─────────────────────────────── */
exports.getCompanyProfile = async (req, res) => {
  try {
    const profile = await CompanyProfile.findOne({ user: req.user._id }).lean();
    res.json({
      success: true,
      profile: profile
        ? { ...profile, id: String(profile._id) }
        : {
            user: String(req.user._id),
            companyName: req.user.companyName || req.user.name,
            website: req.user.companyWebsite || "",
            phone: req.user.phone || "",
            location: req.user.location || "",
            description: req.user.bio || "",
            isVerified: false,
          },
    });
  } catch (err) {
    console.error("getCompanyProfile error:", err);
    res.status(500).json({ success: false, message: "Could not load company profile." });
  }
};

exports.upsertCompanyProfile = async (req, res) => {
  try {
    const body = req.body || {};
    const companyName = String(
      body.companyName || req.user.companyName || req.user.name || ""
    ).trim();
    if (!companyName) {
      return res.status(400).json({ success: false, message: "Company name is required." });
    }

    const updates = {
      companyName,
      industry: String(body.industry || "").trim(),
      location: String(body.location || "").trim(),
      website: String(body.website || "").trim(),
      description: String(body.description || "").trim(),
      companySize: String(body.companySize || "").trim(),
      foundedYear: String(body.foundedYear || "").trim(),
      phone: String(body.phone || "").trim(),
    };

    const profile = await CompanyProfile.findOneAndUpdate(
      { user: req.user._id },
      { $set: updates, $setOnInsert: { user: req.user._id, isVerified: false } },
      { upsert: true, returnDocument: "after", runValidators: true }
    ).lean();

    await User.updateOne(
      { _id: req.user._id },
      {
        $set: {
          companyName,
          companyWebsite: updates.website,
          location: updates.location,
          phone: updates.phone,
        },
      }
    );

    res.json({
      success: true,
      message: "Company profile saved successfully.",
      profile: { ...profile, id: String(profile._id) },
    });
  } catch (err) {
    console.error("upsertCompanyProfile error:", err);
    res.status(500).json({ success: false, message: "Could not save company profile." });
  }
};

exports.uploadCompanyLogo = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please upload an image file." });
    }

    const logoUrl = `/uploads/company-assets/${req.file.filename}`;
    const companyName = req.user.companyName || req.user.name || "Company";

    const profile = await CompanyProfile.findOneAndUpdate(
      { user: req.user._id },
      {
        $set: { logoUrl },
        $setOnInsert: { user: req.user._id, companyName, isVerified: false },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();

    res.json({
      success: true,
      message: "Company logo uploaded.",
      logoUrl,
      profile: { ...profile, id: String(profile._id) },
    });
  } catch (err) {
    console.error("uploadCompanyLogo error:", err);
    res.status(500).json({ success: false, message: "Could not upload company logo." });
  }
};
