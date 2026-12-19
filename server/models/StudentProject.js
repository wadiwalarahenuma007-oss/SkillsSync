const mongoose = require("mongoose");

const studentProjectSchema = new mongoose.Schema(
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
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2500,
    },
    skillsUsed: {
      type: String,
      trim: true,
      default: "",
      maxlength: 400,
    },
    projectUrl: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500,
    },
  },
  {
    timestamps: true,
    collection: "studentprojects",
  }
);

module.exports =
  mongoose.models.StudentProject ||
  mongoose.model("StudentProject", studentProjectSchema);
