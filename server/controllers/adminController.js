const path = require("path");
const fs = require("fs");
const User = require("../models/user");
const Skill = require("../models/skill");
const MentorApplication = require("../models/MentorApplication");
const StudentCertificate = require("../models/StudentCertificate");
const { createNotification } = require("./notificationController");
const { MENTOR_CERT_DIR, MENTOR_SAMPLES_DIR } = require("../middleware/uploadMiddleware");

const STATUS_MAP = {
  pending: "Pending",
  under_review: "Under Review",
  approved: "Verified",
  rejected: "Rejected",
  more_info_required: "More Information Required",
};

const getDashboardStats = async (req, res) => {
    try {
        const totalUsers = await User.countDocuments();

        const totalSkills = await Skill.countDocuments();

        const activeSkills = await Skill.countDocuments({
            isActive: true,
        });
        const totalStudents = await User.countDocuments({
            role: "student",
        });

        const totalMentors = await User.countDocuments({
            role: "mentor",
        });

        const totalAdmins = await User.countDocuments({
            role: "admin",
        });
        const popularSkills = await Skill.find()
            .sort({ createdAt: -1 })
            .limit(5);
        const recentUsers = await User.find({
            role: { $ne: "admin" }
        })
            .select("name email role isActive createdAt")
            .sort({ createdAt: -1 })
            .limit(5);
        res.status(200).json({
            success: true,
            stats: {
                totalUsers,
                totalSkills,
                activeSkills,
                totalStudents,
                totalMentors,
                totalAdmins,
                recentUsersCount: recentUsers.length,
                popularSkills,
            },
            recentUsers,
        });
    } catch (error) {
        console.log(error);

        res.status(500).json({
            success: false,
            message: "Dashboard error",
        });
    }
};

const getAllUsers = async (req, res) => {
    try {
        const users = await User.find({
            role: { $ne: "admin" }
        }).select("-password");

        res.status(200).json({
            success: true,
            users
        });
    } catch (error) {
        console.log(error);

        res.status(500).json({
            success: false,
            message: "Error fetching users"
        });
    }
};

const deleteUser = async (req, res) => {
    console.log("DELETE HIT");
    console.log(req.params.id);
    try {
        const { id } = req.params;

        await User.findByIdAndDelete(id);

        res.status(200).json({
            success: true,
            message: "User deleted successfully"
        });
    } catch (error) {
        console.log(error);

        res.status(500).json({
            success: false,
            message: "Delete failed"
        });
    }
};
const getMembershipStats = async (req, res) => {
    try {
        const totalMembers = await User.countDocuments({
            role: { $ne: "admin" }
        });

        const premiumMembers = await User.countDocuments({
            membership: "premium",
            role: { $ne: "admin" }
        });

        const freeMembers = await User.countDocuments({
            membership: "free",
            role: { $ne: "admin" }
        });

        res.status(200).json({
            success: true,
            totalMembers,
            premiumMembers,
            freeMembers
        });

    } catch (error) {
        console.log(error);

        res.status(500).json({
            success: false,
            message: "Error fetching membership stats"
        });
    }
};



const getReportsStats = async (req, res) => {
    try {
        const Session     = require("../models/Session");
        const Test        = require("../models/Test");
        const TestAttempt = require("../models/TestAttempt");
        const Review      = require("../models/Review");
        const Request     = require("../models/Request");
        const Transaction = require("../models/Transaction");

        // ── Period filter ──────────────────────────────────────────────
        const period = req.query.period || "allTime";
        const now = new Date();
        let dateFrom = null;
        let dateTo   = null;

        switch (period) {
            case "thisMonth":
                dateFrom = new Date(now.getFullYear(), now.getMonth(), 1);
                break;
            case "lastMonth":
                dateFrom = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                dateTo   = new Date(now.getFullYear(), now.getMonth(), 1);
                break;
            case "last3Months":
                dateFrom = new Date(now);
                dateFrom.setMonth(dateFrom.getMonth() - 3);
                break;
            case "thisYear":
                dateFrom = new Date(now.getFullYear(), 0, 1);
                break;
            default: // allTime
                dateFrom = null;
        }

        const dateFilter = dateFrom
            ? (dateTo ? { createdAt: { $gte: dateFrom, $lt: dateTo } } : { createdAt: { $gte: dateFrom } })
            : {};

        // ── Users ──────────────────────────────────────────────────────
        const totalUsers      = await User.countDocuments(dateFilter);
        const totalStudents   = await User.countDocuments({ ...dateFilter, role: "student" });
        const totalMentors    = await User.countDocuments({ ...dateFilter, isMentor: true });
        const approvedMentors = await User.countDocuments({ ...dateFilter, isMentor: true, mentorApplicationStatus: "approved" });
        const totalSkills     = await Skill.countDocuments();

        // ── Requests ──────────────────────────────────────────────────
        const totalRequests    = await Request.countDocuments(dateFilter);
        const pendingRequests  = await Request.countDocuments({ ...dateFilter, status: "pending" });
        const acceptedRequests = await Request.countDocuments({ ...dateFilter, status: "accepted" });
        const rejectedRequests = await Request.countDocuments({ ...dateFilter, status: "rejected" });

        // ── Sessions ──────────────────────────────────────────────────
        const totalSessions     = await Session.countDocuments(dateFilter);
        const completedSessions = await Session.countDocuments({ ...dateFilter, status: "completed" });
        const upcomingSessions  = await Session.countDocuments({ ...dateFilter, status: "upcoming" });
        const ongoingSessions   = await Session.countDocuments({ ...dateFilter, status: "ongoing" });
        const cancelledSessions = await Session.countDocuments({ ...dateFilter, status: "cancelled" });

        // ── Tests ─────────────────────────────────────────────────────
        const totalTests    = await Test.countDocuments();
        const totalAttempts = await TestAttempt.countDocuments(dateFilter);

        // ── Reviews ───────────────────────────────────────────────────
        const totalReviews = await Review.countDocuments(dateFilter);
        const ratingAgg    = await Review.aggregate([
            { $match: dateFilter },
            { $group: { _id: null, avg: { $avg: "$rating" } } },
        ]);
        const avgRating = ratingAgg.length > 0
            ? parseFloat(ratingAgg[0].avg.toFixed(1))
            : 0;

        // ── Transactions ──────────────────────────────────────────────
        const totalTransactions = await Transaction.countDocuments(dateFilter);

        // ── Top Skills (from Request.skill field) ─────────────────────
        const topSkills = await Request.aggregate([
            { $match: { skill: { $exists: true, $ne: null, $ne: "" } } },
            { $group: { _id: "$skill", count: { $sum: 1 } } },
            { $sort:  { count: -1 } },
            { $limit: 5 },
            { $project: { name: "$_id", value: "$count", _id: 0 } },
        ]);

        // ── Recent Users ──────────────────────────────────────────────
        const recentUsers = await User.find({ role: { $ne: "admin" } })
            .select("name email role isMentor createdAt")
            .sort({ createdAt: -1 })
            .limit(5);

        res.status(200).json({
            success: true,
            period,
            stats: {
                totalUsers,
                totalStudents,
                totalMentors,
                approvedMentors,
                totalSkills,
                totalRequests,
                pendingRequests,
                acceptedRequests,
                rejectedRequests,
                totalSessions,
                completedSessions,
                upcomingSessions,
                ongoingSessions,
                cancelledSessions,
                totalTests,
                totalAttempts,
                totalReviews,
                avgRating,
                totalTransactions,
            },
            topSkills,
            recentUsers,
        });

    } catch (error) {
        console.error("Reports stats error:", error);
        res.status(500).json({
            success: false,
            message: "Error fetching reports stats",
        });
    }
};


const getMentorApplications = async (req, res) => {
  try {
    const applications = await MentorApplication.find()
      .populate("user", "name email role profilePicture isMentor mentorApplicationStatus")
      .sort({ updatedAt: -1 });

    const filtered = applications.filter(
      app => app.user?.role !== "admin"
    );

    res.status(200).json({
      success: true,
      applications: filtered,
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* ── Stream uploaded mentor certificate or work sample (admin only) ── */
const streamMentorApplicationFile = async (req, res) => {
  try {
    const { id, kind, filename } = req.params;
    const safeName = path.basename(filename || "");
    if (!safeName) {
      return res.status(400).json({ success: false, message: "Invalid filename" });
    }

    const application = await MentorApplication.findById(id);
    if (!application) {
      return res.status(404).json({ success: false, message: "Application not found" });
    }

    let baseDir;
    let allowed = false;
    if (kind === "certificate") {
      baseDir = MENTOR_CERT_DIR;
      allowed = application.certificateDetails?.filePath?.endsWith(`/${safeName}`);
    } else if (kind === "sample") {
      baseDir = MENTOR_SAMPLES_DIR;
      allowed = (application.portfolioDetails?.workSamples || []).some((s) =>
        s.filePath?.endsWith(`/${safeName}`)
      );
    } else {
      return res.status(400).json({ success: false, message: "Invalid file kind" });
    }

    if (!allowed) {
      return res.status(403).json({ success: false, message: "File does not belong to this application" });
    }

    const fullPath = path.resolve(baseDir, safeName);
    if (!fullPath.startsWith(path.resolve(baseDir)) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: "File not found on server" });
    }

    res.sendFile(fullPath);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/* ── Admin: Update Mentor Application Verification Status ── */
const updateMentorApplicationStatus = async (req, res) => {
  try {
    const { status, reason, message, internalNotes } = req.body || {};
    const validStatuses = [
      "pending",
      "under_review",
      "approved",
      "rejected",
      "more_info_required",
    ];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status value.",
      });
    }

    if (status === "rejected" && !String(reason || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "A rejection reason is required when rejecting an application.",
      });
    }

    if (status === "more_info_required" && !String(message || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Please specify what additional information is required.",
      });
    }

    const application = await MentorApplication.findById(req.params.id);
    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }

    const humanStatus = STATUS_MAP[status];
    application.status = status;
    application.verificationStatus = humanStatus;

    if (internalNotes !== undefined) {
      application.internalNotes = String(internalNotes);
    }

    if (status === "rejected") {
      application.rejectionReason = String(reason).trim();
    } else if (status === "more_info_required") {
      application.moreInfoMessage = String(message).trim();
    } else if (status === "approved") {
      application.rejectionReason = "";
      application.moreInfoMessage = "";
    }

    application.verificationHistory.push({
      action: `status_${status}`,
      status: humanStatus,
      note:
        status === "rejected"
          ? `Rejected: ${application.rejectionReason}`
          : status === "more_info_required"
          ? `More info requested: ${application.moreInfoMessage}`
          : internalNotes || `Status updated to ${humanStatus}`,
      actor: req.user?._id || null,
      actorName: req.user?.name || "Admin",
      timestamp: new Date(),
    });

    await application.save();

    // Update user record carefully
    if (status === "approved") {
      await User.findByIdAndUpdate(application.user, {
        isMentor: true,
        canTeach: true,
        isVerified: true,
        mentorApplicationStatus: "approved",
        $addToSet: { skills_offered: { $each: application.skills || [] } },
      });

      await createNotification({
        userId: application.user,
        title: "Mentor Application Verified!",
        message:
          "Congratulations! Your mentor application has been verified and approved. You can now access the mentor dashboard.",
        type: "Accepted",
        targetRole: "student",
        link: "/mentor",
        button: "Go to Dashboard",
      });
    } else {
      await User.findByIdAndUpdate(application.user, {
        isMentor: false,
        canTeach: false,
        mentorApplicationStatus: status,
      });

      if (status === "rejected") {
        await createNotification({
          userId: application.user,
          title: "Mentor Application Update",
          message: `Your mentor application was rejected. Reason: ${application.rejectionReason}`,
          type: "System",
          targetRole: "student",
          link: "/become-mentor",
          button: "Review Feedback",
        });
      } else if (status === "more_info_required") {
        await createNotification({
          userId: application.user,
          title: "Additional Information Required",
          message: `Admin requested more info for your mentor application: ${application.moreInfoMessage}`,
          type: "System",
          targetRole: "student",
          link: "/become-mentor",
          button: "Update Application",
        });
      }
    }

    const populated = await MentorApplication.findById(application._id).populate(
      "user",
      "name email role profilePicture isMentor mentorApplicationStatus"
    );

    res.status(200).json({
      success: true,
      message: `Application updated to ${humanStatus}`,
      application: populated,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/* ── Admin: Save QR Scan Summary & Cross-Check SkillSync DB ── */
const saveMentorQrScan = async (req, res) => {
  try {
    const { decodedResults = [] } = req.body || {};
    const application = await MentorApplication.findById(req.params.id).populate(
      "user",
      "name email"
    );

    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }

    const cleanResults = Array.isArray(decodedResults)
      ? decodedResults.map((r) => String(r).trim()).filter(Boolean)
      : [];

    // Extract any SkillSync certificate ID (e.g. SS-2026-001245) from scanned QR results or submitted ID
    let extractedCertId = "";
    for (const raw of cleanResults) {
      const m = raw.match(/SS-\d{4}-\d{4,10}/i);
      if (m) {
        extractedCertId = m[0].toUpperCase();
        break;
      }
    }
    if (!extractedCertId && application.certificateDetails?.certificateId) {
      const m = application.certificateDetails.certificateId.match(/SS-\d{4}-\d{4,10}/i);
      if (m) extractedCertId = m[0].toUpperCase();
    }

    let skillSyncLookup = null;
    let matchResult = cleanResults.length > 0 ? "external_or_unmatched" : "no_qr_found";

    if (extractedCertId) {
      const certDoc = await StudentCertificate.findOne({
        certificateId: extractedCertId,
      });

      if (!certDoc) {
        matchResult = "skillsync_invalid_not_found";
        skillSyncLookup = {
          found: false,
          status: "invalid",
          certificateId: extractedCertId,
          message: `Certificate ID ${extractedCertId} does not exist in SkillSync database.`,
          certificate: null,
        };
      } else {
        const applicantName = (application.user?.name || "").trim().toLowerCase();
        const holderName = (certDoc.studentName || "").trim().toLowerCase();
        const nameMatches = Boolean(applicantName && holderName && applicantName === holderName);

        matchResult =
          certDoc.verificationStatus === "revoked"
            ? "skillsync_revoked"
            : nameMatches
            ? "skillsync_valid_match"
            : "skillsync_valid_name_mismatch";

        skillSyncLookup = {
          found: true,
          status: certDoc.verificationStatus,
          certificateId: certDoc.certificateId,
          nameMatches,
          message:
            certDoc.verificationStatus === "revoked"
              ? `Certificate ${certDoc.certificateId} was REVOKED.`
              : nameMatches
              ? `Certificate ${certDoc.certificateId} is VALID and matches applicant ${certDoc.studentName}.`
              : `Certificate ${certDoc.certificateId} is VALID, but holder name (${certDoc.studentName}) differs from applicant (${application.user?.name}).`,
          certificate: certDoc,
        };
      }
    }

    application.qrScanSummary = {
      scannedAt: new Date(),
      scannedBy: req.user?._id || null,
      qrCount: cleanResults.length,
      decodedResults: cleanResults,
      matchedSkillSyncCertId: extractedCertId,
      matchResult,
    };

    application.verificationHistory.push({
      action: "qr_scanned",
      status: application.verificationStatus || STATUS_MAP[application.status] || "Pending",
      note:
        cleanResults.length === 0
          ? "QR scan performed: no QR code detected"
          : `QR scan performed: ${cleanResults.length} QR code(s) found (${matchResult})`,
      actor: req.user?._id || null,
      actorName: req.user?.name || "Admin",
      timestamp: new Date(),
    });

    await application.save();

    res.status(200).json({
      success: true,
      qrScanSummary: application.qrScanSummary,
      skillSyncLookup,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/* ── Admin: Save Practical Assessment / Manual Verification / Internal Notes ── */
const saveMentorAssessment = async (req, res) => {
  try {
    const {
      practicalAssessment,
      manualVerification,
      internalNotes,
    } = req.body || {};

    const application = await MentorApplication.findById(req.params.id);
    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }

    const historyNotes = [];

    if (internalNotes !== undefined) {
      application.internalNotes = String(internalNotes);
      historyNotes.push("Updated internal verification notes");
    }

    if (practicalAssessment) {
      const validResults = ["Not Assessed", "Pass", "Needs Improvement", "Fail"];
      const nextStatus = validResults.includes(practicalAssessment.status)
        ? practicalAssessment.status
        : application.practicalAssessment?.status || "Not Assessed";

      const score =
        practicalAssessment.score !== undefined &&
        practicalAssessment.score !== "" &&
        practicalAssessment.score !== null
          ? Math.min(100, Math.max(0, Number(practicalAssessment.score)))
          : null;

      application.practicalAssessment = {
        status: nextStatus,
        score: Number.isNaN(score) ? null : score,
        notes: String(practicalAssessment.notes || ""),
        assessedBy: req.user?._id || null,
        assessedAt: new Date(),
      };
      historyNotes.push(`Practical assessment: ${nextStatus}`);
    }

    if (manualVerification) {
      application.manualVerification = {
        verified: Boolean(manualVerification.verified),
        notes: String(manualVerification.notes || ""),
        verifiedBy: req.user?._id || null,
        verifiedAt: new Date(),
      };
      historyNotes.push(
        manualVerification.verified
          ? "Manual verification marked checked"
          : "Manual verification notes updated"
      );
    }

    if (historyNotes.length > 0) {
      application.verificationHistory.push({
        action: "assessment_updated",
        status: application.verificationStatus || STATUS_MAP[application.status] || "Pending",
        note: historyNotes.join(" | "),
        actor: req.user?._id || null,
        actorName: req.user?.name || "Admin",
        timestamp: new Date(),
      });
    }

    await application.save();

    const populated = await MentorApplication.findById(application._id).populate(
      "user",
      "name email role profilePicture isMentor mentorApplicationStatus"
    );

    res.status(200).json({
      success: true,
      message: "Verification assessment saved",
      application: populated,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const approveMentorApplication = async (req, res) => {
    try {
        const application = await MentorApplication.findById(req.params.id);

        if (!application) {
            return res.status(404).json({
                success: false,
                message: "Application not found",
            });
        }

        application.status = "approved";
        application.verificationStatus = "Verified";
        application.verificationHistory.push({
            action: "status_approved",
            status: "Verified",
            note: "Approved by admin",
            actor: req.user?._id || null,
            actorName: req.user?.name || "Admin",
            timestamp: new Date(),
        });
        await application.save();

        // IMPORTANT: Do NOT change user.role here.
        // Keep original role (may be "student") so dual-role users
        // still see the choose popup on login.
        // Copy application.skills into user.skills_offered so Browse Skills works.
        await User.findByIdAndUpdate(application.user, {
            isMentor: true,
            mentorApplicationStatus: "approved",
            canTeach: true,
            $addToSet: { skills_offered: { $each: application.skills || [] } },
        });

        // Notify the applicant
        await createNotification({
            userId:     application.user,
            title:      "🎉 Mentor Application Approved!",
            message:    "Congratulations! Your mentor application has been approved. You can now access the mentor dashboard.",
            type:       "Accepted",
            targetRole: "student",
            link:       "/mentor",
            button:     "Go to Dashboard",
        });

        res.json({
            success: true,
            message: "Mentor approved successfully",
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
const approveMentor = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Find the mentor application to get skills
    const application = await MentorApplication.findOne({ user: user._id });
    const appSkills = application?.skills || [];

    // IMPORTANT: Do NOT force role="mentor".
    // Keep original role (may be "student") so dual-role users
    // still see the Choose Account Type popup on login.
    user.isMentor = true;
    user.canTeach = true;
    user.mentorApplicationStatus = "approved";

    // Copy skills from application into user.skills_offered
    if (appSkills.length > 0) {
        const existing = new Set(user.skills_offered.map(s => s.toLowerCase()));
        for (const s of appSkills) {
            if (!existing.has(s.toLowerCase())) {
                user.skills_offered.push(s);
            }
        }
    }

    await user.save();

    // Update application status too
    if (application) {
      application.status = "approved";
      application.verificationStatus = "Verified";
      application.verificationHistory.push({
        action: "status_approved",
        status: "Verified",
        note: "Approved by admin",
        actor: req.user?._id || null,
        actorName: req.user?.name || "Admin",
        timestamp: new Date(),
      });
      await application.save();
    }

    // Notify the applicant
    await createNotification({
        userId:     user._id,
        title:      "🎉 Mentor Application Approved!",
        message:    "Congratulations! Your mentor application has been approved. You can now access the mentor dashboard.",
        type:       "Accepted",
        targetRole: "student",
        link:       "/mentor",
        button:     "Go to Dashboard",
    });

    res.status(200).json({
      success: true,
      message: "Mentor approved successfully",
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

const rejectMentor = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }
    const reason = String(req.body?.reason || "").trim();
    user.isMentor = false;
    user.canTeach = false;
    user.mentorApplicationStatus = "rejected";
    await user.save();

    await MentorApplication.findOneAndUpdate(
      { user: user._id },
      {
        status: "rejected",
        verificationStatus: "Rejected",
        ...(reason ? { rejectionReason: reason } : {}),
        $push: {
          verificationHistory: {
            action: "status_rejected",
            status: "Rejected",
            note: reason ? `Rejected: ${reason}` : "Rejected by admin",
            actor: req.user?._id || null,
            actorName: req.user?.name || "Admin",
            timestamp: new Date(),
          },
        },
      }
    );

    // Notify the applicant
    await createNotification({
        userId:     user._id,
        title:      "Mentor Application Update",
        message:    "Unfortunately, your mentor application was not approved at this time. You may apply again after improving your profile.",
        type:       "System",
        targetRole: "student",
        link:       "/become-mentor",
        button:     "View Details",
    });

    res.status(200).json({
      success: true,
      message: "Mentor rejected",
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};
const revokeMentor = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    user.isMentor = false;
    user.canTeach = false;
    user.mentorApplicationStatus = "pending";

    await user.save();

    await MentorApplication.findOneAndUpdate(
      { user: user._id },
      {
        status: "pending",
        verificationStatus: "Pending",
        $push: {
          verificationHistory: {
            action: "status_revoked",
            status: "Pending",
            note: "Mentor verification revoked by admin",
            actor: req.user?._id || null,
            actorName: req.user?.name || "Admin",
            timestamp: new Date(),
          },
        },
      }
    );

    // Notify the user
    await createNotification({
        userId:     user._id,
        title:      "Mentor Status Revoked",
        message:    "Your mentor status has been revoked by the admin. Your account has been returned to student status.",
        type:       "System",
        targetRole: "student",
        link:       "/become-mentor",
        button:     "Re-apply",
    });

    res.status(200).json({
      success: true,
      message: "Mentor revoked successfully",
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

const Request = require("../models/Request");

/* ── GET all mentorship requests (admin monitoring) ── */
const getAllRequests = async (req, res) => {
    try {
        const requests = await Request.find()
            .populate("student", "name email profilePicture")
            .populate("mentor",  "name email profilePicture")
            .sort({ createdAt: -1 });

        res.json({ success: true, requests });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/* ── DELETE a request (admin action) ── */
const deleteRequest = async (req, res) => {
    try {
        await Request.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: "Request deleted" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = {
    getDashboardStats, getAllUsers, deleteUser, getMembershipStats, getReportsStats,
    approveMentorApplication, approveMentor, rejectMentor, getMentorApplications, revokeMentor,
    streamMentorApplicationFile, updateMentorApplicationStatus, saveMentorQrScan, saveMentorAssessment,
    getAllRequests, deleteRequest,
}