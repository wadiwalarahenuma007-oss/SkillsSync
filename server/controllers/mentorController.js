const path = require("path");
const fs = require("fs");
const User = require("../models/user");
const MentorApplication = require("../models/MentorApplication");
const Request = require("../models/Request");
const { createNotification } = require("./notificationController");
const { syncStudentCourseProgress } = require("../utils/certificateService");
const { MENTOR_CERT_DIR, MENTOR_SAMPLES_DIR } = require("../middleware/uploadMiddleware");

const parseStringList = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v).trim()).filter(Boolean);
        }
      } catch {
        // fall through to delimiter split
      }
    }
    return trimmed
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
};

const isSafeHttpUrl = (value) => {
  if (!value || !String(value).trim()) return true;
  try {
    const u = new URL(String(value).trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
};

/* ============================================================
   POST /api/mentor/apply — Apply or resubmit mentor application
   Supports Professional Certificate (Option A) and Self-Taught Portfolio (Option B)
   ============================================================ */
const applyMentor = async (req, res) => {
  try {
    const {
      skills: rawSkills,
      experience,
      qualification,
      bio,
      teachingMode,
      language,
      portfolio,
      linkedin,
      verificationMethod: rawMethod,
      // Certificate fields (Option A)
      certificateName,
      certificateId,
      issuingOrganization,
      issueDate,
      verificationUrl,
      skillCategory,
      // Portfolio fields (Option B)
      githubUrl,
      portfolioUrl,
      behanceOrOtherLinks,
      liveProjectLinks: rawLiveLinks,
      projectDescriptions,
      relevantExperience,
      demoVideoUrl,
    } = req.body || {};

    const skills = parseStringList(rawSkills);
    const liveProjectLinks = parseStringList(rawLiveLinks);
    const verificationMethod = rawMethod === "portfolio" ? "portfolio" : "certificate";

    // Validate URLs safely
    const urlsToValidate = [
      { label: "Verification URL", val: verificationUrl },
      { label: "GitHub URL", val: githubUrl },
      { label: "Portfolio URL", val: portfolioUrl || portfolio },
      { label: "Behance / Other link", val: behanceOrOtherLinks },
      { label: "Demo video URL", val: demoVideoUrl },
      { label: "LinkedIn URL", val: linkedin },
      ...liveProjectLinks.map((u, idx) => ({ label: `Live project link #${idx + 1}`, val: u })),
    ];
    for (const item of urlsToValidate) {
      if (!isSafeHttpUrl(item.val)) {
        return res.status(400).json({
          success: false,
          message: `${item.label} must be a valid http:// or https:// URL.`,
        });
      }
    }

    const certFile = req.files?.certificateFile?.[0] || null;
    const sampleFiles = req.files?.workSamples || [];

    const existing = await MentorApplication.findOne({ user: req.user._id });
    if (existing) {
      if (existing.status === "approved") {
        return res.status(400).json({
          success: false,
          message: "You are already an approved mentor.",
        });
      }
      if (existing.status === "pending" || existing.status === "under_review") {
        return res.status(400).json({
          success: false,
          message: "You already have a pending application under review.",
        });
      }
    }

    // Validate verification method requirements
    if (verificationMethod === "certificate") {
      const hasExistingFile = !!existing?.certificateDetails?.filePath;
      if (!certFile && !hasExistingFile && !certificateId) {
        return res.status(400).json({
          success: false,
          message: "Please upload your professional certificate file (PDF, JPG, PNG) or provide a certificate ID.",
        });
      }
      if (!certificateName || !String(certificateName).trim()) {
        return res.status(400).json({
          success: false,
          message: "Certificate name is required for certificate verification.",
        });
      }
    } else {
      const hasPortfolioEvidence =
        Boolean(githubUrl?.trim()) ||
        Boolean((portfolioUrl || portfolio)?.trim()) ||
        Boolean(behanceOrOtherLinks?.trim()) ||
        liveProjectLinks.length > 0 ||
        Boolean(projectDescriptions?.trim()) ||
        sampleFiles.length > 0;
      if (!hasPortfolioEvidence) {
        return res.status(400).json({
          success: false,
          message: "Please provide at least one portfolio link, GitHub profile, project description, or work sample.",
        });
      }
    }

    const certificateDetails =
      verificationMethod === "certificate"
        ? {
            certificateName: String(certificateName || "").trim(),
            certificateId: String(certificateId || "").trim(),
            issuingOrganization: String(issuingOrganization || "").trim(),
            issueDate: issueDate ? new Date(issueDate) : null,
            verificationUrl: String(verificationUrl || "").trim(),
            skillCategory: String(skillCategory || "").trim(),
            filePath: certFile
              ? `/uploads/mentor-certificates/${certFile.filename}`
              : existing?.certificateDetails?.filePath || "",
            originalFileName: certFile
              ? certFile.originalname
              : existing?.certificateDetails?.originalFileName || "",
            mimeType: certFile
              ? certFile.mimetype
              : existing?.certificateDetails?.mimeType || "",
            fileSize: certFile
              ? certFile.size
              : existing?.certificateDetails?.fileSize || 0,
          }
        : {
            certificateName: "",
            certificateId: "",
            issuingOrganization: "",
            issueDate: null,
            verificationUrl: "",
            skillCategory: "",
            filePath: "",
            originalFileName: "",
            mimeType: "",
            fileSize: 0,
          };

    const mappedSamples = sampleFiles.map((f) => ({
      filePath: `/uploads/mentor-samples/${f.filename}`,
      originalFileName: f.originalname,
      mimeType: f.mimetype,
      fileSize: f.size,
    }));

    const portfolioDetails =
      verificationMethod === "portfolio"
        ? {
            githubUrl: String(githubUrl || "").trim(),
            portfolioUrl: String(portfolioUrl || portfolio || "").trim(),
            behanceOrOtherLinks: String(behanceOrOtherLinks || "").trim(),
            liveProjectLinks,
            projectDescriptions: String(projectDescriptions || "").trim(),
            relevantExperience: String(relevantExperience || experience || "").trim(),
            demoVideoUrl: String(demoVideoUrl || "").trim(),
            workSamples:
              mappedSamples.length > 0
                ? mappedSamples
                : existing?.portfolioDetails?.workSamples || [],
          }
        : {
            githubUrl: String(githubUrl || "").trim(),
            portfolioUrl: String(portfolioUrl || portfolio || "").trim(),
            behanceOrOtherLinks: "",
            liveProjectLinks: [],
            projectDescriptions: "",
            relevantExperience: String(relevantExperience || experience || "").trim(),
            demoVideoUrl: "",
            workSamples: [],
          };

    let application;
    if (existing) {
      // Save snapshot of previous submission before updating
      existing.submissionHistory.push({
        submittedAt: existing.updatedAt || existing.createdAt,
        status: existing.verificationStatus || existing.status,
        verificationMethod: existing.verificationMethod,
        certificateDetails: existing.certificateDetails,
        portfolioDetails: existing.portfolioDetails,
        skills: existing.skills,
        experience: existing.experience,
        qualification: existing.qualification,
        rejectionReason: existing.rejectionReason,
        moreInfoMessage: existing.moreInfoMessage,
      });

      existing.skills = skills;
      existing.experience = experience;
      existing.qualification = qualification;
      existing.bio = bio;
      existing.teachingMode = teachingMode;
      existing.language = language;
      existing.portfolio = portfolioUrl || portfolio || "";
      existing.linkedin = linkedin || "";
      existing.verificationMethod = verificationMethod;
      existing.certificateDetails = certificateDetails;
      existing.portfolioDetails = portfolioDetails;
      existing.status = "pending";
      existing.verificationStatus = "Pending";
      existing.rejectionReason = "";
      existing.moreInfoMessage = "";
      existing.verificationHistory.push({
        action: "resubmitted",
        status: "Pending",
        note: `Applicant resubmitted using ${verificationMethod} verification`,
        actor: req.user._id,
        actorName: req.user.name,
        timestamp: new Date(),
      });

      application = await existing.save();
    } else {
      application = await MentorApplication.create({
        user: req.user._id,
        skills,
        experience,
        qualification,
        bio,
        teachingMode,
        language,
        portfolio: portfolioUrl || portfolio || "",
        linkedin: linkedin || "",
        verificationMethod,
        certificateDetails,
        portfolioDetails,
        status: "pending",
        verificationStatus: "Pending",
        verificationHistory: [
          {
            action: "submitted",
            status: "Pending",
            note: `Application submitted via ${verificationMethod} verification`,
            actor: req.user._id,
            actorName: req.user.name,
            timestamp: new Date(),
          },
        ],
      });
    }

    await User.findByIdAndUpdate(req.user._id, {
      mentorApplicationStatus: "pending",
      $addToSet: { skills_offered: { $each: skills || [] } },
    });

    const admins = await User.find({ role: "admin" }).select("_id name");
    const appliedAt = new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    for (const admin of admins) {
      await createNotification({
        userId: admin._id,
        title: existing ? "Mentor Application Resubmitted" : "New Mentor Application",
        message: `${req.user.name} submitted a mentor application (${verificationMethod}) on ${appliedAt}. Click to review.`,
        type: "System",
        targetRole: "admin",
        link: "/admin/mentors",
        button: "Review Application",
      });
    }

    res.status(existing ? 200 : 201).json({
      success: true,
      message: existing
        ? "Mentor application updated and resubmitted for review"
        : "Mentor application submitted successfully",
      application,
    });
  } catch (error) {
    console.error("applyMentor error:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* ============================================================
   GET /api/mentor/application/me
   Returns the logged-in user's own mentor application status & feedback
   ============================================================ */
const getMyMentorApplication = async (req, res) => {
  try {
    const application = await MentorApplication.findOne({ user: req.user._id });
    res.status(200).json({
      success: true,
      application: application || null,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/* ============================================================
   GET /api/mentor/application/file/:kind/:filename
   Allows the applicant themselves to view/download their own uploaded file
   ============================================================ */
const getMyApplicationFile = async (req, res) => {
  try {
    const { kind, filename } = req.params;
    const safeName = path.basename(filename || "");
    if (!safeName) {
      return res.status(400).json({ success: false, message: "Invalid filename" });
    }

    const app = await MentorApplication.findOne({ user: req.user._id });
    if (!app) {
      return res.status(404).json({ success: false, message: "Application not found" });
    }

    let baseDir;
    let allowed = false;
    if (kind === "certificate") {
      baseDir = MENTOR_CERT_DIR;
      allowed = app.certificateDetails?.filePath?.endsWith(`/${safeName}`);
    } else if (kind === "sample") {
      baseDir = MENTOR_SAMPLES_DIR;
      allowed = (app.portfolioDetails?.workSamples || []).some((s) =>
        s.filePath?.endsWith(`/${safeName}`)
      );
    } else {
      return res.status(400).json({ success: false, message: "Invalid file kind" });
    }

    if (!allowed) {
      return res.status(403).json({ success: false, message: "Access denied to file" });
    }

    const fullPath = path.resolve(baseDir, safeName);
    if (!fullPath.startsWith(path.resolve(baseDir)) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    res.sendFile(fullPath);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/* ── Shared skill normalizer — same logic as skillController.js ── */
const normSkill = (s) => (s || "").toLowerCase().replace(/[\s.\-\/\\]+/g, "");
const skillsMatch = (a, b) => {
  const na = normSkill(a);
  const nb = normSkill(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.startsWith(nb) || nb.startsWith(na)) return true;
  if (na.includes(nb) || nb.includes(na)) return true;
  return false;
};

/* ============================================================
   GET /api/mentors
   Returns all approved mentors.
   ?skill=React   → filter by skill (same logic as Browse Skills)
   ?search=name   → filter by name
   Excludes the currently logged-in user (if authenticated).
   ============================================================ */
const getApprovedMentors = async (req, res) => {
  try {
    const { skill, search } = req.query;

    // Base filter — only approved mentors
    const baseFilter = {
      isMentor: true,
      mentorApplicationStatus: "approved",
    };

    // Exclude the current user so they don't see themselves as a mentor
    if (req.user?._id) {
      baseFilter._id = { $ne: req.user._id };
    }

    // Name search filter
    if (search && search.trim()) {
      baseFilter.name = { $regex: search.trim(), $options: "i" };
    }

    const allMentors = await User.find(baseFilter).select(
      "name email profilePicture bio skills_offered experienceLevel availability rating totalRatings location isMentor isVerified",
    );

    // Enrich with MentorApplication data (skills fallback, qualification, experience)
    const enriched = await Promise.all(
      allMentors.map(async (mentor) => {
        const app = await MentorApplication.findOne({ user: mentor._id });

        // Merge skills from both sources, deduplicated
        const userSkills = mentor.skills_offered || [];
        let appSkills = [];
        if (app?.skills) {
          appSkills =
            typeof app.skills === "string"
              ? app.skills
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              : app.skills || [];
        }

        // Combine: start with user skills, add app skills not already included
        const skillSet = [...userSkills];
        for (const s of appSkills) {
          if (!skillSet.some((existing) => skillsMatch(existing, s))) {
            skillSet.push(s);
          }
        }

        // Profile picture: ensure it has proper server prefix
        let profilePicture = mentor.profilePicture || "";
        const backendUrl = process.env.BACKEND_URL || "http://localhost:3000";

        if (profilePicture) {
          if (profilePicture.startsWith("http://localhost:3000")) {
            profilePicture = profilePicture.replace(
              "http://localhost:3000",
              backendUrl,
            );
          } else if (!profilePicture.startsWith("http")) {
            profilePicture = `${backendUrl}/${profilePicture.replace(/^\//, "")}`;
          }
        }
        return {
          _id: mentor._id,
          name: mentor.name,
          email: mentor.email,
          profilePicture,
          bio: mentor.bio || app?.bio || "",
          skills: skillSet,
          experienceLevel: mentor.experienceLevel,
          experience: app?.experience || "",
          qualification: app?.qualification || "",
          availability: mentor.availability,
          rating: mentor.rating,
          totalRatings: mentor.totalRatings,
          location: mentor.location,
          isVerified: mentor.isVerified,
        };
      }),
    );

    // Skill filter — applied after enrichment (same normSkill logic as Browse Skills)
    let result = enriched;
    if (skill && skill.trim()) {
      result = enriched.filter((m) =>
        (m.skills || []).some((s) => skillsMatch(s, skill.trim())),
      );
    }

    res.status(200).json({
      success: true,
      mentors: result,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* ============================================================
   GET /api/mentors/:id
   Returns a single mentor's full profile
   ============================================================ */
const getMentorProfile = async (req, res) => {
  try {
    const mentor = await User.findOne({
      _id: req.params.id,
      isMentor: true,
      mentorApplicationStatus: "approved",
    }).select("-password");

    if (!mentor) {
      return res.status(404).json({
        success: false,
        message: "Mentor not found",
      });
    }

    const app = await MentorApplication.findOne({ user: mentor._id });

    res.status(200).json({
      success: true,
      mentor: {
        _id: mentor._id,
        name: mentor.name,
        email: mentor.email,
        profilePicture: mentor.profilePicture,
        bio: mentor.bio || app?.bio || "",
        skills: mentor.skills_offered,
        experienceLevel: mentor.experienceLevel,
        experience: app?.experience || "",
        qualification: app?.qualification || "",
        availability: mentor.availability,
        rating: mentor.rating,
        totalRatings: mentor.totalRatings,
        location: mentor.location,
        isVerified: mentor.isVerified,
        socialLinks: mentor.socialLinks,
        teachingMode: app?.teachingMode || "",
        language: app?.language || "",
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* ============================================================
   GET /api/mentor/requests
   Mentor sees all incoming requests
   ============================================================ */
const getMentorRequests = async (req, res) => {
  try {
    const requests = await Request.find({ mentor: req.user._id })
      .populate("student", "name email profilePicture")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      requests,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* ============================================================
   PUT /api/mentor/requests/:id/accept
   ============================================================ */
const acceptRequest = async (req, res) => {
  try {
    const request = await Request.findOne({
      _id: req.params.id,
      mentor: req.user._id,
    }).populate("student", "name email");

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Request not found",
      });
    }

    request.status = "accepted";
    await request.save();

    await syncStudentCourseProgress(request.student._id).catch((e) =>
      console.error("syncStudentCourseProgress on acceptRequest error:", e.message)
    );

    const { ensureConversation } = require("./chatController");
    await ensureConversation(request.student._id, request.mentor, request._id);

    // Notify the STUDENT that their request was accepted
    await createNotification({
      userId: request.student._id,
      title: "Mentorship Request Accepted! 🎉",
      message: `Your mentorship request has been accepted by ${req.user.name}. You can now chat and schedule sessions.`,
      type: "Accepted",
      targetRole: "student",
      link: "/requests",
      button: "View Request",
    });

    res.status(200).json({
      success: true,
      message: "Request accepted",
      request,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* ============================================================
   PUT /api/mentor/requests/:id/reject
   ============================================================ */
const rejectRequest = async (req, res) => {
  try {
    const request = await Request.findOne({
      _id: req.params.id,
      mentor: req.user._id,
    }).populate("student", "name email");

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Request not found",
      });
    }

    request.status = "rejected";
    await request.save();

    // Notify the STUDENT that their request was rejected
    await createNotification({
      userId: request.student._id,
      title: "Mentorship Request Update",
      message: `Your mentorship request to ${req.user.name} was not accepted at this time.`,
      type: "System",
      targetRole: "student",
      link: "/requests",
      button: "View Request",
    });

    res.status(200).json({
      success: true,
      message: "Request rejected",
      request,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* ============================================================
   GET /api/mentor/students
   Returns all students whose requests were ACCEPTED by this mentor
   ============================================================ */
const getMyStudents = async (req, res) => {
  try {
    const acceptedRequests = await Request.find({
      mentor: req.user._id,
      status: "accepted",
    })
      .populate("student", "name email profilePicture")
      .sort({ updatedAt: -1 });

    // Unique skills from accepted requests
    const uniqueSkills = [
      ...new Set(acceptedRequests.map((r) => r.skill).filter(Boolean)),
    ];

    // New this week
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    const newThisWeek = acceptedRequests.filter(
      (r) => new Date(r.updatedAt) >= oneWeekAgo,
    ).length;

    const students = acceptedRequests.map((r) => ({
      _id: r._id,
      requestId: r._id,
      student: r.student,
      skill: r.skill,
      acceptedAt: r.updatedAt,
    }));

    res.status(200).json({
      success: true,
      students,
      stats: {
        total: acceptedRequests.length,
        uniqueSkills: uniqueSkills.length,
        newThisWeek,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  applyMentor,
  getMyMentorApplication,
  getMyApplicationFile,
  getApprovedMentors,
  getMentorProfile,
  getMentorRequests,
  acceptRequest,
  rejectRequest,
  getMyStudents,
};
