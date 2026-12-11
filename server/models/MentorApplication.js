const mongoose = require("mongoose");

const workSampleSchema = new mongoose.Schema(
  {
    filePath: { type: String, required: true },
    originalFileName: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    fileSize: { type: Number, default: 0 },
  },
  { _id: false }
);

const verificationHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    status: { type: String, default: "" },
    note: { type: String, default: "" },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    actorName: { type: String, default: "System" },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const mentorApplicationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    skills: [String],

    experience: String,

    qualification: String,

    bio: String,

    teachingMode: String,

    language: String,

    portfolio: String,

    linkedin: String,

    // ── Module 2: Verification Method & Evidence ─────────────────────
    verificationMethod: {
      type: String,
      enum: ["certificate", "portfolio"],
      default: "certificate",
    },

    certificateDetails: {
      certificateName: { type: String, default: "", trim: true },
      certificateId: { type: String, default: "", trim: true },
      issuingOrganization: { type: String, default: "", trim: true },
      issueDate: { type: Date, default: null },
      verificationUrl: { type: String, default: "", trim: true },
      skillCategory: { type: String, default: "", trim: true },
      filePath: { type: String, default: "" },
      originalFileName: { type: String, default: "" },
      mimeType: { type: String, default: "" },
      fileSize: { type: Number, default: 0 },
    },

    portfolioDetails: {
      githubUrl: { type: String, default: "", trim: true },
      portfolioUrl: { type: String, default: "", trim: true },
      behanceOrOtherLinks: { type: String, default: "", trim: true },
      liveProjectLinks: { type: [String], default: [] },
      projectDescriptions: { type: String, default: "", trim: true },
      relevantExperience: { type: String, default: "", trim: true },
      demoVideoUrl: { type: String, default: "", trim: true },
      workSamples: { type: [workSampleSchema], default: [] },
    },

    // ── Statuses (keep `status` compatible + human-readable `verificationStatus`) ──
    status: {
      type: String,
      enum: ["pending", "under_review", "approved", "rejected", "more_info_required"],
      default: "pending",
      index: true,
    },

    verificationStatus: {
      type: String,
      enum: [
        "Pending",
        "Under Review",
        "Verified",
        "Rejected",
        "More Information Required",
      ],
      default: "Pending",
    },

    rejectionReason: { type: String, default: "", trim: true },
    moreInfoMessage: { type: String, default: "", trim: true },
    internalNotes: { type: String, default: "", trim: true },

    // ── Self-Taught Practical Assessment ─────────────────────────────
    practicalAssessment: {
      status: {
        type: String,
        enum: ["Not Assessed", "Pass", "Needs Improvement", "Fail"],
        default: "Not Assessed",
      },
      score: { type: Number, min: 0, max: 100, default: null },
      notes: { type: String, default: "", trim: true },
      assessedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      assessedAt: { type: Date, default: null },
    },

    // ── Admin QR / Manual Verification Audit ─────────────────────────
    qrScanSummary: {
      scannedAt: { type: Date, default: null },
      scannedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      qrCount: { type: Number, default: 0 },
      decodedResults: { type: [String], default: [] },
      matchedSkillSyncCertId: { type: String, default: "" },
      matchResult: { type: String, default: "" },
    },

    manualVerification: {
      verified: { type: Boolean, default: false },
      notes: { type: String, default: "", trim: true },
      verifiedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      verifiedAt: { type: Date, default: null },
    },

    verificationHistory: {
      type: [verificationHistorySchema],
      default: [],
    },

    submissionHistory: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("MentorApplication", mentorApplicationSchema);
