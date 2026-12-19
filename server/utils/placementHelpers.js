const path = require("path");
const fs = require("fs");
const Job = require("../models/Job");
const Resume = require("../models/Resume");

const UPLOADS_ROOT = path.resolve(__dirname, "..", "uploads");
const RESUMES_DIR = path.join(UPLOADS_ROOT, "resumes");
const COMPANY_ASSETS_DIR = path.join(UPLOADS_ROOT, "company-assets");

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseSkillsList(input) {
  if (Array.isArray(input)) {
    return input.map((s) => String(s || "").trim()).filter(Boolean);
  }
  return String(input || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatSkillsCsv(user) {
  if (!user) return "";
  if (Array.isArray(user.careerSkills) && user.careerSkills.length > 0) {
    return user.careerSkills.join(", ");
  }
  if (Array.isArray(user.skills_offered) && user.skills_offered.length > 0) {
    return user.skills_offered.join(", ");
  }
  return "";
}

function resolveUploadFile(subDir, storedName) {
  const safeName = path.basename(String(storedName || "").trim());
  if (!safeName) return null;
  const fullPath = path.resolve(UPLOADS_ROOT, subDir, safeName);
  if (!fullPath.startsWith(path.resolve(UPLOADS_ROOT, subDir))) return null;
  return fs.existsSync(fullPath) ? fullPath : null;
}

function resolveResumeFilePath(resumeOrName) {
  if (!resumeOrName) return null;
  if (typeof resumeOrName === "string") {
    return resolveUploadFile("resumes", resumeOrName);
  }
  if (resumeOrName.filePath && fs.existsSync(resumeOrName.filePath)) {
    return resumeOrName.filePath;
  }
  if (resumeOrName.storedName) {
    return resolveUploadFile("resumes", resumeOrName.storedName);
  }
  return null;
}

function getProfileCompletion(user, counts = {}) {
  let score = 0;
  if (user?.name) score += 20;
  if (user?.email) score += 15;
  if (user?.phone) score += 10;
  if (user?.course) score += 10;
  if (user?.location) score += 10;
  if (formatSkillsCsv(user)) score += 15;
  if (user?.bio) score += 10;
  if ((counts.resumes || 0) > 0 || user?.resumeFilename) score += 10;
  return Math.min(100, score);
}

function timeAgo(value) {
  if (!value) return "Recently";
  const ts = new Date(value).getTime();
  if (Number.isNaN(ts)) return "Recently";
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(ts).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function shortCount(n) {
  const num = Number(n || 0);
  if (num >= 1000) {
    const val = (num / 1000).toFixed(1).replace(/\.0$/, "");
    return `${val}k+`;
  }
  return String(num);
}

function todayYMD() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function parseSalaryMonthly(salaryStr) {
  const raw = String(salaryStr || "").toLowerCase().trim();
  if (!raw) return 0;
  const nums = raw.match(/\d+(\.\d+)?/g);
  if (!nums || nums.length === 0) return 0;
  let val = parseFloat(nums[0]) || 0;
  if (raw.includes("lpa") || raw.includes("lac") || raw.includes("lakh")) {
    val = (val * 100000) / 12;
  } else if (raw.includes("k")) {
    val = val * 1000;
  } else if (raw.includes("year") || raw.includes("annum") || raw.includes("/yr")) {
    val = val / 12;
  }
  return Math.round(val);
}

function jobFiltersFromQuery(query = {}) {
  const search = String(query.search || query.q || "").trim();
  const type = String(query.type || query.employmentType || "").trim();
  const workMode = String(query.workMode || query.work_mode || "").trim();
  const location = String(query.location || "").trim();
  const salaryMin = parseInt(query.salaryMin || query.salary_min || "0", 10) || 0;
  const department = String(query.department || "").trim();
  const sort = String(query.sort || "newest").trim();
  return { search, type, workMode, location, salaryMin, department, sort };
}

function buildJobMongoFilter(filters) {
  const mongo = { status: "active" };
  if (filters.search) {
    const rx = new RegExp(escapeRegex(filters.search), "i");
    mongo.$or = [
      { title: rx },
      { companyName: rx },
      { department: rx },
      { skills: rx },
      { description: rx },
    ];
  }
  if (filters.type) mongo.employmentType = new RegExp(`^${escapeRegex(filters.type)}$`, "i");
  if (filters.workMode) mongo.workMode = new RegExp(`^${escapeRegex(filters.workMode)}$`, "i");
  if (filters.location) mongo.location = new RegExp(escapeRegex(filters.location), "i");
  if (filters.department) mongo.department = new RegExp(escapeRegex(filters.department), "i");
  return mongo;
}

function applyPostQueryJobFilters(jobs, filters) {
  let out = [...jobs];
  if (filters.salaryMin > 0) {
    out = out.filter((j) => parseSalaryMonthly(j.salary) >= filters.salaryMin);
  }
  if (filters.sort === "salary_high" || filters.sort === "salary") {
    out.sort((a, b) => parseSalaryMonthly(b.salary) - parseSalaryMonthly(a.salary));
  } else if (filters.sort === "deadline") {
    out.sort((a, b) => {
      const da = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      return da - db;
    });
  } else {
    out.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
  return out;
}

async function getCategoryCounts() {
  const rows = await Job.aggregate([
    { $match: { status: "active" } },
    { $group: { _id: "$department", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);
  return rows
    .filter((r) => r._id)
    .map((r) => ({ category: r._id, count: r.count }));
}

async function countActiveJobsMatching(words = []) {
  if (!words.length) return 0;
  const rx = new RegExp(words.map(escapeRegex).join("|"), "i");
  return Job.countDocuments({
    status: "active",
    $or: [{ title: rx }, { department: rx }, { skills: rx }, { description: rx }],
  });
}

function skillDemandPercent(studentSkillsInput, allJobs = []) {
  const userSkills = parseSkillsList(studentSkillsInput).map((s) => s.toLowerCase());
  if (!userSkills.length || !allJobs.length) return [];
  const counts = {};
  for (const skill of userSkills) counts[skill] = 0;

  for (const job of allJobs) {
    const jobText = `${job.title || ""} ${job.skills ? job.skills.join(" ") : ""} ${job.requirements || ""}`.toLowerCase();
    for (const skill of userSkills) {
      if (jobText.includes(skill)) counts[skill] += 1;
    }
  }

  return userSkills.map((skill) => ({
    skill,
    jobsMatching: counts[skill],
    demandPercent: Math.round((counts[skill] / Math.max(1, allJobs.length)) * 100),
  }));
}

async function getPrimaryResumeForStudent(studentId) {
  return Resume.findOne({ user: studentId }).sort({ isPrimary: -1, createdAt: -1 }).lean();
}

function adminPct(part, whole) {
  if (!whole || whole <= 0) return 0;
  return Math.min(100, Math.round((part / whole) * 100));
}

async function adminGrowthPct(Model, dateField = "createdAt", baseFilter = {}) {
  const now = new Date();
  const startThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const [thisMonth, lastMonth] = await Promise.all([
    Model.countDocuments({ ...baseFilter, [dateField]: { $gte: startThisMonth } }),
    Model.countDocuments({ ...baseFilter, [dateField]: { $gte: startLastMonth, $lt: startThisMonth } }),
  ]);

  if (lastMonth === 0) return thisMonth > 0 ? 100 : 0;
  return Math.round(((thisMonth - lastMonth) / lastMonth) * 100);
}

function serializeJob(job, companyProfile = null) {
  if (!job) return null;
  return {
    id: String(job._id),
    _id: job._id,
    companyId: job.company ? String(job.company) : "",
    companyName: job.companyName || companyProfile?.companyName || "",
    companyLogo: companyProfile?.logoUrl || "",
    companyLocation: companyProfile?.location || "",
    title: job.title,
    department: job.department || "",
    location: job.location || "",
    employmentType: job.employmentType || "",
    workMode: job.workMode || "",
    salary: job.salary || "",
    experience: job.experience || "",
    skills: Array.isArray(job.skills) ? job.skills : parseSkillsList(job.skills),
    description: job.description || "",
    requirements: job.requirements || "",
    responsibilities: job.responsibilities || "",
    deadline: job.deadline || null,
    status: job.status || "active",
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    postedAgo: timeAgo(job.createdAt),
  };
}

const SKILL_ALIASES = {
  reactjs: "react",
  "react.js": "react",
  "react js": "react",
  nodejs: "node",
  "node.js": "node",
  "node js": "node",
  expressjs: "express",
  "express.js": "express",
  nextjs: "next",
  "next.js": "next",
  vuejs: "vue",
  "vue.js": "vue",
  tailwindcss: "tailwind",
  "tailwind css": "tailwind",
  html5: "html",
  css3: "css",
  cpp: "c++",
  "c sharp": "c#",
  csharp: "c#",
  mongo: "mongodb",
  "mongo db": "mongodb",
  postgres: "postgresql",
  js: "javascript",
  ts: "typescript",
  py: "python",
  uiux: "ui/ux",
  "ui / ux": "ui/ux",
  "ui ux": "ui/ux",
  "web-designing": "web design",
  "web designing": "web design",
};

function normalizeSkillToken(raw) {
  const cleaned = String(raw || "")
    .toLowerCase()
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";
  return SKILL_ALIASES[cleaned] || cleaned;
}

function getAllStudentSkills(user) {
  if (!user) return [];
  const raw = [
    user.primarySkill,
    ...parseSkillsList(user.careerSkills),
    ...parseSkillsList(user.skills_offered),
    ...parseSkillsList(user.skills_wanted),
  ];
  const seen = new Set();
  const unique = [];
  for (const item of raw) {
    const clean = String(item || "").trim();
    const norm = normalizeSkillToken(clean);
    if (clean && norm && !seen.has(norm)) {
      seen.add(norm);
      unique.push(clean);
    }
  }
  return unique;
}

function buildWordBoundaryRegex(term) {
  return new RegExp(`(^|[^a-z0-9+#.])${escapeRegex(term)}([^a-z0-9+#.]|$)`, "i");
}

function recommendJobsBySkills(jobs = [], user, limit = 6) {
  const studentSkills = getAllStudentSkills(user);
  const studentNorms = studentSkills.map((s) => ({
    label: s,
    norm: normalizeSkillToken(s),
  }));

  if (studentNorms.length === 0) {
    return {
      studentSkills,
      recommendationMode: "no_skills",
      recommendedJobs: jobs.slice(0, limit).map((j) => ({
        ...serializeJob(j),
        matchedSkills: [],
        matchScore: 0,
      })),
    };
  }

  const scored = jobs.map((job) => {
    const jobSkills = Array.isArray(job.skills) ? job.skills : parseSkillsList(job.skills);
    const titleLower = String(job.title || "").toLowerCase();
    const matchedLabels = [];
    const matchedNorms = new Set();

    for (const js of jobSkills) {
      const jsNorm = normalizeSkillToken(js);
      if (!jsNorm) continue;
      if (studentNorms.some((sn) => sn.norm === jsNorm) && !matchedNorms.has(jsNorm)) {
        matchedNorms.add(jsNorm);
        matchedLabels.push(js);
      }
    }

    for (const sn of studentNorms) {
      if (!matchedNorms.has(sn.norm) && sn.norm.length >= 2) {
        if (buildWordBoundaryRegex(sn.norm).test(titleLower)) {
          matchedNorms.add(sn.norm);
          matchedLabels.push(sn.label);
        }
      }
    }

    const totalRef = Math.max(jobSkills.length, matchedLabels.length, 1);
    const matchScore =
      matchedLabels.length > 0
        ? Math.min(100, Math.round((matchedLabels.length / totalRef) * 100))
        : 0;

    return {
      job,
      matchedSkills: matchedLabels,
      matchCount: matchedLabels.length,
      matchScore,
    };
  });

  const matchedOnly = scored
    .filter((entry) => entry.matchCount > 0)
    .sort((a, b) => {
      if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return new Date(b.job.createdAt || 0) - new Date(a.job.createdAt || 0);
    });

  if (matchedOnly.length > 0) {
    return {
      studentSkills,
      recommendationMode: "skills_matched",
      recommendedJobs: matchedOnly.slice(0, limit).map((entry) => ({
        ...serializeJob(entry.job),
        matchedSkills: entry.matchedSkills,
        matchScore: entry.matchScore,
      })),
    };
  }

  return {
    studentSkills,
    recommendationMode: "no_matches",
    recommendedJobs: [],
  };
}

module.exports = {
  UPLOADS_ROOT,
  RESUMES_DIR,
  COMPANY_ASSETS_DIR,
  ensureDir,
  escapeRegex,
  parseSkillsList,
  formatSkillsCsv,
  resolveUploadFile,
  resolveResumeFilePath,
  getProfileCompletion,
  timeAgo,
  shortCount,
  todayYMD,
  parseSalaryMonthly,
  jobFiltersFromQuery,
  buildJobMongoFilter,
  applyPostQueryJobFilters,
  getCategoryCounts,
  countActiveJobsMatching,
  skillDemandPercent,
  getPrimaryResumeForStudent,
  adminPct,
  adminGrowthPct,
  serializeJob,
  normalizeSkillToken,
  getAllStudentSkills,
  recommendJobsBySkills,
};
