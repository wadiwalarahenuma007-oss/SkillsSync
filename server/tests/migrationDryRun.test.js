require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const os = require("os");
const mongoose = require("mongoose");
const { EJSON } = require("bson");
const { MongoMemoryServer } = require("mongodb-memory-server");

const { runMigration } = require("../scripts/migrateCareerModule");
const User = require("../models/user");
const Job = require("../models/Job");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const SavedJob = require("../models/SavedJob");
const Testimonial = require("../models/Testimonial");
const StudentCertificate = require("../models/StudentCertificate");
const Notification = require("../models/Notification");

const SS_BACKUP_DIR = "D:\\Integration_Backups\\2026-12-15_pre_integration\\databases\\skillsync_atlas";

let mongoServer;
let tempUploadsDir;

test.before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  tempUploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), "skillsync-mig-test-"));

  // Seed in-memory clone with exact Phase 0 SkillSync Atlas backup collections
  const seedCols = ["users", "notifications", "studentcertificates"];
  for (const col of seedCols) {
    const docs = EJSON.parse(
      fs.readFileSync(path.join(SS_BACKUP_DIR, `${col}.ejson.json`), "utf8")
    );
    if (docs.length > 0) {
      await mongoose.connection.db.collection(col).insertMany(docs);
    }
  }
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
  if (tempUploadsDir && fs.existsSync(tempUploadsDir)) {
    fs.rmSync(tempUploadsDir, { recursive: true, force: true });
  }
});

test("Dry-run, live execution in clone, and re-run idempotency preserve all SkillSync & Career data", async () => {
  // 1. Dry-run makes zero DB writes and zero file copies
  const dry = await runMigration({
    execute: false,
    reuseExistingConnection: true,
    targetUploadsRoot: tempUploadsDir,
  });

  assert.equal(dry.mode, "DRY_RUN");
  assert.equal(dry.targetCountsBefore.users, 11);
  assert.equal(dry.targetCountsAfter.users, 11);
  assert.equal(dry.targetCountsAfter.jobs, 0);
  assert.equal(dry.operations.users.merged, 2, JSON.stringify(dry.exceptions));
  assert.equal(dry.operations.users.inserted, 5, JSON.stringify(dry.exceptions));
  assert.equal(dry.operations.testimonials.inserted, 4);
  assert.equal(dry.files.copied, 0);

  // 2. Execute migration in cloned DB + temp uploads folder
  const exec1 = await runMigration({
    execute: true,
    reuseExistingConnection: true,
    targetUploadsRoot: tempUploadsDir,
    reportDir: path.join(tempUploadsDir, "reports"),
  });

  assert.equal(exec1.mode, "EXECUTE");
  assert.equal(exec1.targetCountsAfter.users, 16); // 11 existing + 5 new (2 merged)
  assert.equal(exec1.targetCountsAfter.companyprofiles, 3);
  assert.equal(exec1.targetCountsAfter.jobs, 12);
  assert.equal(exec1.targetCountsAfter.resumes, 4); // 1 missing physical PDF caught in exceptions
  assert.equal(exec1.targetCountsAfter.applications, 6);
  assert.equal(exec1.targetCountsAfter.interviews, 2);
  assert.equal(exec1.targetCountsAfter.savedjobs, 2); // 3 orphaned student refs excluded & reported
  assert.equal(exec1.targetCountsAfter.careertips, 10);
  assert.equal(exec1.targetCountsAfter.testimonials, 4);
  assert.equal(exec1.targetCountsAfter.notifications, 46); // 32 SkillSync + 14 migrated
  assert.equal(exec1.targetCountsAfter.studentcertificates, 1); // Official cert untouched

  // Verify dual-role account preserved + enriched
  const dualUser = await User.findOne({ email: "wadiwalarahenuma007@gmail.com" }).lean();
  assert.equal(dualUser.role, "student");
  assert.equal(dualUser.isMentor, true);
  assert.equal(dualUser.isCompany, true);
  assert.equal(dualUser.companyName, "Tech Nova");

  // Verify duplicate student preserved existing SkillSync profilePicture & merged careerSkills
  const dupStudent = await User.findOne({ email: "vanshsurve30@gmail.com" }).lean();
  assert.equal(dupStudent.profilePicture, "/uploads/1787506814626-139127829.jpg");
  assert.deepEqual(dupStudent.careerSkills, ["reactjs", "UI/UX"]);

  // Verify brand normalization & integrity checks
  const tmQuotes = (await Testimonial.find().lean()).map((t) => t.quote).join(" ");
  assert.equal(/Career\s*Connect/i.test(tmQuotes), false);
  const migratedNotifTitles = (await Notification.find().lean()).map((n) => n.title).join(" ");
  assert.equal(/Career\s*Connect/i.test(migratedNotifTitles), false);

  assert.equal(exec1.integrityChecks.duplicateEmailsDetected, 0);
  assert.equal(exec1.integrityChecks.orphanedJobsInDb, 0);
  assert.equal(exec1.integrityChecks.orphanedApplicationsInDb, 0);
  assert.equal(exec1.integrityChecks.orphanedInterviewsInDb, 0);
  assert.equal(exec1.integrityChecks.orphanedSavedJobsInDb, 0);
  assert.equal(exec1.files.copied, 6); // 4 resumes + 2 student avatars
  assert.equal(exec1.files.missingSource, 1); // resume_11_1789906484.pdf

  // 3. Re-run idempotency check: 0 new inserts, exact same counts!
  const exec2 = await runMigration({
    execute: true,
    reuseExistingConnection: true,
    targetUploadsRoot: tempUploadsDir,
    reportDir: path.join(tempUploadsDir, "reports"),
  });

  assert.equal(exec2.targetCountsAfter.users, 16);
  assert.equal(exec2.targetCountsAfter.jobs, 12);
  assert.equal(exec2.targetCountsAfter.applications, 6);
  assert.equal(exec2.targetCountsAfter.testimonials, 4);
  assert.equal(exec2.targetCountsAfter.notifications, 46);
  assert.equal(exec2.operations.users.inserted, 0);
  assert.equal(exec2.operations.jobs.inserted, 0);
  assert.equal(exec2.operations.applications.inserted, 0);
  assert.equal(exec2.operations.testimonials.inserted, 0);
  assert.equal(exec2.files.copied, 0);
  assert.equal(exec2.files.alreadyExists, 4);
});
