const multer = require("multer");
const path = require("path");
const fs = require("fs");

const uploadsDir = path.join(__dirname, "..", "uploads");
const mentorCertDir = path.join(uploadsDir, "mentor-certificates");
const mentorSamplesDir = path.join(uploadsDir, "mentor-samples");
const resumesDir = path.join(uploadsDir, "resumes");
const analyzerTempDir = path.join(uploadsDir, "analyzer-temp");
const companyAssetsDir = path.join(uploadsDir, "company-assets");

[uploadsDir, mentorCertDir, mentorSamplesDir, resumesDir, analyzerTempDir, companyAssetsDir].forEach((dir) => {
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

// Dedicated uploader for student resumes (PDF, DOC, DOCX up to 5MB)
const resumeStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, resumesDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = [".pdf", ".doc", ".docx"].includes(ext) ? ext : ".pdf";
    const userId = req.user && req.user._id ? String(req.user._id) : "user";
    const uniqueName = `resume-${userId}-${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
    cb(null, uniqueName);
  },
});

const resumeFileFilter = (req, file, cb) => {
  const allowedMimes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];
  const ext = path.extname(file.originalname || "").toLowerCase();
  const allowedExts = [".pdf", ".doc", ".docx"];

  if (allowedMimes.includes(file.mimetype) && allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error("Resume must be a PDF, DOC, or DOCX file."), false);
  }
};

const resumeUpload = multer({
  storage: resumeStorage,
  fileFilter: resumeFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
    files: 1,
  },
});

// Dedicated temporary uploader strictly for AI Resume Analyzer (PDF & DOCX only, max 5MB)
const analyzerTempStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, analyzerTempDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = [".pdf", ".docx"].includes(ext) ? ext : ".pdf";
    const userId = req.user && req.user._id ? String(req.user._id) : "user";
    const uniqueName = `analyze-${userId}-${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
    cb(null, uniqueName);
  },
});

const analyzerFileFilter = (req, file, cb) => {
  const allowedMimes = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];
  const ext = path.extname(file.originalname || "").toLowerCase();
  const allowedExts = [".pdf", ".docx"];

  if (allowedMimes.includes(file.mimetype) && allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error("Resume must be a PDF or DOCX file."), false);
  }
};

const resumeAnalyzerUpload = multer({
  storage: analyzerTempStorage,
  fileFilter: analyzerFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
    files: 1,
  },
});

// Dedicated uploader for company profile logos/banners (JPG, PNG, WEBP up to 5MB)
const companyAssetStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, companyAssetsDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".png";
    const userId = req.user && req.user._id ? String(req.user._id) : "company";
    const uniqueName = `company-${userId}-${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
    cb(null, uniqueName);
  },
});

const companyAssetFileFilter = (req, file, cb) => {
  const allowedMimes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
  const ext = path.extname(file.originalname || "").toLowerCase();
  const allowedExts = [".jpg", ".jpeg", ".png", ".webp"];

  if (allowedMimes.includes(file.mimetype) && allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error("Company asset must be a JPG, PNG, or WEBP image."), false);
  }
};

const companyAssetUpload = multer({
  storage: companyAssetStorage,
  fileFilter: companyAssetFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
    files: 1,
  },
});

module.exports = upload;
module.exports.upload = upload;
module.exports.mentorUpload = mentorUpload;
module.exports.resumeUpload = resumeUpload;
module.exports.resumeAnalyzerUpload = resumeAnalyzerUpload;
module.exports.companyAssetUpload = companyAssetUpload;
module.exports.MENTOR_CERT_DIR = mentorCertDir;
module.exports.MENTOR_SAMPLES_DIR = mentorSamplesDir;
module.exports.RESUMES_DIR = resumesDir;
module.exports.ANALYZER_TEMP_DIR = analyzerTempDir;
module.exports.COMPANY_ASSETS_DIR = companyAssetsDir;
