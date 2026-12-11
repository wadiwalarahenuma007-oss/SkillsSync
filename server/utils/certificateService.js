const Counter = require("../models/Counter");
const CourseProgress = require("../models/CourseProgress");
const StudentCertificate = require("../models/StudentCertificate");
const Request = require("../models/Request");
const Session = require("../models/Session");
const Test = require("../models/Test");
const TestAttempt = require("../models/TestAttempt");
const Skill = require("../models/skill");
const User = require("../models/user");
const { createNotification } = require("../controllers/notificationController");

const UNLOCK_THRESHOLD = 80;

const normalizeCourseKey = (name = "") =>
  String(name).trim().toLowerCase().replace(/\s+/g, " ");

const normSkillCompact = (s = "") =>
  String(s).toLowerCase().replace(/[\s.\-\/\\]+/g, "");

const skillsMatch = (a, b) => {
  const na = normSkillCompact(a);
  const nb = normSkillCompact(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.startsWith(nb) || nb.startsWith(na)) return true;
  if (na.includes(nb) || nb.includes(na)) return true;
  return false;
};

/**
 * Generates a unique SkillSync certificate ID in SS-YYYY-NNNNNN format
 * using an atomic MongoDB counter.
 */
async function generateUniqueCertificateId(date = new Date()) {
  const year = date.getFullYear();
  const counterKey = `student_cert_${year}`;

  for (let attempt = 0; attempt < 10; attempt++) {
    const counter = await Counter.findByIdAndUpdate(
      counterKey,
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    const seqStr = String(counter.seq).padStart(6, "0");
    const candidate = `SS-${year}-${seqStr}`;

    const exists = await StudentCertificate.exists({ certificateId: candidate });
    if (!exists) {
      return candidate;
    }
  }

  // Fallback with high-entropy numeric suffix if counter collides with pre-existing manual IDs
  const fallbackSeq = String(Date.now() % 1000000).padStart(6, "0");
  return `SS-${year}-${fallbackSeq}`;
}

function buildVerificationUrl(certificateId) {
  const baseUrl = (
    process.env.PUBLIC_VERIFY_BASE_URL ||
    process.env.FRONTEND_URL ||
    "https://skillsync.in"
  ).replace(/\/+$/, "");
  return `${baseUrl}/verify/${certificateId}`;
}

/**
 * Idempotently issues a StudentCertificate when trusted CourseProgress >= 80%.
 * Never allows issuance below 80%.
 */
async function ensureCertificateForProgress(progressDoc) {
  if (!progressDoc || progressDoc.progressPercentage < UNLOCK_THRESHOLD) {
    return null;
  }

  const studentId = progressDoc.student._id || progressDoc.student;
  const courseKey = progressDoc.courseKey || normalizeCourseKey(progressDoc.courseName);

  // Return existing certificate immediately (idempotent)
  const existing = await StudentCertificate.findOne({ studentId, courseKey });
  if (existing) {
    return existing;
  }

  const student = await User.findById(studentId).select("name email");
  if (!student) return null;

  let instructorName = progressDoc.instructorName || "SkillSync Instructor";
  let instructorId = progressDoc.instructor || null;
  if (instructorId && (!progressDoc.instructorName || progressDoc.instructorName === "SkillSync Instructor")) {
    const instructorUser = await User.findById(instructorId).select("name");
    if (instructorUser?.name) {
      instructorName = instructorUser.name;
    }
  }

  const issueDate = new Date();
  const certificateId = await generateUniqueCertificateId(issueDate);
  const verificationUrl = buildVerificationUrl(certificateId);

  try {
    const cert = await StudentCertificate.create({
      certificateId,
      studentId,
      studentName: student.name,
      courseId: progressDoc.courseId || null,
      courseKey,
      courseName: progressDoc.courseName,
      courseCategory: progressDoc.courseCategory || "",
      instructorId,
      instructorName,
      instructorDesignation: progressDoc.instructorDesignation || "Course Instructor",
      completionPercentageAtIssue: Math.min(
        100,
        Math.max(UNLOCK_THRESHOLD, Math.round(progressDoc.progressPercentage))
      ),
      issueDate,
      verificationStatus: "valid",
      verificationUrl,
      qrPayload: verificationUrl,
      auditLog: [
        {
          action: "issued",
          actorId: null,
          actorName: "SkillSync Auto-Issuer",
          reason: `Unlocked at ${Math.round(progressDoc.progressPercentage)}% course completion`,
          timestamp: issueDate,
        },
      ],
    });

    await createNotification({
      userId: studentId,
      title: "Certificate Unlocked!",
      message: `Congratulations! Your certificate for ${progressDoc.courseName} (${cert.certificateId}) is now ready.`,
      type: "System",
      targetRole: "student",
      link: "/progress",
      button: "View Certificate",
    });

    return cert;
  } catch (err) {
    // Handle concurrent duplicate-key race gracefully
    if (err?.code === 11000) {
      return await StudentCertificate.findOne({ studentId, courseKey });
    }
    throw err;
  }
}

/**
 * Recomputes and persists CourseProgress for a student from trusted DB records:
 * - Accepted/Completed mentorship Requests
 * - Sessions (completed sessions count toward progress)
 * - Passed TestAttempts matching the skill/course
 * - Existing mentorAwardedProgress on CourseProgress
 * Automatically unlocks & issues a certificate if >= 80%.
 */
async function syncStudentCourseProgress(studentId) {
  const [requests, sessions, passedAttempts, existingProgressDocs, activeSkills] =
    await Promise.all([
      Request.find({
        student: studentId,
        status: { $in: ["accepted", "completed"] },
      })
        .populate("mentor", "name")
        .sort({ updatedAt: -1 }),
      Session.find({ student: studentId })
        .populate("mentor", "name")
        .sort({ createdAt: -1 }),
      TestAttempt.find({ student: studentId, passed: true }).populate(
        "test",
        "skill title"
      ),
      CourseProgress.find({ student: studentId }),
      Skill.find({ isActive: true }).select("_id name category"),
    ]);

  // Collect all known course buckets for this student
  const courseMap = new Map();

  const ensureBucket = (rawName, instructorDoc = null, enrolledAt = null) => {
    const cleanName = String(rawName || "General Mentorship").trim();
    const key = normalizeCourseKey(cleanName);
    if (!key) return null;

    if (!courseMap.has(key)) {
      const matchedSkill = activeSkills.find((sk) =>
        skillsMatch(sk.name, cleanName)
      );
      courseMap.set(key, {
        courseKey: key,
        courseName: matchedSkill?.name || cleanName,
        courseId: matchedSkill?._id || null,
        courseCategory: matchedSkill?.category || "",
        instructor: instructorDoc?._id || null,
        instructorName: instructorDoc?.name || "SkillSync Instructor",
        totalSessions: 0,
        completedSessions: 0,
        passedTestIds: new Set(),
        mentorAwardedProgress: 0,
        enrolledAt: enrolledAt || new Date(),
        lastActivityAt: enrolledAt || new Date(),
      });
    } else if (instructorDoc?._id && !courseMap.get(key).instructor) {
      const b = courseMap.get(key);
      b.instructor = instructorDoc._id;
      b.instructorName = instructorDoc.name || b.instructorName;
    }
    return courseMap.get(key);
  };

  for (const existing of existingProgressDocs) {
    const b = ensureBucket(
      existing.courseName,
      existing.instructor
        ? { _id: existing.instructor, name: existing.instructorName }
        : null,
      existing.enrolledAt
    );
    if (b) {
      b.mentorAwardedProgress = existing.mentorAwardedProgress || 0;
      if (existing.instructorDesignation) {
        b.instructorDesignation = existing.instructorDesignation;
      }
      if (existing.courseId && !b.courseId) b.courseId = existing.courseId;
      if (existing.courseCategory && !b.courseCategory) {
        b.courseCategory = existing.courseCategory;
      }
    }
  }

  for (const reqDoc of requests) {
    if (!reqDoc.skill) continue;
    const b = ensureBucket(reqDoc.skill, reqDoc.mentor, reqDoc.createdAt);
    if (b && reqDoc.updatedAt > b.lastActivityAt) {
      b.lastActivityAt = reqDoc.updatedAt;
    }
  }

  for (const sess of sessions) {
    const skillName = sess.skill || sess.title || "General Mentorship";
    const b = ensureBucket(skillName, sess.mentor, sess.createdAt);
    if (!b) continue;
    if (sess.status !== "cancelled") {
      b.totalSessions += 1;
    }
    if (sess.status === "completed") {
      b.completedSessions += 1;
    }
    if (sess.updatedAt && sess.updatedAt > b.lastActivityAt) {
      b.lastActivityAt = sess.updatedAt;
    }
  }

  // Match passed tests to courses (or create course entry if passed a skill test)
  for (const attempt of passedAttempts) {
    const testSkill = attempt.test?.skill;
    if (!testSkill) continue;

    let matchedAny = false;
    for (const bucket of courseMap.values()) {
      if (skillsMatch(bucket.courseName, testSkill)) {
        bucket.passedTestIds.add(String(attempt.test._id));
        matchedAny = true;
      }
    }
    if (!matchedAny) {
      const b = ensureBucket(testSkill, null, attempt.completedAt || attempt.createdAt);
      if (b) {
        b.passedTestIds.add(String(attempt.test._id));
      }
    }
  }

  const results = [];
  for (const bucket of courseMap.values()) {
    const passedTests = bucket.passedTestIds.size;
    // Server-side deterministic progress calculation:
    // Each completed session = 20%, each passed skill test = 20%, or trusted mentor-awarded progress
    const computedFromActivity = Math.min(
      100,
      bucket.completedSessions * 20 + passedTests * 20
    );
    const progressPercentage = Math.min(
      100,
      Math.max(computedFromActivity, bucket.mentorAwardedProgress || 0)
    );

    const progressDoc = await CourseProgress.findOneAndUpdate(
      { student: studentId, courseKey: bucket.courseKey },
      {
        $set: {
          courseName: bucket.courseName,
          courseId: bucket.courseId,
          courseCategory: bucket.courseCategory,
          instructor: bucket.instructor,
          instructorName: bucket.instructorName,
          instructorDesignation: bucket.instructorDesignation || "Course Instructor",
          totalSessions: bucket.totalSessions,
          completedSessions: bucket.completedSessions,
          passedTests,
          mentorAwardedProgress: bucket.mentorAwardedProgress,
          progressPercentage,
          lastActivityAt: bucket.lastActivityAt,
        },
        $setOnInsert: {
          enrolledAt: bucket.enrolledAt,
        },
      },
      { new: true, upsert: true }
    );

    let certificate = await StudentCertificate.findOne({
      studentId,
      courseKey: bucket.courseKey,
    });

    if (!certificate && progressDoc.progressPercentage >= UNLOCK_THRESHOLD) {
      certificate = await ensureCertificateForProgress(progressDoc);
    }

    results.push({ progress: progressDoc, certificate });
  }

  return results;
}

module.exports = {
  UNLOCK_THRESHOLD,
  normalizeCourseKey,
  skillsMatch,
  generateUniqueCertificateId,
  buildVerificationUrl,
  ensureCertificateForProgress,
  syncStudentCourseProgress,
};
