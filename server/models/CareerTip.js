const mongoose = require("mongoose");

const careerTipSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    category: {
      type: String,
      trim: true,
      default: "Career Growth",
      maxlength: 80,
    },
    summary: {
      type: String,
      trim: true,
      default: "",
      maxlength: 600,
    },
    content: {
      type: String,
      trim: true,
      default: "",
    },
    readTime: {
      type: String,
      trim: true,
      default: "5 min read",
      maxlength: 40,
    },
    author: {
      type: String,
      trim: true,
      default: "SkillSync Career Team",
      maxlength: 120,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "careertips",
  }
);

module.exports =
  mongoose.models.CareerTip || mongoose.model("CareerTip", careerTipSchema);
