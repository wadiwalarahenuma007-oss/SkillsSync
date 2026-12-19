const mongoose = require("mongoose");

const studentEducationSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    institution: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    degree: {
      type: String,
      trim: true,
      default: "",
      maxlength: 160,
    },
    fieldOfStudy: {
      type: String,
      trim: true,
      default: "",
      maxlength: 160,
    },
    startYear: {
      type: String,
      trim: true,
      default: "",
      maxlength: 20,
    },
    endYear: {
      type: String,
      trim: true,
      default: "",
      maxlength: 20,
    },
    grade: {
      type: String,
      trim: true,
      default: "",
      maxlength: 40,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1500,
    },
  },
  {
    timestamps: true,
    collection: "studenteducations",
  }
);

module.exports =
  mongoose.models.StudentEducation ||
  mongoose.model("StudentEducation", studentEducationSchema);
