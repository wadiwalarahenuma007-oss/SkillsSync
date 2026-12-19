require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const fs = require("fs");
const path = require("path");
const dns = require("dns");
const mongoose = require("mongoose");
const { EJSON } = require("bson");

const User = require("../models/user");
const CompanyProfile = require("../models/CompanyProfile");
const Job = require("../models/Job");
const Resume = require("../models/Resume");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const SavedJob = require("../models/SavedJob");
const CareerTip = require("../models/CareerTip");
const Testimonial = require("../models/Testimonial");
const StudentEducation = require("../models/StudentEducation");
const StudentExperience = require("../models/StudentExperience");
const StudentProject = require("../models/StudentProject");
const ExternalCertificate = require("../models/ExternalCertificate");
const StudentCertificate = require("../models/StudentCertificate");
const Notification = require("../models/Notification");

const {
  UPLOADS_ROOT,
  RESUMES_DIR,
  COMPANY_ASSETS_DIR,
  ensureDir,
  parseSkillsList,
} = require("../utils/placementHelpers");

const DEFAULT_BACKUP_ROOT = "D:\\Integration_Backups\\2026-12-15_pre_integration\\databases";
const DEFAULT_SOURCE_UPLOADS = "d:\\XAMPP\\htdocs\\CareerConnect\\server\\uploads";
const LEGACY_ADMIN_EMAILS = new Set(["admin@careerconnect.com", "admin@careerconnect.local"]);

function normalizeBrandText(value) {
  if (typeof value !== "string") return value;
  return value.replace(/Career\s*Connect/gi, "SkillSync");
}

function readEjson(dir, collectionName) {
  const filePath = path.join(dir, `${collectionName}.ejson.json`);
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, "utf8");
  return EJSON.parse(raw);
}

function verifyPhase0Backups(backupRoot) {
  const ccDir = path.join(backupRoot, "careerconnect_local");
  const ssDir = path.join(backupRoot, "skillsync_atlas");

  const checks = [];
  for (const [label, dir] of [
    ["careerconnect_local", ccDir],
    ["skillsync_atlas", ssDir],
  ]) {
    const manifestPath = path.join(dir, "_manifest.json");
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Missing manifest: ${manifestPath}`);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const entries = manifest.collections || [];
    const verifiedCount = entries.filter((c) => c.verified).length;
    if (verifiedCount !== entries.length || entries.length === 0) {
      throw new Error(`Manifest ${label} verification incomplete: ${verifiedCount}/${entries.length}`);
    }
    for (const c of entries) {
      const f = path.join(dir, `${c.collection}.ejson.json`);
      if (!fs.existsSync(f)) {
        throw new Error(`Missing backup collection file: ${f}`);
      }
      const parsed = readEjson(dir, c.collection);
      if (parsed.length !== c.count) {
        throw new Error(`Backup count mismatch in ${label}.${c.collection}: expected ${c.count}, got ${parsed.length}`);
      }
    }
    checks.push({
      label,
      database: manifest.database,
      exportedAt: manifest.exportedAt,
      collections: entries.length,
      totalDocuments: entries.reduce((sum, c) => sum + c.count, 0),
      verified: true,
    });
  }
  return { ccDir, ssDir, checks };
}

function mapNotificationType(rawType) {
  const t = String(rawType || "").toLowerCase();
  if (t === "interview" || t === "interviews") return "Interviews";
  if (t === "application" || t === "applications") return "Applications";
  if (t === "request" || t === "requests") return "Requests";
  if (t === "accepted") return "Accepted";
  if (t === "message" || t === "messages") return "Messages";
  if (t === "session" || t === "sessions") return "Sessions";
  if (t === "achievement" || t === "achievements") return "Achievements";
  return "System";
}

function mapNotificationLink(rawLink, targetRole) {
  const l = String(rawLink || "").trim();
  if (l) return l;
  if (targetRole === "company") return "/company/applications";
  return "/applications";
}

function resolveSourceUploadFile(sourceUploadsRoot, rawPathOrFilename, defaultFolder) {
  const raw = String(rawPathOrFilename || "").replace(/\\/g, "/").trim();
  if (!raw) return null;
  const cleaned = raw.replace(/^(\.\.\/)+/, "").replace(/^uploads\//i, "");
  const fileName = path.basename(cleaned);
  const candidates = [
    path.join(sourceUploadsRoot, cleaned),
    path.join(sourceUploadsRoot, defaultFolder, fileName),
    path.join(sourceUploadsRoot, defaultFolder.toLowerCase(), fileName),
  ];
  for (const cand of candidates) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
      return { sourcePath: cand, fileName };
    }
  }
  return { sourcePath: null, fileName };
}

async function collectTargetCounts() {
  const [
    users,
    companyprofiles,
    jobs,
    resumes,
    applications,
    interviews,
    savedjobs,
    careertips,
    testimonials,
    studenteducations,
    studentexperiences,
    studentprojects,
    externalcertificates,
    studentcertificates,
    notifications,
  ] = await Promise.all([
    User.countDocuments(),
    CompanyProfile.countDocuments(),
    Job.countDocuments(),
    Resume.countDocuments(),
    Application.countDocuments(),
    Interview.countDocuments(),
    SavedJob.countDocuments(),
    CareerTip.countDocuments(),
    Testimonial.countDocuments(),
    StudentEducation.countDocuments(),
    StudentExperience.countDocuments(),
    StudentProject.countDocuments(),
    ExternalCertificate.countDocuments(),
    StudentCertificate.countDocuments(),
    Notification.countDocuments(),
  ]);

  return {
    users,
    companyprofiles,
    jobs,
    resumes,
    applications,
    interviews,
    savedjobs,
    careertips,
    testimonials,
    studenteducations,
    studentexperiences,
    studentprojects,
    externalcertificates,
    studentcertificates,
    notifications,
  };
}

function bumpCounter(section, key) {
  section[key] = (section[key] || 0) + 1;
}

async function validateAndPrepare(Model, rawDoc) {
  try {
    const instance = new Model(rawDoc);
    await instance.validate();
    const obj = instance.toObject();
    if (rawDoc.createdAt) obj.createdAt = rawDoc.createdAt;
    if (rawDoc.updatedAt) obj.updatedAt = rawDoc.updatedAt;
    return { ok: true, doc: obj };
  } catch (err) {
    return { ok: false, error: err };
  }
}

async function runMigration({
  execute = false,
  backupRoot = DEFAULT_BACKUP_ROOT,
  sourceUploadsRoot = DEFAULT_SOURCE_UPLOADS,
  targetUploadsRoot = UPLOADS_ROOT,
  mongoUri = process.env.MONGO_URI,
  reuseExistingConnection = false,
  reportDir = path.join(__dirname, "migration-reports"),
} = {}) {
  const { ccDir, checks } = verifyPhase0Backups(backupRoot);

  let openedConnection = false;
  if (!reuseExistingConnection || mongoose.connection.readyState !== 1) {
    if (!mongoUri) {
      throw new Error("MONGO_URI is required.");
    }
    if (String(mongoUri).startsWith("mongodb+srv://")) {
      try {
        dns.setServers(["8.8.8.8", "1.1.1.1"]);
      } catch (_) {}
    }
    await mongoose.connect(mongoUri, {
      family: 4,
      serverSelectionTimeoutMS: 15000,
    });
    openedConnection = true;
  }

  try {
    const dbName = mongoose.connection.db.databaseName;
    const beforeCounts = await collectTargetCounts();

    const targetResumesDir = path.join(targetUploadsRoot, "resumes");
    const targetCompanyAssetsDir = path.join(targetUploadsRoot, "company-assets");
    if (execute) {
      ensureDir(targetUploadsRoot);
      ensureDir(targetResumesDir);
      ensureDir(targetCompanyAssetsDir);
    }

    const sourceCollections = [
      "users",
      "companyprofiles",
      "jobs",
      "resumes",
      "applications",
      "interviews",
      "savedjobs",
      "careertips",
      "testimonials",
      "studenteducations",
      "studentexperiences",
      "studentprojects",
      "studentcertificates",
      "notifications",
    ];

    const src = {};
    const sourceCounts = {};
    for (const c of sourceCollections) {
      src[c] = readEjson(ccDir, c);
      sourceCounts[c] = src[c].length;
    }

    const report = {
      mode: execute ? "EXECUTE" : "DRY_RUN",
      database: dbName,
      timestamp: new Date().toISOString(),
      backupVerification: checks,
      sourceCounts,
      targetCountsBefore: beforeCounts,
      userMappings: [],
      idMaps: { users: 0, companyProfiles: 0, jobs: 0, resumes: 0, applications: 0 },
      operations: {
        users: { inserted: 0, merged: 0, skipped: 0, failed: 0 },
        companyprofiles: { inserted: 0, skipped: 0, failed: 0 },
        jobs: { inserted: 0, skipped: 0, failed: 0 },
        resumes: { inserted: 0, skipped: 0, failed: 0 },
        applications: { inserted: 0, skipped: 0, failed: 0 },
        interviews: { inserted: 0, skipped: 0, failed: 0 },
        savedjobs: { inserted: 0, skipped: 0, failed: 0 },
        careertips: { inserted: 0, skipped: 0, failed: 0 },
        testimonials: { inserted: 0, skipped: 0, failed: 0 },
        studenteducations: { inserted: 0, skipped: 0, failed: 0 },
        studentexperiences: { inserted: 0, skipped: 0, failed: 0 },
        studentprojects: { inserted: 0, skipped: 0, failed: 0 },
        externalcertificates: { inserted: 0, skipped: 0, failed: 0 },
        notifications: { inserted: 0, skipped: 0, failed: 0 },
      },
      files: {
        planned: 0,
        copied: 0,
        alreadyExists: 0,
        missingSource: 0,
        details: [],
      },
      exceptions: [],
      integrityChecks: {},
    };

    const userIdMap = new Map();
    const companyProfileIdMap = new Map();
    const jobIdMap = new Map();
    const resumeIdMap = new Map();
    const applicationIdMap = new Map();
    const migratedRoleByOldUserId = new Map();

    const copyQueue = [];
    function queueFileCopy(sourcePath, destPath, kind, recordId) {
      if (!sourcePath) {
        report.files.missingSource += 1;
        report.files.details.push({ kind, recordId, status: "missing_source", destPath });
        return false;
      }
      report.files.planned += 1;
      const alreadyInTarget = fs.existsSync(destPath);
      if (execute) {
        if (alreadyInTarget) {
          report.files.alreadyExists += 1;
          report.files.details.push({ kind, recordId, status: "already_exists", destPath });
        } else {
          fs.copyFileSync(sourcePath, destPath);
          report.files.copied += 1;
          report.files.details.push({ kind, recordId, status: "copied", destPath });
        }
      } else {
        copyQueue.push({ kind, recordId, destPath, alreadyInTarget });
        report.files.details.push({
          kind,
          recordId,
          status: alreadyInTarget ? "would_skip_existing" : "would_copy",
          destPath,
        });
      }
      return true;
    }

    // ── 1. USERS ────────────────────────────────────────────────
    const existingUsers = await User.find().select("_id email role isMentor isCompany name profilePicture phone location course careerSkills companyName companyWebsite resumeFilename").lean();
    const existingByEmail = new Map(
      existingUsers.map((u) => [String(u.email || "").toLowerCase().trim(), u])
    );

    for (const u of src.users) {
      const oldId = String(u._id);
      const email = String(u.email || "").toLowerCase().trim();
      const rawRole = String(u.role || "student").toLowerCase().trim();

      if (!email || rawRole === "admin" || LEGACY_ADMIN_EMAILS.has(email)) {
        bumpCounter(report.operations.users, "skipped");
        report.exceptions.push({
          collection: "users",
          sourceId: oldId,
          reason: rawRole === "admin" ? "Legacy CareerConnect admin skipped per safety rules" : "Missing email",
        });
        continue;
      }

      const mappedRole = rawRole === "company" ? "company" : rawRole === "mentor" ? "mentor" : "student";
      migratedRoleByOldUserId.set(oldId, mappedRole);

      const existing = existingByEmail.get(email);
      let avatarUrl = "";
      if (!existing || !existing.profilePicture) {
        const avatarInfo = resolveSourceUploadFile(sourceUploadsRoot, u.avatar, "Avatars");
        if (avatarInfo && avatarInfo.sourcePath) {
          const destAvatar = path.join(targetUploadsRoot, avatarInfo.fileName);
          if (queueFileCopy(avatarInfo.sourcePath, destAvatar, "avatar", oldId)) {
            avatarUrl = `/uploads/${avatarInfo.fileName}`;
          }
        } else if (u.avatar) {
          report.files.missingSource += 1;
          report.exceptions.push({
            collection: "users",
            sourceId: oldId,
            reason: `Avatar file missing on disk: ${u.avatar}`,
          });
        }
      }
      if (existing) {
        const targetId = existing._id;
        userIdMap.set(oldId, targetId);

        const mergeUpdates = {};
        if (mappedRole === "company") {
          if (!existing.isCompany) mergeUpdates.isCompany = true;
          if (!existing.companyName && u.company_name) mergeUpdates.companyName = String(u.company_name).trim();
          if (!existing.companyWebsite && u.company_website) mergeUpdates.companyWebsite = String(u.company_website).trim();
        }
        if (!existing.phone && u.phone) mergeUpdates.phone = String(u.phone).trim();
        if (!existing.location && u.location) mergeUpdates.location = String(u.location).trim();
        if (!existing.course && u.course) mergeUpdates.course = String(u.course).trim();
        if (!existing.profilePicture && avatarUrl) mergeUpdates.profilePicture = avatarUrl;
        const parsedSkills = parseSkillsList(u.skills);
        if ((!existing.careerSkills || existing.careerSkills.length === 0) && parsedSkills.length > 0) {
          mergeUpdates.careerSkills = parsedSkills;
        }
        if (!existing.resumeFilename && u.resume_filename) {
          mergeUpdates.resumeFilename = String(u.resume_filename).trim();
          if (u.resume_uploaded_at) mergeUpdates.resumeUploadedAt = new Date(u.resume_uploaded_at);
        }

        if (execute && Object.keys(mergeUpdates).length > 0) {
          await User.updateOne({ _id: targetId }, { $set: mergeUpdates });
        }

        bumpCounter(report.operations.users, "merged");
        report.userMappings.push({
          email,
          sourceId: oldId,
          targetId: String(targetId),
          action: "merged",
          sourceRole: mappedRole,
          preservedRole: existing.role,
          dualRoleFlags: { isMentor: Boolean(existing.isMentor), isCompany: Boolean(mergeUpdates.isCompany || existing.isCompany) },
          fieldsEnriched: Object.keys(mergeUpdates),
        });
      } else {
        const newId = new mongoose.Types.ObjectId(oldId);
        userIdMap.set(oldId, newId);

        const newUserDoc = {
          _id: newId,
          name: String(u.fullname || u.name || email.split("@")[0]).trim(),
          email,
          password: String(u.password || ""),
          role: mappedRole,
          isMentor: false,
          isCompany: mappedRole === "company",
          mentorApplicationStatus: "none",
          profilePicture: avatarUrl,
          bio: String(u.bio || "").trim().slice(0, 500),
          location: String(u.location || "").trim(),
          availability: ["weekdays", "weekends", "both", "flexible"].includes(String(u.availability || "").trim())
            ? String(u.availability).trim()
            : "flexible",
          careerAvailability: String(u.availability || "").trim(),
          phone: String(u.phone || "").trim(),
          course: String(u.course || "").trim(),
          university: String(u.university || "").trim(),
          dob: u.dob && !Number.isNaN(new Date(u.dob).getTime()) ? new Date(u.dob) : null,
          gender: String(u.gender || "").trim(),
          languages: String(u.languages || "").trim(),
          careerSkills: parseSkillsList(u.skills),
          resumeFilename: String(u.resume_filename || "").trim(),
          resumeUploadedAt:
            u.resume_uploaded_at && !Number.isNaN(new Date(u.resume_uploaded_at).getTime())
              ? new Date(u.resume_uploaded_at)
              : null,
          companyName: String(u.company_name || "").trim(),
          companyWebsite: String(u.company_website || "").trim(),
          isActive: true,
          createdAt: u.date ? new Date(u.date) : new Date(),
          updatedAt: u.date ? new Date(u.date) : new Date(),
        };

        const validated = await validateAndPrepare(User, newUserDoc);
        if (!validated.ok) {
          userIdMap.delete(oldId);
          bumpCounter(report.operations.users, "failed");
          report.exceptions.push({
            collection: "users",
            sourceId: oldId,
            reason: `Validation failed: ${validated.error.message}`,
          });
          continue;
        }

        if (execute) {
          // Insert directly via collection to preserve original bcrypt hash without re-hashing
          await User.collection.updateOne(
            { email },
            { $setOnInsert: validated.doc },
            { upsert: true }
          );
        }

        bumpCounter(report.operations.users, "inserted");
        report.userMappings.push({
          email,
          sourceId: oldId,
          targetId: String(newId),
          action: "inserted",
          sourceRole: mappedRole,
          preservedRole: mappedRole,
        });
      }
    }

    // ── 2. COMPANY PROFILES ─────────────────────────────────────
    for (const cp of src.companyprofiles) {
      const oldId = String(cp._id);
      const oldUserId = String(cp.user_id || "");
      const mappedUserId = userIdMap.get(oldUserId);
      if (!mappedUserId) {
        bumpCounter(report.operations.companyprofiles, "skipped");
        report.exceptions.push({
          collection: "companyprofiles",
          sourceId: oldId,
          reason: `Orphaned company profile: user_id=${oldUserId} not mapped`,
        });
        continue;
      }

      let logoUrl = "";
      if (cp.logo) {
        const logoInfo = resolveSourceUploadFile(sourceUploadsRoot, cp.logo, "Logos");
        if (logoInfo && logoInfo.sourcePath) {
          const destLogo = path.join(targetCompanyAssetsDir, logoInfo.fileName);
          if (queueFileCopy(logoInfo.sourcePath, destLogo, "company_logo", oldId)) {
            logoUrl = `/uploads/company-assets/${logoInfo.fileName}`;
          }
        } else {
          report.files.missingSource += 1;
          report.exceptions.push({
            collection: "companyprofiles",
            sourceId: oldId,
            reason: `Company logo file missing on disk: ${cp.logo}`,
          });
        }
      }

      const existingCp = await CompanyProfile.findOne({ user: mappedUserId }).select("_id").lean();
      if (existingCp) {
        companyProfileIdMap.set(oldId, existingCp._id);
        bumpCounter(report.operations.companyprofiles, "skipped");
        continue;
      }

      const targetId = new mongoose.Types.ObjectId(oldId);
      companyProfileIdMap.set(oldId, targetId);

      const cpDoc = {
        _id: targetId,
        user: mappedUserId,
        companyName: String(cp.company_name || "Company").trim(),
        industry: String(cp.industry || "").trim(),
        location: String(cp.location || "").trim(),
        website: String(cp.website || "").trim(),
        description: String(cp.description || "").trim(),
        companySize: String(cp.company_size || "").trim(),
        foundedYear: String(cp.founded_year || "").trim(),
        phone: String(cp.phone || "").trim(),
        logoUrl,
        isVerified: true,
        createdAt: cp.created_at ? new Date(cp.created_at) : new Date(),
        updatedAt: cp.updated_at ? new Date(cp.updated_at) : new Date(),
      };

      const vCp = await validateAndPrepare(CompanyProfile, cpDoc);
      if (!vCp.ok) {
        companyProfileIdMap.delete(oldId);
        bumpCounter(report.operations.companyprofiles, "failed");
        report.exceptions.push({ collection: "companyprofiles", sourceId: oldId, reason: vCp.error.message });
        continue;
      }

      if (execute) {
        await CompanyProfile.collection.updateOne(
          { user: mappedUserId },
          { $setOnInsert: vCp.doc },
          { upsert: true }
        );
      }
      bumpCounter(report.operations.companyprofiles, "inserted");
    }

    // ── 3. JOBS ─────────────────────────────────────────────────
    for (const j of src.jobs) {
      const oldId = String(j._id);
      const oldCompId = String(j.company_id || "");
      const mappedCompany = userIdMap.get(oldCompId);
      if (!mappedCompany) {
        bumpCounter(report.operations.jobs, "skipped");
        report.exceptions.push({
          collection: "jobs",
          sourceId: oldId,
          reason: `Orphaned job: company_id=${oldCompId} not mapped`,
        });
        continue;
      }

      const targetId = new mongoose.Types.ObjectId(oldId);
      jobIdMap.set(oldId, targetId);

      const existingJob = await Job.findById(targetId).select("_id").lean();
      if (existingJob) {
        bumpCounter(report.operations.jobs, "skipped");
        continue;
      }

      const jobDoc = {
        _id: targetId,
        company: mappedCompany,
        companyName: String(j.company_name || "").trim(),
        title: String(j.title || "").trim(),
        department: String(j.department || "").trim(),
        location: String(j.location || "").trim(),
        employmentType: String(j.employment_type || "Full Time").trim(),
        workMode: String(j.work_mode || "On-site").trim(),
        salary: String(j.salary || "").trim(),
        experience: String(j.experience || "").trim(),
        skills: parseSkillsList(j.skills),
        description: String(j.description || "").trim(),
        requirements: String(j.requirements || "").trim(),
        responsibilities: String(j.responsibilities || "").trim(),
        deadline: j.deadline ? new Date(j.deadline) : null,
        status: ["active", "draft", "closed"].includes(j.status) ? j.status : "active",
        createdAt: j.created_at ? new Date(j.created_at) : new Date(),
        updatedAt: j.created_at ? new Date(j.created_at) : new Date(),
      };

      const vJob = await validateAndPrepare(Job, jobDoc);
      if (!vJob.ok) {
        jobIdMap.delete(oldId);
        bumpCounter(report.operations.jobs, "failed");
        report.exceptions.push({ collection: "jobs", sourceId: oldId, reason: vJob.error.message });
        continue;
      }

      if (execute) {
        await Job.collection.updateOne(
          { _id: targetId },
          { $setOnInsert: vJob.doc },
          { upsert: true }
        );
      }
      bumpCounter(report.operations.jobs, "inserted");
    }

    // ── 4. RESUMES (with physical file verification) ────────────
    for (const r of src.resumes) {
      const oldId = String(r._id);
      const oldUserId = String(r.user_id || "");
      const mappedUser = userIdMap.get(oldUserId);
      if (!mappedUser) {
        bumpCounter(report.operations.resumes, "skipped");
        report.exceptions.push({
          collection: "resumes",
          sourceId: oldId,
          reason: `Orphaned resume: user_id=${oldUserId} not mapped`,
        });
        continue;
      }

      const fileCheck = resolveSourceUploadFile(sourceUploadsRoot, r.file_path, "Resumes");
      if (!fileCheck || !fileCheck.sourcePath) {
        report.files.missingSource += 1;
        bumpCounter(report.operations.resumes, "failed");
        report.exceptions.push({
          collection: "resumes",
          sourceId: oldId,
          filePath: r.file_path,
          reason: `Source resume file missing on disk (${r.file_path}); skipped to prevent broken file link`,
        });
        continue;
      }

      const destResume = path.join(targetResumesDir, fileCheck.fileName);
      queueFileCopy(fileCheck.sourcePath, destResume, "resume", oldId);

      const targetId = new mongoose.Types.ObjectId(oldId);
      resumeIdMap.set(oldId, targetId);

      const existingRes = await Resume.findOne({
        $or: [{ _id: targetId }, { user: mappedUser, storedName: fileCheck.fileName }],
      })
        .select("_id")
        .lean();

      if (existingRes) {
        resumeIdMap.set(oldId, existingRes._id);
        bumpCounter(report.operations.resumes, "skipped");
        continue;
      }

      const ext = path.extname(fileCheck.fileName).replace(".", "").toLowerCase() || "pdf";
      const resumeDoc = {
        _id: targetId,
        user: mappedUser,
        title: String(r.file_name || fileCheck.fileName).trim(),
        storedName: fileCheck.fileName,
        originalName: String(r.file_name || fileCheck.fileName).trim(),
        filePath: path.join(targetResumesDir, fileCheck.fileName),
        fileType: ext,
        fileSize: Number(r.file_size || fs.statSync(fileCheck.sourcePath).size || 0),
        atsScore: 80,
        isPrimary: true,
        createdAt: r.uploaded_at ? new Date(r.uploaded_at) : new Date(),
        updatedAt: r.uploaded_at ? new Date(r.uploaded_at) : new Date(),
      };

      const vRes = await validateAndPrepare(Resume, resumeDoc);
      if (!vRes.ok) {
        resumeIdMap.delete(oldId);
        bumpCounter(report.operations.resumes, "failed");
        report.exceptions.push({ collection: "resumes", sourceId: oldId, reason: vRes.error.message });
        continue;
      }

      if (execute) {
        await Resume.collection.updateOne(
          { _id: targetId },
          { $setOnInsert: vRes.doc },
          { upsert: true }
        );
      }
      bumpCounter(report.operations.resumes, "inserted");
    }

    // ── 5. APPLICATIONS ─────────────────────────────────────────
    for (const a of src.applications) {
      const oldId = String(a._id);
      const mappedJob = jobIdMap.get(String(a.job_id || ""));
      const mappedStudent = userIdMap.get(String(a.student_id || ""));

      if (!mappedJob || !mappedStudent) {
        bumpCounter(report.operations.applications, "skipped");
        report.exceptions.push({
          collection: "applications",
          sourceId: oldId,
          reason: `Orphaned application reference (job=${a.job_id}, student=${a.student_id})`,
        });
        continue;
      }

      let mappedResume = null;
      if (a.resume_id) {
        mappedResume = resumeIdMap.get(String(a.resume_id)) || null;
        if (!mappedResume) {
          report.exceptions.push({
            collection: "applications",
            sourceId: oldId,
            reason: `Referenced resume ${a.resume_id} missing on disk; application migrated cleanly with resume=null`,
          });
        }
      }

      const existingApp = await Application.findOne({ job: mappedJob, student: mappedStudent })
        .select("_id")
        .lean();
      if (existingApp) {
        applicationIdMap.set(oldId, existingApp._id);
        bumpCounter(report.operations.applications, "skipped");
        continue;
      }

      const targetId = new mongoose.Types.ObjectId(oldId);
      applicationIdMap.set(oldId, targetId);

      const appDoc = {
        _id: targetId,
        job: mappedJob,
        student: mappedStudent,
        resume: mappedResume,
        coverLetter: String(a.cover_letter || "").trim(),
        status: ["review", "shortlisted", "interview", "selected", "offered", "rejected"].includes(a.status)
          ? a.status
          : "review",
        appliedAt: a.applied_at ? new Date(a.applied_at) : new Date(),
        createdAt: a.applied_at ? new Date(a.applied_at) : new Date(),
        updatedAt: a.updated_at ? new Date(a.updated_at) : new Date(),
      };

      const vApp = await validateAndPrepare(Application, appDoc);
      if (!vApp.ok) {
        applicationIdMap.delete(oldId);
        bumpCounter(report.operations.applications, "failed");
        report.exceptions.push({ collection: "applications", sourceId: oldId, reason: vApp.error.message });
        continue;
      }

      if (execute) {
        await Application.collection.updateOne(
          { job: mappedJob, student: mappedStudent },
          { $setOnInsert: vApp.doc },
          { upsert: true }
        );
      }
      bumpCounter(report.operations.applications, "inserted");
    }

    // ── 6. INTERVIEWS ───────────────────────────────────────────
    for (const iv of src.interviews) {
      const oldId = String(iv._id);
      const mappedApp = applicationIdMap.get(String(iv.application_id || ""));
      const mappedJob = jobIdMap.get(String(iv.job_id || ""));
      const mappedStudent = userIdMap.get(String(iv.student_id || ""));
      const mappedCompany = userIdMap.get(String(iv.company_id || ""));

      if (!mappedApp || !mappedJob || !mappedStudent || !mappedCompany) {
        bumpCounter(report.operations.interviews, "skipped");
        report.exceptions.push({
          collection: "interviews",
          sourceId: oldId,
          reason: `Orphaned interview reference (app=${iv.application_id}, job=${iv.job_id}, student=${iv.student_id}, company=${iv.company_id})`,
        });
        continue;
      }

      const existingIv = await Interview.findOne({ application: mappedApp }).select("_id").lean();
      if (existingIv) {
        bumpCounter(report.operations.interviews, "skipped");
        continue;
      }

      const targetId = new mongoose.Types.ObjectId(oldId);
      const rawType = String(iv.interview_type || "Online Video").toLowerCase();
      const ivDoc = {
        _id: targetId,
        application: mappedApp,
        job: mappedJob,
        student: mappedStudent,
        company: mappedCompany,
        interviewDate: String(iv.interview_date || "").trim(),
        interviewTime: String(iv.interview_time || "").trim(),
        interviewType: rawType === "offline" ? "In-person" : rawType === "online" ? "Online Video" : String(iv.interview_type || "Online Video").trim(),
        meetingLink: String(iv.meeting_link || "").trim(),
        interviewerName: String(iv.interviewer_name || "").trim(),
        notes: String(iv.notes || "").trim(),
        status: ["upcoming", "completed", "cancelled", "rescheduled"].includes(iv.status) ? iv.status : "upcoming",
        createdAt: iv.created_at ? new Date(iv.created_at) : new Date(),
        updatedAt: iv.created_at ? new Date(iv.created_at) : new Date(),
      };

      const vIv = await validateAndPrepare(Interview, ivDoc);
      if (!vIv.ok) {
        bumpCounter(report.operations.interviews, "failed");
        report.exceptions.push({ collection: "interviews", sourceId: oldId, reason: vIv.error.message });
        continue;
      }

      if (execute) {
        await Interview.collection.updateOne(
          { application: mappedApp },
          { $setOnInsert: vIv.doc },
          { upsert: true }
        );
      }
      bumpCounter(report.operations.interviews, "inserted");
    }

    // ── 7. SAVED JOBS ───────────────────────────────────────────
    for (const sj of src.savedjobs) {
      const oldId = String(sj._id);
      const mappedStudent = userIdMap.get(String(sj.student_id || ""));
      const mappedJob = jobIdMap.get(String(sj.job_id || ""));

      if (!mappedStudent || !mappedJob) {
        bumpCounter(report.operations.savedjobs, "skipped");
        report.exceptions.push({
          collection: "savedjobs",
          sourceId: oldId,
          reason: `Orphaned savedjob excluded from migration (student_id=${sj.student_id}, job_id=${sj.job_id})`,
        });
        continue;
      }

      const existingSj = await SavedJob.findOne({ student: mappedStudent, job: mappedJob }).select("_id").lean();
      if (existingSj) {
        bumpCounter(report.operations.savedjobs, "skipped");
        continue;
      }

      const sjDoc = {
        _id: new mongoose.Types.ObjectId(oldId),
        student: mappedStudent,
        job: mappedJob,
        savedAt: sj.saved_at ? new Date(sj.saved_at) : new Date(),
        createdAt: sj.saved_at ? new Date(sj.saved_at) : new Date(),
        updatedAt: sj.saved_at ? new Date(sj.saved_at) : new Date(),
      };

      const vSj = await validateAndPrepare(SavedJob, sjDoc);
      if (!vSj.ok) {
        bumpCounter(report.operations.savedjobs, "failed");
        report.exceptions.push({ collection: "savedjobs", sourceId: oldId, reason: vSj.error.message });
        continue;
      }

      if (execute) {
        await SavedJob.collection.updateOne(
          { student: mappedStudent, job: mappedJob },
          { $setOnInsert: vSj.doc },
          { upsert: true }
        );
      }
      bumpCounter(report.operations.savedjobs, "inserted");
    }

    // ── 8. CAREER TIPS ──────────────────────────────────────────
    for (const ct of src.careertips) {
      const oldId = String(ct._id);
      const title = normalizeBrandText(String(ct.title || "").trim());
      const category = String(ct.category || "Career Growth").trim();

      const existingCt = await CareerTip.findOne({
        $or: [{ _id: new mongoose.Types.ObjectId(oldId) }, { title, category }],
      })
        .select("_id")
        .lean();
      if (existingCt) {
        bumpCounter(report.operations.careertips, "skipped");
        continue;
      }

      const bodyText = normalizeBrandText(String(ct.body || ct.content || ct.summary || "").trim());
      const ctDoc = {
        _id: new mongoose.Types.ObjectId(oldId),
        title,
        category,
        summary: bodyText,
        content: bodyText,
        readTime: "4 min read",
        author: "SkillSync Career Team",
        isActive: ct.is_active !== false,
        createdAt: ct.created_at ? new Date(ct.created_at) : new Date(),
        updatedAt: ct.created_at ? new Date(ct.created_at) : new Date(),
      };

      const vCt = await validateAndPrepare(CareerTip, ctDoc);
      if (!vCt.ok) {
        bumpCounter(report.operations.careertips, "failed");
        report.exceptions.push({ collection: "careertips", sourceId: oldId, reason: vCt.error.message });
        continue;
      }

      if (execute) {
        await CareerTip.collection.updateOne(
          { _id: ctDoc._id },
          { $setOnInsert: vCt.doc },
          { upsert: true }
        );
      }
      bumpCounter(report.operations.careertips, "inserted");
    }

    // ── 9. TESTIMONIALS ─────────────────────────────────────────
    for (const tm of src.testimonials) {
      const oldId = String(tm._id);
      const name = String(tm.name || "").trim();
      const role = String(tm.role || "").trim();

      const existingTm = await Testimonial.findOne({
        $or: [{ _id: new mongoose.Types.ObjectId(oldId) }, { name, role }],
      })
        .select("_id")
        .lean();
      if (existingTm) {
        bumpCounter(report.operations.testimonials, "skipped");
        continue;
      }

      const tmDoc = {
        _id: new mongoose.Types.ObjectId(oldId),
        name,
        role,
        quote: normalizeBrandText(String(tm.quote || "").trim()),
        rating: Number(tm.rating || 5),
        isActive: tm.is_active !== false,
        sortOrder: Number(tm.sort_order || 0),
        createdAt: tm.created_at ? new Date(tm.created_at) : new Date(),
        updatedAt: tm.created_at ? new Date(tm.created_at) : new Date(),
      };

      const vTm = await validateAndPrepare(Testimonial, tmDoc);
      if (!vTm.ok) {
        bumpCounter(report.operations.testimonials, "failed");
        report.exceptions.push({ collection: "testimonials", sourceId: oldId, reason: vTm.error.message });
        continue;
      }

      if (execute) {
        await Testimonial.collection.updateOne(
          { _id: tmDoc._id },
          { $setOnInsert: vTm.doc },
          { upsert: true }
        );
      }
      bumpCounter(report.operations.testimonials, "inserted");
    }

    // ── 10. PROFILE COLLECTIONS (educations, experiences, projects, externalcertificates) ─
    async function migrateStudentItems(sourceRows, TargetModel, opKey, mapFn) {
      for (const row of sourceRows) {
        const oldId = String(row._id);
        const mappedStudent = userIdMap.get(String(row.student_id || row.user_id || ""));
        if (!mappedStudent) {
          bumpCounter(report.operations[opKey], "skipped");
          report.exceptions.push({ collection: opKey, sourceId: oldId, reason: "Orphaned student reference" });
          continue;
        }
        const existing = await TargetModel.findById(oldId).select("_id").lean();
        if (existing) {
          bumpCounter(report.operations[opKey], "skipped");
          continue;
        }
        const doc = mapFn(row, new mongoose.Types.ObjectId(oldId), mappedStudent);
        const vItem = await validateAndPrepare(TargetModel, doc);
        if (!vItem.ok) {
          bumpCounter(report.operations[opKey], "failed");
          report.exceptions.push({ collection: opKey, sourceId: oldId, reason: vItem.error.message });
          continue;
        }
        if (execute) {
          await TargetModel.collection.updateOne(
            { _id: doc._id },
            { $setOnInsert: vItem.doc },
            { upsert: true }
          );
        }
        bumpCounter(report.operations[opKey], "inserted");
      }
    }

    await migrateStudentItems(src.studenteducations, StudentEducation, "studenteducations", (r, _id, student) => ({
      _id, student, institution: r.institution, degree: r.degree || "", fieldOfStudy: r.field_of_study || "", startYear: r.start_year || "", endYear: r.end_year || "", grade: r.grade || "", description: r.description || "",
      createdAt: r.created_at ? new Date(r.created_at) : new Date(), updatedAt: r.created_at ? new Date(r.created_at) : new Date(),
    }));
    await migrateStudentItems(src.studentexperiences, StudentExperience, "studentexperiences", (r, _id, student) => ({
      _id, student, title: r.title, company: r.company || "", location: r.location || "", startDate: r.start_date || "", endDate: r.end_date || "", isCurrent: Boolean(r.is_current), description: r.description || "",
      createdAt: r.created_at ? new Date(r.created_at) : new Date(), updatedAt: r.created_at ? new Date(r.created_at) : new Date(),
    }));
    await migrateStudentItems(src.studentprojects, StudentProject, "studentprojects", (r, _id, student) => ({
      _id, student, title: r.title, description: r.description || "", skillsUsed: r.skills_used || "", projectUrl: r.project_url || "",
      createdAt: r.created_at ? new Date(r.created_at) : new Date(), updatedAt: r.created_at ? new Date(r.created_at) : new Date(),
    }));
    await migrateStudentItems(src.studentcertificates, ExternalCertificate, "externalcertificates", (r, _id, student) => ({
      _id, student, title: r.title, issuingOrganization: r.issuing_organization || "", issueDate: r.issue_date || "", credentialId: r.credential_id || "", credentialUrl: r.credential_url || "",
      createdAt: r.created_at ? new Date(r.created_at) : new Date(), updatedAt: r.created_at ? new Date(r.created_at) : new Date(),
    }));

    // ── 11. NOTIFICATIONS ───────────────────────────────────────
    for (const n of src.notifications) {
      const oldId = String(n._id);
      const oldUserId = String(n.user_id || "");
      const mappedUser = userIdMap.get(oldUserId);
      if (!mappedUser) {
        bumpCounter(report.operations.notifications, "skipped");
        report.exceptions.push({
          collection: "notifications",
          sourceId: oldId,
          reason: `Orphaned notification: user_id=${oldUserId} not mapped`,
        });
        continue;
      }

      const targetId = new mongoose.Types.ObjectId(oldId);
      const existingN = await Notification.findById(targetId).select("_id").lean();
      if (existingN) {
        bumpCounter(report.operations.notifications, "skipped");
        continue;
      }

      const roleFromSource = migratedRoleByOldUserId.get(oldUserId) === "company" ? "company" : "student";
      const targetRole = String(n.link || "").startsWith("/company") ? "company" : roleFromSource;

      const notifDoc = {
        _id: targetId,
        user: mappedUser,
        title: normalizeBrandText(String(n.title || "Notification").trim()),
        message: normalizeBrandText(String(n.message || "").trim()),
        type: mapNotificationType(n.type),
        targetRole,
        link: mapNotificationLink(n.link, targetRole),
        button: targetRole === "company" ? "Review" : "View",
        isRead: Boolean(n.is_read),
        createdAt: n.created_at ? new Date(n.created_at) : new Date(),
        updatedAt: n.created_at ? new Date(n.created_at) : new Date(),
      };

      const vNotif = await validateAndPrepare(Notification, notifDoc);
      if (!vNotif.ok) {
        bumpCounter(report.operations.notifications, "failed");
        report.exceptions.push({ collection: "notifications", sourceId: oldId, reason: vNotif.error.message });
        continue;
      }

      if (execute) {
        await Notification.collection.updateOne(
          { _id: targetId },
          { $setOnInsert: vNotif.doc },
          { upsert: true }
        );
      }
      bumpCounter(report.operations.notifications, "inserted");
    }

    report.idMaps = {
      users: userIdMap.size,
      companyProfiles: companyProfileIdMap.size,
      jobs: jobIdMap.size,
      resumes: resumeIdMap.size,
      applications: applicationIdMap.size,
    };

    const afterCounts = await collectTargetCounts();
    report.targetCountsAfter = afterCounts;

    // ── POST-RUN INTEGRITY & VERIFICATION CHECKS ─────────────────
    const [
      roleAgg,
      allUsersCount,
      distinctEmailAgg,
      orphanedJobs,
      orphanedApps,
      orphanedInterviews,
      orphanedSavedJobs,
      activeTestimonials,
    ] = await Promise.all([
      User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
      User.countDocuments(),
      User.distinct("email"),
      Job.find().select("company").lean(),
      Application.find().select("job student").lean(),
      Interview.find().select("application job student company").lean(),
      SavedJob.find().select("job student").lean(),
      Testimonial.countDocuments(),
    ]);

    const userIdsNow = new Set((await User.find().select("_id").lean()).map((u) => String(u._id)));
    const jobIdsNow = new Set((await Job.find().select("_id").lean()).map((j) => String(j._id)));
    const appIdsNow = new Set((await Application.find().select("_id").lean()).map((a) => String(a._id)));

    const roleDistribution = {};
    for (const r of roleAgg) roleDistribution[r._id] = r.count;
    const dualRoleCompanyCount = await User.countDocuments({ role: { $ne: "company" }, isCompany: true });

    report.integrityChecks = {
      userRoleDistribution: roleDistribution,
      dualRoleCompanyAccounts: dualRoleCompanyCount,
      duplicateEmailsDetected: allUsersCount - distinctEmailAgg.length,
      orphanedJobsInDb: orphanedJobs.filter((j) => !userIdsNow.has(String(j.company))).length,
      orphanedApplicationsInDb: orphanedApps.filter(
        (a) => !jobIdsNow.has(String(a.job)) || !userIdsNow.has(String(a.student))
      ).length,
      orphanedInterviewsInDb: orphanedInterviews.filter(
        (i) =>
          !appIdsNow.has(String(i.application)) ||
          !jobIdsNow.has(String(i.job)) ||
          !userIdsNow.has(String(i.student)) ||
          !userIdsNow.has(String(i.company))
      ).length,
      orphanedSavedJobsInDb: orphanedSavedJobs.filter(
        (s) => !jobIdsNow.has(String(s.job)) || !userIdsNow.has(String(s.student))
      ).length,
      testimonialsInDb: activeTestimonials,
      officialStudentCertificatesCount: afterCounts.studentcertificates,
    };

    if (execute && reportDir) {
      ensureDir(reportDir);
      const stamp = report.timestamp.replace(/[:.]/g, "-");
      const outPath = path.join(reportDir, `migration-execute-${stamp}.json`);
      fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
      report.persistentReportPath = outPath;
    }

    return report;
  } finally {
    if (openedConnection) {
      await mongoose.disconnect();
    }
  }
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const execute = args.has("--execute");
  runMigration({ execute })
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration error:", err.message);
      process.exit(1);
    });
}

module.exports = { runMigration, verifyPhase0Backups };
