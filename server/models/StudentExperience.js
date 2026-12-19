const mongoose = require("mongoose");

const studentExperienceSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    company: {
      type: String,
      trim: true,
      default: "",
      maxlength: 200,
    },
    location: {
      type: String,
      trim: true,
      default: "",
      maxlength: 160,
    },
    startDate: {
      type: String,
      trim: true,
      default: "",
      maxlength: 40,
    },
    endDate: {
      type: String,
      trim: true,
      default: "",
      maxlength: 40,
    },
    isCurrent: {
      type: Boolean,
      default: false,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },
  },
  {
    timestamps: true,
    collection: "studentexperiences",
  }
);

module.exports =
  mongoose.models.StudentExperience ||
  mongoose.model("StudentExperience", studentExperienceSchema);
