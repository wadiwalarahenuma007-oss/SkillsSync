const mongoose = require("mongoose");

const resumeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      trim: true,
      default: "Resume",
      maxlength: 200,
    },
    storedName: {
      type: String,
      required: true,
      trim: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    filePath: {
      type: String,
      trim: true,
      default: "",
    },
    fileType: {
      type: String,
      trim: true,
      default: "pdf",
      maxlength: 20,
    },
    fileSize: {
      type: Number,
      default: 0,
      min: 0,
    },
    atsScore: {
      type: Number,
      default: 80,
      min: 0,
      max: 100,
    },
    isPrimary: {
      type: Boolean,
      default: true,
    },
    source: {
      type: String,
      enum: ["upload", "builder"],
      default: "upload",
      index: true,
    },
    builderData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "resumes",
  }
);

module.exports = mongoose.models.Resume || mongoose.model("Resume", resumeSchema);
