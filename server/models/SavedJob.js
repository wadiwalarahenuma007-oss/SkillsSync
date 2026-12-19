const mongoose = require("mongoose");

const savedJobSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: true,
      index: true,
    },
    savedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: "savedjobs",
  }
);

savedJobSchema.index({ student: 1, job: 1 }, { unique: true });

module.exports =
  mongoose.models.SavedJob || mongoose.model("SavedJob", savedJobSchema);
