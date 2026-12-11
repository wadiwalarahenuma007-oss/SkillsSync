const StudentCertificate = require("../models/StudentCertificate");
const CourseProgress = require("../models/CourseProgress");
const Request = require("../models/Request");
const User = require("../models/user");
const { createNotification } = require("./notificationController");
const {
  UNLOCK_THRESHOLD,
  normalizeCourseKey,
  ensureCertificateForProgress,
  syncStudentCourseProgress,
} = require("../utils/certificateService");

/**
 * GET /api/certificates/my-progress
 * Syncs student's trusted DB records and returns per-course progress + lock/unlock state.
 */
const getMyCourseProgress = async (req, res) => {
  try {
    const synced = await syncStudentCourseProgress(req.user._id);

    const courses = synced.map(({ progress, certificate }) => {
      const pct = progress.progressPercentage || 0;
      const unlocked = pct >= UNLOCK_THRESHOLD && !!certificate;
      const remaining = Math.max(0, UNLOCK_THRESHOLD - pct);

      return {
        _id: progress._id,
        courseId: progress.courseId,
        courseKey: progress.courseKey,
        courseName: progress.courseName,
        courseCategory: progress.courseCategory,
        instructorId: progress.instructor,
        instructorName: progress.instructorName,
        instructorDesignation: progress.instructorDesignation,
        totalSessions: progress.totalSessions,
        completedSessions: progress.completedSessions,
        passedTests: progress.passedTests,
        progressPercentage: pct,
        unlockThreshold: UNLOCK_THRESHOLD,
        remainingPercentage: remaining,
        unlocked,
        lockMessage: unlocked
          ? "Certificate unlocked!"
          : "Complete 80% of this course to unlock your certificate.",
        enrolledAt: progress.enrolledAt,
        lastActivityAt: progress.lastActivityAt,
        certificate: certificate
          ? {
              _id: certificate._id,
              certificateId: certificate.certificateId,
              studentName: certificate.studentName,
              courseName: certificate.courseName,
              courseCategory: certificate.courseCategory,
              instructorName: certificate.instructorName,
              instructorDesignation: certificate.instructorDesignation,
              completionPercentageAtIssue: certificate.completionPercentageAtIssue,
              issueDate: certificate.issueDate,
              verificationStatus: certificate.verificationStatus,
              verificationUrl: certificate.verificationUrl,
              qrPayload: certificate.qrPayload,
              revocationReason: certificate.revocationReason,
              revokedAt: certificate.revokedAt,
            }
          : null,
      };
    });

    res.status(200).json({
      success: true,
      unlockThreshold: UNLOCK_THRESHOLD,
      courses,
    });
  } catch (error) {
    console.error("getMyCourseProgress error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/certificates/mine
 * Returns all earned certificates for the logged-in student ONLY.
 */
const getMyCertificates = async (req, res) => {
  try {
    await syncStudentCourseProgress(req.user._id);

    const certificates = await StudentCertificate.find({
      studentId: req.user._id,
    }).sort({ issueDate: -1 });

    res.status(200).json({
      success: true,
      certificates,
    });
  } catch (error) {
    console.error("getMyCertificates error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/certificates/mine/:certificateId
 * Ownership-checked single certificate fetch for logged-in student.
 */
const getMyCertificateById = async (req, res) => {
  try {
    const cert = await StudentCertificate.findOne({
      certificateId: String(req.params.certificateId || "").trim().toUpperCase(),
    });

    if (!cert) {
      return res.status(404).json({
        success: false,
        message: "Certificate not found",
      });
    }

    if (String(cert.studentId) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access another student's certificate.",
      });
    }

    res.status(200).json({
      success: true,
      certificate: cert,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/certificates/generate
 * Validates eligibility strictly against server-side CourseProgress (>= 80%).
 * Rejects any client-supplied progress values or attempts below 80%.
 */
const generateCertificate = async (req, res) => {
  try {
    const { courseName, courseKey: rawKey } = req.body || {};

    if (!courseName && !rawKey) {
      return res.status(400).json({
        success: false,
        message: "courseName or courseKey is required",
      });
    }

    const targetKey = normalizeCourseKey(rawKey || courseName);
    const synced = await syncStudentCourseProgress(req.user._id);
    const match = synced.find((item) => item.progress.courseKey === targetKey);

    if (!match) {
      return res.status(403).json({
        success: false,
        unlocked: false,
        currentProgress: 0,
        remainingPercentage: UNLOCK_THRESHOLD,
        message: "Complete 80% of this course to unlock your certificate.",
      });
    }

    const currentProgress = match.progress.progressPercentage || 0;
    if (currentProgress < UNLOCK_THRESHOLD) {
      return res.status(403).json({
        success: false,
        unlocked: false,
        currentProgress,
        remainingPercentage: UNLOCK_THRESHOLD - currentProgress,
        message: "Complete 80% of this course to unlock your certificate.",
      });
    }

    const certificate =
      match.certificate || (await ensureCertificateForProgress(match.progress));

    res.status(200).json({
      success: true,
      unlocked: true,
      message: "Certificate ready",
      certificate,
    });
  } catch (error) {
    console.error("generateCertificate error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PUT /api/certificates/progress
 * Students are forbidden from manually mutating their own progress.
 */
const rejectStudentProgressTampering = (req, res) => {
  return res.status(403).json({
    success: false,
    message:
      "Students cannot manually modify course progress. Progress is updated automatically from verified sessions and assessments.",
  });
};

/**
 * GET /api/certificates/verify/:certificateId
 * PUBLIC verification endpoint — retrieves real DB status without exposing private student data.
 */
const verifyCertificatePublic = async (req, res) => {
  try {
    const rawId = String(req.params.certificateId || "").trim();
    if (!rawId) {
      return res.status(400).json({
        success: false,
        status: "invalid",
        valid: false,
        message: "Certificate ID is required.",
      });
    }

    const cert = await StudentCertificate.findOne({
      certificateId: rawId.toUpperCase(),
    }).select(
      "certificateId studentName courseName courseCategory instructorName instructorDesignation issueDate verificationStatus verificationUrl revokedAt revocationReason"
    );

    if (!cert) {
      return res.status(404).json({
        success: true,
        status: "invalid",
        valid: false,
        message: "No valid certificate found for this Certificate ID.",
        certificate: null,
      });
    }

    const isRevoked = cert.verificationStatus === "revoked";

    return res.status(200).json({
      success: true,
      status: isRevoked ? "revoked" : "valid",
      valid: !isRevoked,
      message: isRevoked
        ? "This certificate has been revoked by SkillSync."
        : "This certificate is authentic and verified by SkillSync.",
      certificate: {
        certificateId: cert.certificateId,
        studentName: cert.studentName,
        courseName: cert.courseName,
        courseCategory: cert.courseCategory,
        instructorName: cert.instructorName,
        instructorDesignation: cert.instructorDesignation,
        issueDate: cert.issueDate,
        verificationStatus: cert.verificationStatus,
        verificationUrl: cert.verificationUrl,
        ...(isRevoked ? { revokedAt: cert.revokedAt } : {}),
      },
    });
  } catch (error) {
    console.error("verifyCertificatePublic error:", error);
    res.status(500).json({ success: false, message: "Verification lookup failed" });
  }
};

/**
 * ADMIN: GET /api/admin/certificates
 * List, search, and filter all student certificates.
 */
const getAdminCertificates = async (req, res) => {
  try {
    const { search, course, status, dateFrom, dateTo } = req.query;
    const query = {};

    if (search && search.trim()) {
      const q = search.trim();
      query.$or = [
        { certificateId: { $regex: q, $options: "i" } },
        { studentName: { $regex: q, $options: "i" } },
        { courseName: { $regex: q, $options: "i" } },
      ];
    }

    if (course && course !== "all") {
      query.courseName = course;
    }

    if (status && status !== "all") {
      query.verificationStatus = status;
    }

    if (dateFrom || dateTo) {
      query.issueDate = {};
      if (dateFrom) query.issueDate.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        query.issueDate.$lte = end;
      }
    }

    const [certificates, distinctCourses, totalCount, validCount, revokedCount] =
      await Promise.all([
        StudentCertificate.find(query)
          .populate("studentId", "name email")
          .populate("instructorId", "name email")
          .sort({ issueDate: -1 }),
        StudentCertificate.distinct("courseName"),
        StudentCertificate.countDocuments(),
        StudentCertificate.countDocuments({ verificationStatus: "valid" }),
        StudentCertificate.countDocuments({ verificationStatus: "revoked" }),
      ]);

    res.status(200).json({
      success: true,
      certificates,
      courses: distinctCourses.sort(),
      stats: {
        total: totalCount,
        valid: validCount,
        revoked: revokedCount,
      },
    });
  } catch (error) {
    console.error("getAdminCertificates error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * ADMIN: GET /api/admin/certificates/verify-lookup/:certificateId
 * Lookup a SkillSync certificate ID from admin dashboard or mentor QR scan.
 */
const adminVerifyCertificateLookup = async (req, res) => {
  try {
    const rawId = String(req.params.certificateId || "").trim().toUpperCase();
    if (!rawId) {
      return res.status(400).json({
        success: false,
        status: "invalid",
        message: "Certificate ID is required",
      });
    }

    const cert = await StudentCertificate.findOne({ certificateId: rawId })
      .populate("studentId", "name email")
      .populate("instructorId", "name email");

    if (!cert) {
      return res.status(200).json({
        success: true,
        found: false,
        status: "invalid",
        message: `Certificate ID "${rawId}" was not found in the SkillSync database.`,
        certificate: null,
      });
    }

    const status = cert.verificationStatus === "revoked" ? "revoked" : "valid";
    return res.status(200).json({
      success: true,
      found: true,
      status,
      message:
        status === "valid"
          ? "Certificate found in SkillSync database and is currently VALID."
          : "Certificate found in SkillSync database, but it has been REVOKED.",
      certificate: cert,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * ADMIN: PUT /api/admin/certificates/:certificateId/verify
 * Logs an explicit admin verification check in auditLog.
 */
const adminMarkCertificateVerified = async (req, res) => {
  try {
    const rawId = String(req.params.certificateId || "").trim().toUpperCase();
    const cert = await StudentCertificate.findOne({ certificateId: rawId });

    if (!cert) {
      return res.status(404).json({
        success: false,
        message: "Certificate not found",
      });
    }

    cert.auditLog.push({
      action: "verified_by_admin",
      actorId: req.user._id,
      actorName: req.user.name || "Admin",
      reason: req.body?.note || "Verified by admin in Certificate Management",
      timestamp: new Date(),
    });
    await cert.save();

    res.status(200).json({
      success: true,
      message:
        cert.verificationStatus === "valid"
          ? "Certificate confirmed valid and audit log recorded."
          : "Certificate is currently revoked; verification check recorded.",
      certificate: cert,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * ADMIN: PUT /api/admin/certificates/:certificateId/revoke
 * Revokes a certificate with a mandatory reason and notifies the student.
 */
const adminRevokeCertificate = async (req, res) => {
  try {
    const rawId = String(req.params.certificateId || "").trim().toUpperCase();
    const reason = String(req.body?.reason || "").trim();

    if (!reason) {
      return res.status(400).json({
        success: false,
        message: "A revocation reason is required.",
      });
    }

    const cert = await StudentCertificate.findOne({ certificateId: rawId });
    if (!cert) {
      return res.status(404).json({
        success: false,
        message: "Certificate not found",
      });
    }

    if (cert.verificationStatus === "revoked") {
      return res.status(400).json({
        success: false,
        message: "Certificate is already revoked.",
      });
    }

    const now = new Date();
    cert.verificationStatus = "revoked";
    cert.revokedAt = now;
    cert.revokedBy = req.user._id;
    cert.revocationReason = reason;
    cert.auditLog.push({
      action: "revoked",
      actorId: req.user._id,
      actorName: req.user.name || "Admin",
      reason,
      timestamp: now,
    });
    await cert.save();

    await createNotification({
      userId: cert.studentId,
      title: "Certificate Revoked",
      message: `Your certificate ${cert.certificateId} for ${cert.courseName} was revoked. Reason: ${reason}`,
      type: "System",
      targetRole: "student",
      link: "/progress",
      button: "View Details",
    });

    res.status(200).json({
      success: true,
      message: "Certificate revoked successfully",
      certificate: cert,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * MENTOR (Approved only): PUT /api/mentor/students/:studentId/progress
 * Allows an approved mentor to update trusted milestone progress for an enrolled student.
 */
const mentorUpdateStudentProgress = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { courseName, progressPercentage } = req.body || {};

    if (!courseName || progressPercentage === undefined) {
      return res.status(400).json({
        success: false,
        message: "courseName and progressPercentage are required.",
      });
    }

    const pct = Number(progressPercentage);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      return res.status(400).json({
        success: false,
        message: "progressPercentage must be a number between 0 and 100.",
      });
    }

    // Verify this mentor actually has an accepted/completed relationship with this student
    const hasMentorship = await Request.exists({
      student: studentId,
      mentor: req.user._id,
      status: { $in: ["accepted", "completed"] },
    });

    if (!hasMentorship) {
      return res.status(403).json({
        success: false,
        message: "You can only update progress for your own accepted students.",
      });
    }

    const courseKey = normalizeCourseKey(courseName);
    await CourseProgress.findOneAndUpdate(
      { student: studentId, courseKey },
      {
        $set: {
          courseName: courseName.trim(),
          instructor: req.user._id,
          instructorName: req.user.name,
          mentorAwardedProgress: Math.round(pct),
          lastActivityAt: new Date(),
        },
        $setOnInsert: {
          enrolledAt: new Date(),
        },
      },
      { new: true, upsert: true }
    );

    const synced = await syncStudentCourseProgress(studentId);
    const updated = synced.find((item) => item.progress.courseKey === courseKey);

    res.status(200).json({
      success: true,
      message: "Student course progress updated",
      progress: updated?.progress || null,
      certificate: updated?.certificate || null,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getMyCourseProgress,
  getMyCertificates,
  getMyCertificateById,
  generateCertificate,
  rejectStudentProgressTampering,
  verifyCertificatePublic,
  getAdminCertificates,
  adminVerifyCertificateLookup,
  adminMarkCertificateVerified,
  adminRevokeCertificate,
  mentorUpdateStudentProgress,
};
