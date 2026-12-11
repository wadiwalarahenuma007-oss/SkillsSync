const mongoose = require("mongoose");

const auditEntrySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ["issued", "verified_by_admin", "revoked", "reinstated"],
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    actorName: {
      type: String,
      default: "System",
    },
    reason: {
      type: String,
      default: "",
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const studentCertificateSchema = new mongoose.Schema(
  {
    certificateId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    studentName: {
      type: String,
      required: true,
      trim: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Skill",
      default: null,
    },
    courseKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    courseName: {
      type: String,
      required: true,
      trim: true,
    },
    courseCategory: {
      type: String,
      default: "",
      trim: true,
    },
    instructorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    instructorName: {
      type: String,
      required: true,
      trim: true,
    },
    instructorDesignation: {
      type: String,
      default: "Course Instructor",
      trim: true,
    },
    completionPercentageAtIssue: {
      type: Number,
      required: true,
      min: 80,
      max: 100,
    },
    issueDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    verificationStatus: {
      type: String,
      enum: ["valid", "revoked"],
      default: "valid",
      index: true,
    },
    verificationUrl: {
      type: String,
      required: true,
      trim: true,
    },
    qrPayload: {
      type: String,
      required: true,
      trim: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    revocationReason: {
      type: String,
      default: "",
      trim: true,
    },
    auditLog: {
      type: [auditEntrySchema],
      default: [],
    },
  },
  { timestamps: true }
);

// Prevent duplicate certificates for the same student and course
studentCertificateSchema.index({ studentId: 1, courseKey: 1 }, { unique: true });
studentCertificateSchema.index({ verificationStatus: 1, issueDate: -1 });

module.exports = mongoose.model("StudentCertificate", studentCertificateSchema);
