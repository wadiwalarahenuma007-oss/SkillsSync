const multer = require("multer");
const path = require("path");
const fs = require("fs");

const uploadsDir = path.join(__dirname, "..", "uploads");
const mentorCertDir = path.join(uploadsDir, "mentor-certificates");
const mentorSamplesDir = path.join(uploadsDir, "mentor-samples");

[uploadsDir, mentorCertDir, mentorSamplesDir].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Existing profile picture uploader (preserved for backward compatibility)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueName =
      Date.now() +
      "-" +
      Math.round(Math.random() * 1e9) +
      path.extname(file.originalname);
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only JPG, PNG and WEBP images are allowed"), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

// Dedicated secure uploader for mentor certificate & portfolio work-sample files
const mentorStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    if (file.fieldname === "workSamples") {
      cb(null, mentorSamplesDir);
    } else {
      cb(null, mentorCertDir);
    }
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = [".pdf", ".jpg", ".jpeg", ".png", ".webp"].includes(ext)
      ? ext
      : "";
    const prefix = file.fieldname === "workSamples" ? "sample" : "cert";
    const uniqueName = `${prefix}-${Date.now()}-${Math.round(
      Math.random() * 1e9
    )}${safeExt}`;
    cb(null, uniqueName);
  },
});

const mentorFileFilter = (req, file, cb) => {
  const allowedMimes = [
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
  ];
  if (file.fieldname === "workSamples") {
    allowedMimes.push("image/webp");
  }

  const ext = path.extname(file.originalname || "").toLowerCase();
  const allowedExts =
    file.fieldname === "workSamples"
      ? [".pdf", ".jpg", ".jpeg", ".png", ".webp"]
      : [".pdf", ".jpg", ".jpeg", ".png"];

  if (allowedMimes.includes(file.mimetype) && allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        file.fieldname === "workSamples"
          ? "Work samples must be PDF, JPG, PNG, or WEBP files."
          : "Certificate file must be PDF, JPG, or PNG."
      ),
      false
    );
  }
};

const mentorUpload = multer({
  storage: mentorStorage,
  fileFilter: mentorFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max per file
    files: 6,
  },
});

module.exports = upload;
module.exports.upload = upload;
module.exports.mentorUpload = mentorUpload;
module.exports.MENTOR_CERT_DIR = mentorCertDir;
module.exports.MENTOR_SAMPLES_DIR = mentorSamplesDir;
