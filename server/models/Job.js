const mongoose = require("mongoose");

const jobSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    companyName: {
      type: String,
      trim: true,
      default: "",
      maxlength: 200,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    department: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },
    location: {
      type: String,
      trim: true,
      default: "",
      maxlength: 160,
    },
    employmentType: {
      type: String,
      trim: true,
      default: "Full Time",
      maxlength: 80,
    },
    workMode: {
      type: String,
      trim: true,
      default: "On-site",
      maxlength: 80,
    },
    salary: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },
    experience: {
      type: String,
      trim: true,
      default: "",
      maxlength: 80,
    },
    skills: {
      type: [String],
      default: [],
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    requirements: {
      type: String,
      trim: true,
      default: "",
    },
    responsibilities: {
      type: String,
      trim: true,
      default: "",
    },
    deadline: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ["active", "draft", "closed"],
      default: "active",
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "jobs",
  }
);

jobSchema.index({ status: 1, createdAt: -1 });
jobSchema.index({ title: "text", companyName: "text", skills: "text" });

module.exports = mongoose.models.Job || mongoose.model("Job", jobSchema);
