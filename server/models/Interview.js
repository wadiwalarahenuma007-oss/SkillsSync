const mongoose = require("mongoose");

const interviewSchema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: true,
      index: true,
    },
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: true,
      index: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    interviewDate: {
      type: String,
      required: true,
      trim: true,
    },
    interviewTime: {
      type: String,
      required: true,
      trim: true,
    },
    interviewType: {
      type: String,
      trim: true,
      default: "Online Video",
      maxlength: 80,
    },
    meetingLink: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500,
    },
    interviewerName: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },
    notes: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },
    status: {
      type: String,
      enum: ["upcoming", "completed", "cancelled", "rescheduled"],
      default: "upcoming",
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "interviews",
  }
);

module.exports =
  mongoose.models.Interview || mongoose.model("Interview", interviewSchema);
