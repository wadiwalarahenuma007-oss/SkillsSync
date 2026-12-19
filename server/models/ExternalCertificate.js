const mongoose = require("mongoose");

const externalCertificateSchema = new mongoose.Schema(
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
    issuingOrganization: {
      type: String,
      trim: true,
      default: "",
      maxlength: 200,
    },
    issueDate: {
      type: String,
      trim: true,
      default: "",
      maxlength: 40,
    },
    credentialId: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },
    credentialUrl: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500,
    },
  },
  {
    timestamps: true,
    collection: "externalcertificates",
  }
);

module.exports =
  mongoose.models.ExternalCertificate ||
  mongoose.model("ExternalCertificate", externalCertificateSchema);
