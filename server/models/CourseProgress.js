const mongoose = require("mongoose");

const courseProgressSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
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
    instructor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    instructorName: {
      type: String,
      default: "SkillSync Instructor",
      trim: true,
    },
    instructorDesignation: {
      type: String,
      default: "Course Instructor",
      trim: true,
    },
    totalSessions: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedSessions: {
      type: Number,
      default: 0,
      min: 0,
    },
    passedTests: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Trusted server-recorded progress awarded by an assigned mentor or admin (0-100)
    mentorAwardedProgress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    // Server-computed authoritative percentage (0-100)
    progressPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    enrolledAt: {
      type: Date,
      default: Date.now,
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

courseProgressSchema.index({ student: 1, courseKey: 1 }, { unique: true });

module.exports = mongoose.model("CourseProgress", courseProgressSchema);
