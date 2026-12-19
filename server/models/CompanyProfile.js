const mongoose = require("mongoose");

const companyProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    industry: {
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
    website: {
      type: String,
      trim: true,
      default: "",
      maxlength: 300,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 4000,
    },
    companySize: {
      type: String,
      trim: true,
      default: "",
      maxlength: 80,
    },
    foundedYear: {
      type: String,
      trim: true,
      default: "",
      maxlength: 16,
    },
    phone: {
      type: String,
      trim: true,
      default: "",
      maxlength: 40,
    },
    logoUrl: {
      type: String,
      trim: true,
      default: "",
    },
    isVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "companyprofiles",
  }
);

module.exports =
  mongoose.models.CompanyProfile ||
  mongoose.model("CompanyProfile", companyProfileSchema);
