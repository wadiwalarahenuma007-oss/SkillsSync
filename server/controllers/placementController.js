const fs = require("fs");
const mongoose = require("mongoose");
const User = require("../models/user");
const Job = require("../models/Job");
const JobInvite = require("../models/JobInvite");
const Application = require("../models/Application");
const SavedJob = require("../models/SavedJob");
const Interview = require("../models/Interview");
const Resume = require("../models/Resume");
const CareerTip = require("../models/CareerTip");
const CompanyProfile = require("../models/CompanyProfile");
const StudentEducation = require("../models/StudentEducation");
const StudentExperience = require("../models/StudentExperience");
const StudentProject = require("../models/StudentProject");
const ExternalCertificate = require("../models/ExternalCertificate");
const { createNotification } = require("./notificationController");
const {
  formatSkillsCsv,
  parseSkillsList,
  getProfileCompletion,
  getPrimaryResumeForStudent,
  skillDemandPercent,
  resolveResumeFilePath,
  serializeJob,
  timeAgo,
} = require("../utils/placementHelpers");
const { generateAtsPdfBuffer, normalizeBuilderData } = require("../utils/atsPdfGenerator");
const { extractResumeTextFromFile, ResumeExtractionError } = require("../utils/resumeExtractor");
const { getAiAnalyzerConfigStatus, analyzeResumeWithAi, AiServiceError } = require("../utils/aiResumeAnalyzer");

const PROFILE_ITEM_MODELS = {
  education: StudentEducation,
  experience: StudentExperience,
  projects: StudentProject,
  certificates: ExternalCertificate,
};

function computeAtsScore(user, counts = {}) {
  let score = 45;
  if (user.name && user.email) score += 10;
  if (user.phone && user.location) score += 10;
  if (parseSkillsList(user.careerSkills).length >= 3) score += 15;
  if (counts.education > 0) score += 10;
  if (counts.projects > 0 || counts.experience > 0) score += 10;
  return Math.min(98, score);
}

/* ── GET /api/placement/dashboard ───────────────────────────── */
exports.getStudentCareerDashboard = async (req, res) => {
  try {
    const studentId = req.user._id;
    const [
      applications,
      savedCount,
      interviews,
      resumes,
      eduCount,
      expCount,
      projCount,
      certCount,
      activeJobs,
    ] = await Promise.all([
      Application.find({ student: studentId })
        .populate("job", "title companyName location employmentType workMode salary status")
        .sort({ appliedAt: -1 })
        .lean(),
      SavedJob.countDocuments({ student: studentId }),
      Interview.find({ student: studentId, status: "upcoming" })
        .populate("job", "title companyName")
        .sort({ interviewDate: 1, interviewTime: 1 })
        .limit(5)
        .lean(),
      Resume.find({ user: studentId }).sort({ createdAt: -1 }).lean(),
      StudentEducation.countDocuments({ student: studentId }),
      StudentExperience.countDocuments({ student: studentId }),
      StudentProject.countDocuments({ student: studentId }),
      ExternalCertificate.countDocuments({ student: studentId }),
      Job.find({ status: "active" }).sort({ createdAt: -1 }).limit(12).lean(),
    ]);

    const shortlistedCount = applications.filter((a) =>
      ["shortlisted", "interview", "selected", "offered"].includes(a.status)
    ).length;

    const appliedJobIds = new Set(applications.map((a) => String(a.job?._id || a.job)));
    const studentSkills = parseSkillsList(
      req.user.careerSkills?.length ? req.user.careerSkills : req.user.skills_offered
    );
    const skillLower = studentSkills.map((s) => s.toLowerCase());

    const recommendedJobs = activeJobs
      .filter((j) => !appliedJobIds.has(String(j._id)))
      .sort((a, b) => {
        const aHits = (a.skills || []).filter((s) => skillLower.includes(s.toLowerCase())).length;
        const bHits = (b.skills || []).filter((s) => skillLower.includes(s.toLowerCase())).length;
        return bHits - aHits;
      })
      .slice(0, 6)
      .map((j) => serializeJob(j));

    const profileCompletion = getProfileCompletion(req.user, {
      resumes: resumes.length,
      education: eduCount,
      experience: expCount,
      projects: projCount,
      certificates: certCount,
    });

    res.json({
      success: true,
      stats: {
        totalApplications: applications.length,
        shortlistedCount,
        savedJobsCount: savedCount,
        upcomingInterviewsCount: interviews.length,
        resumesCount: resumes.length,
        profileCompletion,
      },
      recentApplications: applications.slice(0, 5).map((a) => ({
        id: String(a._id),
        status: a.status,
        appliedAt: a.appliedAt,
        appliedAgo: timeAgo(a.appliedAt),
        job: a.job
          ? {
              id: String(a.job._id),
              title: a.job.title,
              companyName: a.job.companyName,
              location: a.job.location,
              employmentType: a.job.employmentType,
            }
          : null,
      })),
      upcomingInterviews: interviews.map((iv) => ({
        id: String(iv._id),
        interviewDate: iv.interviewDate,
        interviewTime: iv.interviewTime,
        interviewType: iv.interviewType,
        meetingLink: iv.meetingLink,
        status: iv.status,
        jobTitle: iv.job?.title || "",
        companyName: iv.job?.companyName || "",
      })),
      recommendedJobs,
      skillDemand: skillDemandPercent(studentSkills, activeJobs),
    });
  } catch (err) {
    console.error("getStudentCareerDashboard error:", err);
    res.status(500).json({ success: false, message: "Could not load career dashboard." });
  }
};

/* ── GET /api/placement/saved-jobs ──────────────────────────── */
exports.getSavedJobs = async (req, res) => {
  try {
    const savedRows = await SavedJob.find({ student: req.user._id })
      .populate("job")
      .sort({ savedAt: -1 })
      .lean();

    const validJobs = savedRows.filter((s) => s.job).map((s) => s.job);
    const companyIds = [...new Set(validJobs.map((j) => String(j.company)).filter(Boolean))];
    const profiles = companyIds.length
      ? await CompanyProfile.find({ user: { $in: companyIds } }).lean()
      : [];
    const profileMap = new Map(profiles.map((p) => [String(p.user), p]));
    const apps = await Application.find({ student: req.user._id }).select("job status").lean();
    const appMap = new Map(apps.map((a) => [String(a.job), a.status]));

    const jobs = savedRows
      .filter((s) => s.job)
      .map((s) => {
        const dto = serializeJob(s.job, profileMap.get(String(s.job.company)));
        dto.savedAt = s.savedAt;
        dto.isSaved = true;
        dto.hasApplied = appMap.has(dto.id);
        dto.applicationStatus = appMap.get(dto.id) || null;
        return dto;
      });

    res.json({ success: true, count: jobs.length, jobs });
  } catch (err) {
    console.error("getSavedJobs error:", err);
    res.status(500).json({ success: false, message: "Could not load saved jobs." });
  }
};

/* ── GET /api/placement/applications ────────────────────────── */
exports.getMyApplications = async (req, res) => {
  try {
    const statusFilter = String(req.query.status || "").trim();
    const query = { student: req.user._id };
    if (statusFilter) query.status = statusFilter;

    const apps = await Application.find(query)
      .populate("job")
      .populate("resume", "title originalName storedName atsScore")
      .sort({ appliedAt: -1 })
      .lean();

    const appIds = apps.map((a) => a._id);
    const interviews = appIds.length
      ? await Interview.find({ application: { $in: appIds } }).lean()
      : [];
    const interviewMap = new Map(interviews.map((iv) => [String(iv.application), iv]));

    const applications = apps
      .filter((a) => a.job)
      .map((a) => {
        const iv = interviewMap.get(String(a._id));
        return {
          id: String(a._id),
          status: a.status,
          coverLetter: a.coverLetter || "",
          appliedAt: a.appliedAt,
          appliedAgo: timeAgo(a.appliedAt),
          job: serializeJob(a.job),
          resume: a.resume
            ? {
                id: String(a.resume._id),
                title: a.resume.title,
                originalName: a.resume.originalName,
              }
            : null,
          interview: iv
            ? {
                id: String(iv._id),
                interviewDate: iv.interviewDate,
                interviewTime: iv.interviewTime,
                interviewType: iv.interviewType,
                meetingLink: iv.meetingLink,
                status: iv.status,
              }
            : null,
        };
      });

    res.json({ success: true, count: applications.length, applications });
  } catch (err) {
    console.error("getMyApplications error:", err);
    res.status(500).json({ success: false, message: "Could not load applications." });
  }
};

/* ── DELETE /api/placement/applications/:id ─────────────────── */
exports.withdrawApplication = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Application not found." });
    }

    const app = await Application.findOne({ _id: id, student: req.user._id })
      .populate("job", "title company")
      .lean();
    if (!app) {
      return res.status(404).json({ success: false, message: "Application not found." });
    }

    if (["selected", "offered"].includes(app.status)) {
      return res.status(400).json({
        success: false,
        message: "Cannot withdraw an application after receiving an offer.",
      });
    }

    await Promise.all([
      Interview.deleteMany({ application: app._id }),
      Application.deleteOne({ _id: app._id }),
    ]);

    if (app.job?.company) {
      await createNotification({
        userId: app.job.company,
        title: "Application Withdrawn",
        message: `${req.user.name} withdrew their application for ${app.job.title}.`,
        type: "Applications",
        link: "/company/applications",
        button: "View Applications",
        targetRole: "company",
      });
    }

    res.json({ success: true, message: "Application withdrawn successfully." });
  } catch (err) {
    console.error("withdrawApplication error:", err);
    res.status(500).json({ success: false, message: "Could not withdraw application." });
  }
};

/* ── GET /api/placement/invitations ─────────────────────────── */
exports.getMyJobInvitations = async (req, res) => {
  try {
    const invites = await JobInvite.find({ student: req.user._id })
      .populate("job")
      .populate("company", "name companyName profilePicture")
      .sort({ createdAt: -1 })
      .lean();

    const companyIds = [...new Set(invites.map((i) => String(i.company?._id || i.company)).filter(Boolean))];
    const profiles = companyIds.length
      ? await CompanyProfile.find({ user: { $in: companyIds } }).lean()
      : [];
    const profileMap = new Map(profiles.map((p) => [String(p.user), p]));

    const formatted = invites
      .filter((i) => i.job)
      .map((i) => {
        const compId = String(i.company?._id || i.company || "");
        const compProfile = profileMap.get(compId);
        return {
          id: String(i._id),
          status: i.status,
          message: i.message || "",
          createdAt: i.createdAt,
          createdAgo: timeAgo(i.createdAt),
          respondedAt: i.respondedAt || null,
          applicationId: i.application ? String(i.application) : null,
          companyName:
            compProfile?.companyName || i.company?.companyName || i.job.companyName || i.company?.name || "Company",
          companyLogo: compProfile?.logoUrl || "",
          job: serializeJob(i.job, compProfile),
        };
      });

    res.json({ success: true, count: formatted.length, invitations: formatted });
  } catch (err) {
    console.error("getMyJobInvitations error:", err);
    res.status(500).json({ success: false, message: "Could not load job invitations." });
  }
};

/* ── POST /api/placement/invitations/:id/respond ────────────── */
exports.respondToJobInvitation = async (req, res) => {
  try {
    const { id } = req.params;
    const action = String(req.body?.action || "").trim().toLowerCase();
    const { resumeId, coverLetter } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Invitation not found." });
    }
    if (!["accept", "decline"].includes(action)) {
      return res.status(400).json({ success: false, message: "Action must be accept or decline." });
    }

    const invite = await JobInvite.findOne({ _id: id, student: req.user._id }).populate("job");
    if (!invite) {
      return res.status(404).json({ success: false, message: "Invitation not found." });
    }
    if (invite.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: `This invitation has already been ${invite.status}.`,
      });
    }

    if (action === "decline") {
      invite.status = "declined";
      invite.respondedAt = new Date();
      await invite.save();

      if (invite.company) {
        await createNotification({
          userId: invite.company,
          type: "Applications",
          title: "Invitation Declined",
          message: `${req.user.name} declined your invitation for ${invite.job?.title || "the role"}.`,
          link: "/company/candidates",
          button: "Find Candidates",
          targetRole: "company",
        });
      }

      return res.json({
        success: true,
        message: "Invitation declined.",
        invitation: { id: String(invite._id), status: invite.status },
      });
    }

    // Accept & submit application
    if (!invite.job || invite.job.status !== "active") {
      return res.status(400).json({
        success: false,
        message: "This job posting is no longer accepting applications.",
      });
    }

    let chosenResumeId = null;
    if (resumeId && mongoose.Types.ObjectId.isValid(resumeId)) {
      const owned = await Resume.findOne({ _id: resumeId, user: req.user._id }).select("_id").lean();
      if (owned) chosenResumeId = owned._id;
    } else {
      const primary = await getPrimaryResumeForStudent(req.user._id);
      if (primary) chosenResumeId = primary._id;
    }

    let appDoc = await Application.findOne({ job: invite.job._id, student: req.user._id });
    if (!appDoc) {
      appDoc = await Application.create({
        job: invite.job._id,
        student: req.user._id,
        resume: chosenResumeId,
        coverLetter: String(coverLetter || "Applied via company recruitment invitation.").trim().slice(0, 5000),
        status: "review",
      });
    }

    invite.status = "accepted";
    invite.respondedAt = new Date();
    invite.application = appDoc._id;
    await invite.save();

    if (invite.company) {
      await createNotification({
        userId: invite.company,
        type: "Applications",
        title: "Candidate Accepted Job Invite",
        message: `${req.user.name} accepted your invitation and applied for ${invite.job.title}.`,
        link: "/company/applications",
        button: "Review Application",
        targetRole: "company",
      });
    }

    return res.json({
      success: true,
      message: `Application submitted for ${invite.job.title}!`,
      invitation: {
        id: String(invite._id),
        status: invite.status,
        applicationId: String(appDoc._id),
      },
    });
  } catch (err) {
    console.error("respondToJobInvitation error:", err);
    res.status(500).json({ success: false, message: "Could not respond to job invitation." });
  }
};

/* ── GET /api/placement/shortlisted ─────────────────────────── */
exports.getShortlistedJobs = async (req, res) => {
  try {
    const apps = await Application.find({
      student: req.user._id,
      status: { $in: ["shortlisted", "interview", "selected", "offered"] },
    })
      .populate("job")
      .sort({ updatedAt: -1 })
      .lean();

    const appIds = apps.map((a) => a._id);
    const interviews = appIds.length
      ? await Interview.find({ application: { $in: appIds } }).lean()
      : [];
    const ivMap = new Map(interviews.map((iv) => [String(iv.application), iv]));

    const shortlisted = apps
      .filter((a) => a.job)
      .map((a) => {
        const iv = ivMap.get(String(a._id));
        return {
          id: String(a._id),
          status: a.status,
          updatedAt: a.updatedAt,
          job: serializeJob(a.job),
          interview: iv
            ? {
                id: String(iv._id),
                interviewDate: iv.interviewDate,
                interviewTime: iv.interviewTime,
                interviewType: iv.interviewType,
                meetingLink: iv.meetingLink,
                status: iv.status,
              }
            : null,
        };
      });

    res.json({ success: true, count: shortlisted.length, shortlisted });
  } catch (err) {
    console.error("getShortlistedJobs error:", err);
    res.status(500).json({ success: false, message: "Could not load shortlisted jobs." });
  }
};

/* ── GET /api/placement/interviews ──────────────────────────── */
exports.getMyInterviews = async (req, res) => {
  try {
    const statusFilter = String(req.query.status || "").trim();
    const query = { student: req.user._id };
    if (statusFilter) query.status = statusFilter;

    const interviewsRaw = await Interview.find(query)
      .populate("job", "title companyName location employmentType workMode")
      .populate("company", "name email companyName")
      .sort({ interviewDate: 1, interviewTime: 1 })
      .lean();

    const interviews = interviewsRaw
      .filter((iv) => iv.job)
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
        job: {
          id: String(iv.job._id),
          title: iv.job.title,
          companyName: iv.job.companyName || iv.company?.companyName || iv.company?.name || "",
          location: iv.job.location || "",
          workMode: iv.job.workMode || "",
        },
      }));

    res.json({ success: true, count: interviews.length, interviews });
  } catch (err) {
    console.error("getMyInterviews error:", err);
    res.status(500).json({ success: false, message: "Could not load interviews." });
  }
};

/* ── GET /api/placement/career-tips ─────────────────────────── */
exports.getCareerTips = async (req, res) => {
  try {
    const category = String(req.query.category || "").trim();
    const query = { isActive: true };
    if (category) query.category = category;

    const tips = await CareerTip.find(query).sort({ createdAt: -1 }).lean();
    const categories = await CareerTip.distinct("category", { isActive: true });

    res.json({
      success: true,
      count: tips.length,
      categories: categories.filter(Boolean).sort(),
      tips: tips.map((t) => ({ ...t, id: String(t._id) })),
    });
  } catch (err) {
    console.error("getCareerTips error:", err);
    res.status(500).json({ success: false, message: "Could not load career tips." });
  }
};

/* ── GET /api/placement/profile ─────────────────────────────── */
exports.getCareerProfile = async (req, res) => {
  try {
    const studentId = req.user._id;
    const [education, experience, projects, certificates, resumes] = await Promise.all([
      StudentEducation.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
      StudentExperience.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
      StudentProject.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
      ExternalCertificate.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
      Resume.find({ user: studentId }).sort({ isPrimary: -1, createdAt: -1 }).lean(),
    ]);

    const user = req.user;
    const profileCompletion = getProfileCompletion(user, { resumes: resumes.length });

    res.json({
      success: true,
      profile: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        course: user.course || "",
        university: user.university || "",
        location: user.location || "",
        bio: user.bio || "",
        availability: user.careerAvailability || user.availability || "",
        careerAvailability: user.careerAvailability || user.availability || "",
        dob: user.dob || "",
        gender: user.gender || "",
        languages: user.languages || "",
        careerSkills: parseSkillsList(
          user.careerSkills?.length ? user.careerSkills : user.skills_offered
        ),
        skillsCsv: formatSkillsCsv(user),
        socialLinks: user.socialLinks || {},
        profilePicture: user.profilePicture || "",
        resumeFilename: user.resumeFilename || "",
        resumeUploadedAt: user.resumeUploadedAt || null,
        profileCompletion,
      },
      education: education.map((e) => ({ ...e, id: String(e._id) })),
      experience: experience.map((e) => ({ ...e, id: String(e._id) })),
      projects: projects.map((p) => ({ ...p, id: String(p._id) })),
      certificates: certificates.map((c) => ({ ...c, id: String(c._id) })),
      resumes: resumes.map((r) => ({
        ...r,
        id: String(r._id),
        source: r.source || "upload",
        downloadUrl: `/api/placement/resumes/${r._id}/download`,
      })),
    });
  } catch (err) {
    console.error("getCareerProfile error:", err);
    res.status(500).json({ success: false, message: "Could not load career profile." });
  }
};

/* ── PUT /api/placement/profile ─────────────────────────────── */
exports.updateCareerProfile = async (req, res) => {
  try {
    const studentId = req.user._id;
    const body = req.body || {};
    const {
      name,
      phone,
      course,
      university,
      location,
      bio,
      availability,
      dob,
      gender,
      languages,
      careerSkills,
      skills,
      socialLinks,
    } = body;

    const updates = {};
    if (name !== undefined && String(name).trim()) updates.name = String(name).trim();
    if (phone !== undefined) updates.phone = String(phone).trim();
    if (course !== undefined) updates.course = String(course).trim();
    if (university !== undefined) updates.university = String(university).trim();
    if (location !== undefined) updates.location = String(location).trim();
    if (bio !== undefined) updates.bio = String(bio).trim();
    if (availability !== undefined) updates.careerAvailability = String(availability).trim();
    if (dob !== undefined) updates.dob = String(dob).trim();
    if (gender !== undefined) updates.gender = String(gender).trim();
    if (languages !== undefined) updates.languages = String(languages).trim();
    if (careerSkills !== undefined || skills !== undefined) {
      updates.careerSkills = parseSkillsList(careerSkills !== undefined ? careerSkills : skills);
    }
    if (socialLinks && typeof socialLinks === "object") {
      updates.socialLinks = {
        github: String(socialLinks.github || req.user.socialLinks?.github || "").trim(),
        linkedin: String(socialLinks.linkedin || req.user.socialLinks?.linkedin || "").trim(),
        portfolio: String(socialLinks.portfolio || req.user.socialLinks?.portfolio || "").trim(),
      };
    }

    const updated = await User.findByIdAndUpdate(
      studentId,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    )
      .select("-password")
      .lean();

    res.json({
      success: true,
      message: "Career profile updated.",
      profile: {
        ...updated,
        id: String(updated._id),
        skillsCsv: formatSkillsCsv(updated),
      },
    });
  } catch (err) {
    console.error("updateCareerProfile error:", err);
    res.status(500).json({ success: false, message: "Could not update career profile." });
  }
};

/* ── Profile Items CRUD (education/experience/projects/certificates) ── */
exports.addProfileItem = async (req, res) => {
  try {
    const { section } = req.params;
    const Model = PROFILE_ITEM_MODELS[section];
    if (!Model) {
      return res.status(400).json({ success: false, message: "Invalid profile section." });
    }

    const payload = { ...req.body, student: req.user._id };
    delete payload._id;
    delete payload.id;

    const doc = await Model.create(payload);
    res.status(201).json({
      success: true,
      item: { ...doc.toObject(), id: String(doc._id) },
    });
  } catch (err) {
    console.error("addProfileItem error:", err);
    res.status(400).json({ success: false, message: err.message || "Could not add item." });
  }
};

exports.updateProfileItem = async (req, res) => {
  try {
    const { section, itemId } = req.params;
    const Model = PROFILE_ITEM_MODELS[section];
    if (!Model || !mongoose.Types.ObjectId.isValid(itemId)) {
      return res.status(404).json({ success: false, message: "Item not found." });
    }

    const updates = { ...req.body };
    delete updates._id;
    delete updates.id;
    delete updates.student;

    const updated = await Model.findOneAndUpdate(
      { _id: itemId, student: req.user._id },
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ success: false, message: "Item not found." });
    }

    res.json({ success: true, item: { ...updated, id: String(updated._id) } });
  } catch (err) {
    console.error("updateProfileItem error:", err);
    res.status(400).json({ success: false, message: err.message || "Could not update item." });
  }
};

exports.deleteProfileItem = async (req, res) => {
  try {
    const { section, itemId } = req.params;
    const Model = PROFILE_ITEM_MODELS[section];
    if (!Model || !mongoose.Types.ObjectId.isValid(itemId)) {
      return res.status(404).json({ success: false, message: "Item not found." });
    }

    const result = await Model.deleteOne({ _id: itemId, student: req.user._id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: "Item not found." });
    }

    res.json({ success: true, message: "Item deleted." });
  } catch (err) {
    console.error("deleteProfileItem error:", err);
    res.status(500).json({ success: false, message: "Could not delete item." });
  }
};

/* ── Resume CRUD + Authenticated Stream ─────────────────────── */
exports.listMyResumes = async (req, res) => {
  try {
    const resumes = await Resume.find({ user: req.user._id })
      .sort({ isPrimary: -1, createdAt: -1 })
      .lean();

    res.json({
      success: true,
      resumes: resumes.map((r) => ({
        ...r,
        id: String(r._id),
        source: r.source || "upload",
        downloadUrl: `/api/placement/resumes/${r._id}/download`,
      })),
    });
  } catch (err) {
    console.error("listMyResumes error:", err);
    res.status(500).json({ success: false, message: "Could not load resumes." });
  }
};

exports.uploadResume = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please select a resume file to upload." });
    }

    const body = req.body || {};
    const title = String(body.title || req.file.originalname || "Resume").trim();
    const isPrimary = body.isPrimary === undefined ? true : String(body.isPrimary) !== "false";

    if (isPrimary) {
      await Resume.updateMany({ user: req.user._id }, { $set: { isPrimary: false } });
    }

    const [eduCount, expCount, projCount] = await Promise.all([
      StudentEducation.countDocuments({ student: req.user._id }),
      StudentExperience.countDocuments({ student: req.user._id }),
      StudentProject.countDocuments({ student: req.user._id }),
    ]);

    const ext = req.file.originalname.split(".").pop().toLowerCase();
    const atsScore = computeAtsScore(req.user, {
      education: eduCount,
      experience: expCount,
      projects: projCount,
    });

    const doc = await Resume.create({
      user: req.user._id,
      title,
      storedName: req.file.filename,
      originalName: req.file.originalname,
      filePath: req.file.path,
      fileType: ext,
      fileSize: req.file.size,
      atsScore,
      isPrimary,
    });

    if (isPrimary) {
      await User.updateOne(
        { _id: req.user._id },
        { $set: { resumeFilename: req.file.filename, resumeUploadedAt: new Date() } }
      );
    }

    res.status(201).json({
      success: true,
      message: "Resume uploaded successfully.",
      resume: {
        ...doc.toObject(),
        id: String(doc._id),
        downloadUrl: `/api/placement/resumes/${doc._id}/download`,
      },
    });
  } catch (err) {
    console.error("uploadResume error:", err);
    res.status(500).json({ success: false, message: "Could not upload resume." });
  }
};

exports.deleteResume = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Resume not found." });
    }

    const doc = await Resume.findOne({ _id: id, user: req.user._id }).lean();
    if (!doc) {
      return res.status(404).json({ success: false, message: "Resume not found." });
    }

    const fullPath = resolveResumeFilePath(doc);
    if (fullPath && fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch (_) {}
    }

    await Resume.deleteOne({ _id: doc._id });

    const remaining = await Resume.findOne({ user: req.user._id }).sort({ createdAt: -1 }).lean();
    await User.updateOne(
      { _id: req.user._id },
      {
        $set: {
          resumeFilename: remaining ? remaining.storedName : "",
          resumeUploadedAt: remaining ? remaining.createdAt : null,
        },
      }
    );

    res.json({ success: true, message: "Resume deleted successfully." });
  } catch (err) {
    console.error("deleteResume error:", err);
    res.status(500).json({ success: false, message: "Could not delete resume." });
  }
};

exports.downloadResume = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Resume not found." });
    }

    const doc = await Resume.findById(id).lean();
    if (!doc) {
      return res.status(404).json({ success: false, message: "Resume not found." });
    }

    const isOwner = String(doc.user) === String(req.user._id);
    const isRecruiter = req.user.role === "company" || req.user.isCompany === true;
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isRecruiter && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this resume.",
      });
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
      return res.status(404).json({ success: false, message: "Resume file not found on server." });
    }

    res.download(fullPath, doc.originalName || doc.storedName);
  } catch (err) {
    console.error("downloadResume error:", err);
    res.status(500).json({ success: false, message: "Could not download resume." });
  }
};

/* ── Resume Studio (Builder) CRUD ───────────────────────────── */
function sanitizeStudioPayload(raw = {}) {
  const clean = normalizeBuilderData(raw);
  clean.education = clean.education
    .filter((ed) => ed && (ed.institution || ed.degree || ed.fieldOfStudy || ed.grade))
    .slice(0, 20)
    .map((ed) => ({
      institution: String(ed.institution || "").trim().slice(0, 200),
      degree: String(ed.degree || "").trim().slice(0, 160),
      fieldOfStudy: String(ed.fieldOfStudy || "").trim().slice(0, 160),
      startYear: String(ed.startYear || "").trim().slice(0, 20),
      endYear: String(ed.endYear || "").trim().slice(0, 20),
      grade: String(ed.grade || "").trim().slice(0, 40),
    }));

  clean.skills = Array.from(new Set(clean.skills.map((s) => s.slice(0, 60)))).slice(0, 50);

  clean.projects = clean.projects
    .filter((pr) => pr && (pr.name || pr.description || pr.technologies || pr.link))
    .slice(0, 20)
    .map((pr) => ({
      name: String(pr.name || "").trim().slice(0, 200),
      description: String(pr.description || "").trim().slice(0, 2000),
      technologies: String(pr.technologies || "").trim().slice(0, 400),
      link: String(pr.link || "").trim().slice(0, 500),
    }));

  clean.experience = clean.experience
    .filter((ex) => ex && (ex.company || ex.role || ex.duration || ex.responsibilities))
    .slice(0, 20)
    .map((ex) => ({
      company: String(ex.company || "").trim().slice(0, 200),
      role: String(ex.role || "").trim().slice(0, 200),
      duration: String(ex.duration || "").trim().slice(0, 80),
      responsibilities: String(ex.responsibilities || "").trim().slice(0, 2500),
    }));

  clean.certifications = clean.certifications
    .filter((cert) => cert && (cert.name || cert.organization || cert.completionDate))
    .slice(0, 25)
    .map((cert) => ({
      name: String(cert.name || "").trim().slice(0, 200),
      organization: String(cert.organization || "").trim().slice(0, 200),
      completionDate: String(cert.completionDate || "").trim().slice(0, 40),
    }));

  return clean;
}

function computeBuilderAtsScore(data) {
  let score = 45;
  if (data.personal.fullName && data.personal.email) score += 10;
  if (data.personal.phone || data.personal.location) score += 5;
  if (data.summary.length >= 30) score += 10;
  if (data.skills.length >= 3) score += 10;
  if (data.education.length > 0) score += 10;
  if (data.projects.length > 0 || data.experience.length > 0) score += 10;
  return Math.min(98, score);
}

function validateStudioPayload(title, data) {
  if (!String(title || "").trim()) {
    return "Please enter a resume title.";
  }
  if (!data.personal.fullName) {
    return "Full Name is required.";
  }
  if (!data.personal.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.personal.email)) {
    return "Please enter a valid email address.";
  }
  return null;
}

function serializeStudioResume(doc) {
  const plain = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    id: String(plain._id),
    title: plain.title,
    source: plain.source || "builder",
    originalName: plain.originalName,
    fileSize: plain.fileSize || 0,
    atsScore: plain.atsScore || 80,
    isPrimary: Boolean(plain.isPrimary),
    builderData: plain.builderData || null,
    downloadUrl: `/api/placement/resumes/${plain._id}/download`,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
}

exports.getResumeStudio = async (req, res) => {
  try {
    const studentId = req.user._id;
    const [savedResumes, user, education, experience, projects, certificates] = await Promise.all([
      Resume.find({ user: studentId, source: "builder" }).sort({ updatedAt: -1 }).lean(),
      User.findById(studentId).select("-password").lean(),
      StudentEducation.find({ student: studentId }).sort({ endYear: -1, createdAt: -1 }).lean(),
      StudentExperience.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
      StudentProject.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
      ExternalCertificate.find({ student: studentId }).sort({ createdAt: -1 }).lean(),
    ]);

    const prefill = {
      personal: {
        fullName: user?.name || "",
        email: user?.email || "",
        phone: user?.phone || "",
        location: user?.location || "",
        linkedin: user?.socialLinks?.linkedin || "",
        github: user?.socialLinks?.github || "",
        portfolio: user?.socialLinks?.portfolio || "",
      },
      summary: user?.bio || "",
      skills: parseSkillsList(user?.careerSkills?.length ? user.careerSkills : user?.skills_offered),
      education: education.map((ed) => ({
        institution: ed.institution || "",
        degree: ed.degree || "",
        fieldOfStudy: ed.fieldOfStudy || "",
        startYear: ed.startYear || "",
        endYear: ed.endYear || "",
        grade: ed.grade || "",
      })),
      projects: projects.map((pr) => ({
        name: pr.title || "",
        description: pr.description || "",
        technologies: pr.skillsUsed || "",
        link: pr.projectUrl || "",
      })),
      experience: experience.map((ex) => ({
        company: ex.company || "",
        role: ex.title || "",
        duration: [ex.startDate, ex.endDate].filter(Boolean).join(" - "),
        responsibilities: ex.description || "",
      })),
      certifications: certificates.map((cert) => ({
        name: cert.title || "",
        organization: cert.issuingOrganization || "",
        completionDate: cert.issueDate || "",
      })),
    };

    res.json({
      success: true,
      resumes: savedResumes.map(serializeStudioResume),
      prefill,
    });
  } catch (err) {
    console.error("getResumeStudio error:", err);
    res.status(500).json({ success: false, message: "Could not load Resume Studio data." });
  }
};

exports.createStudioResume = async (req, res) => {
  try {
    const body = req.body || {};
    const title = String(body.title || "Resume").trim().slice(0, 200);
    const builderData = sanitizeStudioPayload(body.builderData || body);
    const validationErr = validateStudioPayload(title, builderData);
    if (validationErr) {
      return res.status(400).json({ success: false, message: validationErr });
    }

    const isPrimary = body.isPrimary === undefined ? true : Boolean(body.isPrimary);
    if (isPrimary) {
      await Resume.updateMany({ user: req.user._id }, { $set: { isPrimary: false } });
    }

    const safeSlug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "resume";
    const storedName = `studio-${req.user._id}-${Date.now()}.pdf`;
    const originalName = `${safeSlug}.pdf`;
    const pdfBuf = generateAtsPdfBuffer(builderData);

    const doc = await Resume.create({
      user: req.user._id,
      title,
      storedName,
      originalName,
      filePath: "",
      fileType: "pdf",
      fileSize: pdfBuf.length,
      atsScore: computeBuilderAtsScore(builderData),
      isPrimary,
      source: "builder",
      builderData,
    });

    res.status(201).json({
      success: true,
      message: "Resume saved to Resume Studio.",
      resume: serializeStudioResume(doc),
    });
  } catch (err) {
    console.error("createStudioResume error:", err);
    res.status(500).json({ success: false, message: "Could not save resume." });
  }
};

exports.updateStudioResume = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Saved resume not found." });
    }

    const existing = await Resume.findOne({ _id: id, user: req.user._id, source: "builder" });
    if (!existing) {
      return res.status(404).json({ success: false, message: "Saved resume not found." });
    }

    const body = req.body || {};
    const title = String(body.title || existing.title || "Resume").trim().slice(0, 200);
    const builderData = sanitizeStudioPayload(body.builderData || body);
    const validationErr = validateStudioPayload(title, builderData);
    if (validationErr) {
      return res.status(400).json({ success: false, message: validationErr });
    }

    const safeSlug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "resume";
    const pdfBuf = generateAtsPdfBuffer(builderData);

    if (body.isPrimary === true) {
      await Resume.updateMany({ user: req.user._id, _id: { $ne: id } }, { $set: { isPrimary: false } });
      existing.isPrimary = true;
    }

    existing.title = title;
    existing.originalName = `${safeSlug}.pdf`;
    existing.fileSize = pdfBuf.length;
    existing.atsScore = computeBuilderAtsScore(builderData);
    existing.builderData = builderData;
    await existing.save();

    res.json({
      success: true,
      message: "Resume updated successfully.",
      resume: serializeStudioResume(existing),
    });
  } catch (err) {
    console.error("updateStudioResume error:", err);
    res.status(500).json({ success: false, message: "Could not update resume." });
  }
};

/* ── AI Resume Analyzer ───────────────────────────────────────── */
exports.getResumeAnalyzerStatus = (req, res) => {
  const status = getAiAnalyzerConfigStatus();
  res.json({
    success: true,
    configured: status.configured,
    provider: status.provider,
    maxFileSizeBytes: 5 * 1024 * 1024,
    allowedFormats: ["PDF", "DOCX"],
  });
};

exports.analyzeUploadedResume = async (req, res) => {
  const tempPath = req.file?.path || "";
  try {
    if (!req.file || !tempPath) {
      return res.status(400).json({
        success: false,
        message: "Please upload a PDF or DOCX resume file to analyze.",
      });
    }

    const targetJobRole = String(req.body?.targetJobRole || "").trim().slice(0, 120);
    const extracted = await extractResumeTextFromFile(tempPath, req.file.originalname);

    const status = getAiAnalyzerConfigStatus();
    if (!status.configured) {
      return res.status(503).json({
        success: false,
        code: "AI_NOT_CONFIGURED",
        configured: false,
        message:
          "AI Resume Analyzer is not configured on the server yet. Please add GEMINI_API_KEY, OPENAI_API_KEY, or GROQ_API_KEY to the server environment variables.",
      });
    }

    const { analysis, provider } = await analyzeResumeWithAi({
      resumeText: extracted.text,
      targetJobRole,
    });

    return res.json({
      success: true,
      provider,
      fileMeta: {
        fileName: req.file.originalname,
        fileSize: req.file.size,
        fileType: extracted.fileType,
        wordCount: extracted.wordCount,
        targetJobRole,
      },
      analysis,
    });
  } catch (err) {
    if (err instanceof ResumeExtractionError) {
      return res.status(err.statusCode).json({
        success: false,
        code: "EXTRACTION_FAILED",
        message: err.message,
      });
    }
    if (err instanceof AiServiceError) {
      return res.status(err.statusCode).json({
        success: false,
        code: err.code,
        configured: err.code === "AI_NOT_CONFIGURED" ? false : true,
        message: err.message,
      });
    }
    console.error("analyzeUploadedResume error:", err?.message || "Unexpected error");
    return res.status(500).json({
      success: false,
      message: "Could not complete AI resume analysis. Please try again.",
    });
  } finally {
    if (tempPath && fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // Ignore cleanup failure for already-removed temp files
      }
    }
  }
};
