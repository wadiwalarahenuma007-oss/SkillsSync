import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  RiAwardLine,
  RiBriefcaseLine,
  RiUploadCloud2Line,
  RiCheckLine,
  RiTimeLine,
  RiErrorWarningLine,
  RiInformationLine,
  RiFileTextLine,
  RiLoader4Line,
} from "react-icons/ri";
import "../../styles/Student/BecomeMentor.css";
import { apiUrl } from "../../utils/api";

const STATUS_BADGE = {
  pending: { label: "Pending", color: "#fbbf24", bg: "rgba(245, 158, 11, 0.14)" },
  under_review: { label: "Under Review", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.14)" },
  approved: { label: "Verified", color: "#34d399", bg: "rgba(16, 185, 129, 0.14)" },
  rejected: { label: "Rejected", color: "#f87171", bg: "rgba(239, 68, 68, 0.14)" },
  more_info_required: { label: "More Information Required", color: "#c084fc", bg: "rgba(168, 85, 247, 0.16)" },
};

const BecomeMentor = () => {
  const [loading, setLoading] = useState(false);
  const [fetchingApp, setFetchingApp] = useState(true);
  const [existingApp, setExistingApp] = useState(null);
  const [verificationMethod, setVerificationMethod] = useState("certificate");
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const [formData, setFormData] = useState({
    skills: "",
    experience: "",
    qualification: "",
    teachingMode: "Online",
    language: "English",
    portfolio: "",
    linkedin: "",
    bio: "",
    // Option A: Professional Certificate
    certificateName: "",
    certificateId: "",
    issuingOrganization: "",
    issueDate: "",
    verificationUrl: "",
    skillCategory: "",
    // Option B: Self-Taught / Portfolio
    githubUrl: "",
    portfolioUrl: "",
    behanceOrOtherLinks: "",
    liveProjectLinks: "",
    projectDescriptions: "",
    relevantExperience: "",
    demoVideoUrl: "",
  });

  const [certificateFile, setCertificateFile] = useState(null);
  const [workSamples, setWorkSamples] = useState([]);

  const applyLoadedApplication = (app) => {
    setExistingApp(app);
    if (app) {
      setVerificationMethod(app.verificationMethod || "certificate");
      setFormData({
        skills: (app.skills || []).join(", "),
        experience: app.experience || "",
        qualification: app.qualification || "",
        teachingMode: app.teachingMode || "Online",
        language: app.language || "English",
        portfolio: app.portfolio || "",
        linkedin: app.linkedin || "",
        bio: app.bio || "",
        certificateName: app.certificateDetails?.certificateName || "",
        certificateId: app.certificateDetails?.certificateId || "",
        issuingOrganization: app.certificateDetails?.issuingOrganization || "",
        issueDate: app.certificateDetails?.issueDate
          ? String(app.certificateDetails.issueDate).slice(0, 10)
          : "",
        verificationUrl: app.certificateDetails?.verificationUrl || "",
        skillCategory: app.certificateDetails?.skillCategory || "",
        githubUrl: app.portfolioDetails?.githubUrl || "",
        portfolioUrl: app.portfolioDetails?.portfolioUrl || app.portfolio || "",
        behanceOrOtherLinks: app.portfolioDetails?.behanceOrOtherLinks || "",
        liveProjectLinks: (app.portfolioDetails?.liveProjectLinks || []).join("\n"),
        projectDescriptions: app.portfolioDetails?.projectDescriptions || "",
        relevantExperience: app.portfolioDetails?.relevantExperience || app.experience || "",
        demoVideoUrl: app.portfolioDetails?.demoVideoUrl || "",
      });
    }
  };

  const loadMyApplication = async () => {
    setFetchingApp(true);
    try {
      const res = await axios.get(apiUrl("/api/mentor/application/me"), {
        withCredentials: true,
      });
      applyLoadedApplication(res.data?.application || null);
    } catch (err) {
      console.error("Failed to fetch application status:", err);
    } finally {
      setFetchingApp(false);
    }
  };

  useEffect(() => {
    let active = true;
    axios
      .get(apiUrl("/api/mentor/application/me"), { withCredentials: true })
      .then((res) => {
        if (active) applyLoadedApplication(res.data?.application || null);
      })
      .catch((err) => {
        console.error("Failed to fetch application status:", err);
      })
      .finally(() => {
        if (active) setFetchingApp(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleCertificateFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setCertificateFile(null);
      return;
    }
    const allowed = ["application/pdf", "image/jpeg", "image/jpg", "image/png"];
    if (!allowed.includes(file.type)) {
      setFeedback({ type: "error", message: "Certificate file must be PDF, JPG, or PNG." });
      e.target.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFeedback({ type: "error", message: "Certificate file size must be 10MB or less." });
      e.target.value = "";
      return;
    }
    setFeedback({ type: "", message: "" });
    setCertificateFile(file);
  };

  const handleWorkSamplesChange = (e) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    const allowed = ["application/pdf", "image/jpeg", "image/jpg", "image/png", "image/webp"];
    for (const f of files) {
      if (!allowed.includes(f.type)) {
        setFeedback({ type: "error", message: "Work samples must be PDF, JPG, PNG, or WEBP." });
        return;
      }
      if (f.size > 10 * 1024 * 1024) {
        setFeedback({ type: "error", message: "Each work sample must be 10MB or less." });
        return;
      }
    }
    setFeedback({ type: "", message: "" });
    setWorkSamples(files);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback({ type: "", message: "" });

    if (!formData.skills.trim()) {
      setFeedback({ type: "error", message: "Please enter at least one skill you can teach." });
      return;
    }

    if (verificationMethod === "certificate") {
      if (!formData.certificateName.trim()) {
        setFeedback({ type: "error", message: "Please enter the certificate name." });
        return;
      }
      const hasExistingFile = Boolean(existingApp?.certificateDetails?.filePath);
      if (!certificateFile && !hasExistingFile && !formData.certificateId.trim()) {
        setFeedback({
          type: "error",
          message: "Please upload your certificate file (PDF, JPG, PNG) or enter a Certificate ID.",
        });
        return;
      }
    } else {
      const hasPortfolio =
        formData.githubUrl.trim() ||
        formData.portfolioUrl.trim() ||
        formData.behanceOrOtherLinks.trim() ||
        formData.liveProjectLinks.trim() ||
        formData.projectDescriptions.trim() ||
        workSamples.length > 0;
      if (!hasPortfolio) {
        setFeedback({
          type: "error",
          message:
            "Please provide at least one GitHub/portfolio/live project link, project description, or work sample.",
        });
        return;
      }
    }

    try {
      setLoading(true);
      const payload = new FormData();
      payload.append("verificationMethod", verificationMethod);
      payload.append(
        "skills",
        JSON.stringify(
          formData.skills
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );
      payload.append("experience", formData.experience);
      payload.append("qualification", formData.qualification);
      payload.append("teachingMode", formData.teachingMode);
      payload.append("language", formData.language);
      payload.append("portfolio", formData.portfolioUrl || formData.portfolio);
      payload.append("linkedin", formData.linkedin);
      payload.append("bio", formData.bio);

      if (verificationMethod === "certificate") {
        payload.append("certificateName", formData.certificateName);
        payload.append("certificateId", formData.certificateId);
        payload.append("issuingOrganization", formData.issuingOrganization);
        payload.append("issueDate", formData.issueDate);
        payload.append("verificationUrl", formData.verificationUrl);
        payload.append("skillCategory", formData.skillCategory);
        if (certificateFile) {
          payload.append("certificateFile", certificateFile);
        }
      } else {
        payload.append("githubUrl", formData.githubUrl);
        payload.append("portfolioUrl", formData.portfolioUrl);
        payload.append("behanceOrOtherLinks", formData.behanceOrOtherLinks);
        payload.append(
          "liveProjectLinks",
          JSON.stringify(
            formData.liveProjectLinks
              .split(/[\n,]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          )
        );
        payload.append("projectDescriptions", formData.projectDescriptions);
        payload.append("relevantExperience", formData.relevantExperience);
        payload.append("demoVideoUrl", formData.demoVideoUrl);
        for (const f of workSamples) {
          payload.append("workSamples", f);
        }
      }

      const res = await axios.post(apiUrl("/api/mentor/apply"), payload, {
        withCredentials: true,
        headers: { "Content-Type": "multipart/form-data" },
      });

      setFeedback({ type: "success", message: res.data.message });
      setCertificateFile(null);
      setWorkSamples([]);
      await loadMyApplication();
    } catch (error) {
      setFeedback({
        type: "error",
        message: error?.response?.data?.message || "Application submission failed.",
      });
    } finally {
      setLoading(false);
    }
  };

  const statusKey = existingApp?.status;
  const badge = STATUS_BADGE[statusKey] || null;
  const isLockedStatus = statusKey === "pending" || statusKey === "under_review" || statusKey === "approved";

  return (
    <div className="mentor-page">
      <div className="mentor-header">
        <h1>Become a Mentor</h1>
        <p>
          Verify your expertise with a professional certificate or showcase your self-taught portfolio.
        </p>
      </div>

      {fetchingApp ? (
        <div className="mentor-card" style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <RiLoader4Line size={22} style={{ animation: "spin 1s linear infinite" }} />
          <span>Checking application status...</span>
        </div>
      ) : (
        <>
          {/* Current Application Status Card */}
          {existingApp && badge && (
            <div
              className="mentor-card"
              style={{
                marginBottom: "1.5rem",
                borderColor: badge.color,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                  {statusKey === "approved" ? (
                    <RiCheckLine size={24} color={badge.color} />
                  ) : statusKey === "rejected" ? (
                    <RiErrorWarningLine size={24} color={badge.color} />
                  ) : statusKey === "more_info_required" ? (
                    <RiInformationLine size={24} color={badge.color} />
                  ) : (
                    <RiTimeLine size={24} color={badge.color} />
                  )}
                  <div>
                    <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>Current Verification Status</div>
                    <strong style={{ fontSize: "1.1rem", color: badge.color }}>
                      {existingApp.verificationStatus || badge.label}
                    </strong>
                  </div>
                </div>

                <span
                  style={{
                    padding: "0.35rem 0.9rem",
                    borderRadius: 9999,
                    background: badge.bg,
                    color: badge.color,
                    fontWeight: 700,
                    fontSize: "0.82rem",
                  }}
                >
                  {existingApp.verificationMethod === "portfolio"
                    ? "Self-Taught / Portfolio"
                    : "Professional Certificate"}
                </span>
              </div>

              {statusKey === "more_info_required" && existingApp.moreInfoMessage && (
                <div
                  style={{
                    marginTop: "1rem",
                    padding: "0.85rem 1rem",
                    borderRadius: 10,
                    background: "rgba(168, 85, 247, 0.12)",
                    border: "1px solid rgba(168, 85, 247, 0.35)",
                    color: "#e9d5ff",
                    fontSize: "0.9rem",
                  }}
                >
                  <strong>Admin requested additional information:</strong> {existingApp.moreInfoMessage}
                </div>
              )}

              {statusKey === "rejected" && existingApp.rejectionReason && (
                <div
                  style={{
                    marginTop: "1rem",
                    padding: "0.85rem 1rem",
                    borderRadius: 10,
                    background: "rgba(239, 68, 68, 0.12)",
                    border: "1px solid rgba(239, 68, 68, 0.35)",
                    color: "#fecaca",
                    fontSize: "0.9rem",
                  }}
                >
                  <strong>Rejection Reason:</strong> {existingApp.rejectionReason}
                </div>
              )}

              {statusKey === "approved" && (
                <div style={{ marginTop: "1rem" }}>
                  <Link to="/mentor" className="btn-primary">
                    Open Mentor Dashboard
                  </Link>
                </div>
              )}

              {(statusKey === "pending" || statusKey === "under_review") && (
                <p style={{ margin: "0.85rem 0 0", color: "#94a3b8", fontSize: "0.88rem" }}>
                  Your application is currently being reviewed by the SkillSync admin team. Mentor features will unlock once approved.
                </p>
              )}
            </div>
          )}

          {feedback.message && (
            <div
              style={{
                marginBottom: "1.25rem",
                padding: "0.9rem 1.1rem",
                borderRadius: 12,
                background:
                  feedback.type === "success"
                    ? "rgba(16, 185, 129, 0.14)"
                    : "rgba(239, 68, 68, 0.14)",
                border:
                  feedback.type === "success"
                    ? "1px solid rgba(16, 185, 129, 0.4)"
                    : "1px solid rgba(239, 68, 68, 0.4)",
                color: feedback.type === "success" ? "#6ee7b7" : "#fca5a5",
                fontWeight: 600,
              }}
            >
              {feedback.message}
            </div>
          )}

          {!isLockedStatus && (
            <form className="mentor-form" onSubmit={handleSubmit}>
              {/* Verification Method Selection */}
              <div className="mentor-card">
                <h3>Verification Method</h3>
                <div className="grid-2">
                  <button
                    type="button"
                    onClick={() => setVerificationMethod("certificate")}
                    style={{
                      textAlign: "left",
                      padding: "1.1rem",
                      borderRadius: 14,
                      cursor: "pointer",
                      border:
                        verificationMethod === "certificate"
                          ? "2px solid #8b5cf6"
                          : "1px solid rgba(148,163,184,0.25)",
                      background:
                        verificationMethod === "certificate"
                          ? "rgba(139, 92, 246, 0.14)"
                          : "rgba(255,255,255,0.02)",
                      color: "inherit",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", fontWeight: 700, fontSize: "1rem" }}>
                      <RiAwardLine size={20} color="#a78bfa" />
                      Option A: Professional Certificate
                    </div>
                    <p style={{ margin: "0.4rem 0 0", fontSize: "0.82rem", color: "#94a3b8" }}>
                      Upload a SkillSync or external course/professional certificate (PDF, JPG, PNG).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVerificationMethod("portfolio")}
                    style={{
                      textAlign: "left",
                      padding: "1.1rem",
                      borderRadius: 14,
                      cursor: "pointer",
                      border:
                        verificationMethod === "portfolio"
                          ? "2px solid #06b6d4"
                          : "1px solid rgba(148,163,184,0.25)",
                      background:
                        verificationMethod === "portfolio"
                          ? "rgba(6, 182, 212, 0.14)"
                          : "rgba(255,255,255,0.02)",
                      color: "inherit",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", fontWeight: 700, fontSize: "1rem" }}>
                      <RiBriefcaseLine size={20} color="#22d3ee" />
                      Option B: Self-Taught / Portfolio-Based
                    </div>
                    <p style={{ margin: "0.4rem 0 0", fontSize: "0.82rem", color: "#94a3b8" }}>
                      No formal certificate required. Submit GitHub, portfolio, live projects & work samples.
                    </p>
                  </button>
                </div>
              </div>

              {/* Option A: Professional Certificate Details */}
              {verificationMethod === "certificate" ? (
                <div className="mentor-card">
                  <h3>Professional Certificate Details</h3>

                  <div className="grid-2">
                    <div className="form-group">
                      <label>Certificate Name *</label>
                      <input
                        type="text"
                        name="certificateName"
                        placeholder="e.g. Full Stack Web Development"
                        value={formData.certificateName}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="form-group">
                      <label>Certificate ID</label>
                      <input
                        type="text"
                        name="certificateId"
                        placeholder="e.g. SS-2026-001245 or External ID"
                        value={formData.certificateId}
                        onChange={handleChange}
                      />
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="form-group">
                      <label>Issuing Organization</label>
                      <input
                        type="text"
                        name="issuingOrganization"
                        placeholder="e.g. SkillSync, Coursera, AWS, Google"
                        value={formData.issuingOrganization}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="form-group">
                      <label>Issue Date</label>
                      <input
                        type="date"
                        name="issueDate"
                        value={formData.issueDate}
                        onChange={handleChange}
                      />
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="form-group">
                      <label>Relevant Skill / Category</label>
                      <input
                        type="text"
                        name="skillCategory"
                        placeholder="e.g. Web Development, UI/UX, Data Science"
                        value={formData.skillCategory}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="form-group">
                      <label>Verification URL (if available)</label>
                      <input
                        type="url"
                        name="verificationUrl"
                        placeholder="https://..."
                        value={formData.verificationUrl}
                        onChange={handleChange}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Upload Certificate File (PDF, JPG, PNG · Max 10MB)</label>
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.75rem",
                        padding: "1rem",
                        borderRadius: 12,
                        border: "1px dashed rgba(139, 92, 246, 0.5)",
                        background: "rgba(139, 92, 246, 0.06)",
                        cursor: "pointer",
                      }}
                    >
                      <RiUploadCloud2Line size={24} color="#a78bfa" />
                      <span>
                        {certificateFile
                          ? `Selected: ${certificateFile.name}`
                          : existingApp?.certificateDetails?.originalFileName
                          ? `Current file: ${existingApp.certificateDetails.originalFileName} (click to replace)`
                          : "Choose certificate file (PDF, JPG, PNG)"}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                        onChange={handleCertificateFileChange}
                        style={{ display: "none" }}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                /* Option B: Self-Taught / Portfolio-Based Verification */
                <div className="mentor-card">
                  <h3>Self-Taught / Portfolio Verification</h3>

                  <div className="grid-2">
                    <div className="form-group">
                      <label>GitHub Profile</label>
                      <input
                        type="url"
                        name="githubUrl"
                        placeholder="https://github.com/username"
                        value={formData.githubUrl}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="form-group">
                      <label>Portfolio Website</label>
                      <input
                        type="url"
                        name="portfolioUrl"
                        placeholder="https://yourportfolio.com"
                        value={formData.portfolioUrl}
                        onChange={handleChange}
                      />
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="form-group">
                      <label>Behance / Dribbble / Other Portfolio Link</label>
                      <input
                        type="url"
                        name="behanceOrOtherLinks"
                        placeholder="https://behance.net/..."
                        value={formData.behanceOrOtherLinks}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="form-group">
                      <label>Optional Demo Video Link</label>
                      <input
                        type="url"
                        name="demoVideoUrl"
                        placeholder="https://youtube.com/... or Loom link"
                        value={formData.demoVideoUrl}
                        onChange={handleChange}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Live Project Links (one per line or comma-separated)</label>
                    <textarea
                      rows="3"
                      name="liveProjectLinks"
                      placeholder={"https://project-one.vercel.app\nhttps://project-two.netlify.app"}
                      value={formData.liveProjectLinks}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="form-group">
                    <label>Project Descriptions</label>
                    <textarea
                      rows="4"
                      name="projectDescriptions"
                      placeholder="Describe the architecture, technologies used, and your role in these projects..."
                      value={formData.projectDescriptions}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="form-group">
                    <label>Relevant Self-Taught / Industry Experience</label>
                    <textarea
                      rows="3"
                      name="relevantExperience"
                      placeholder="Freelance work, open-source contributions, production apps built..."
                      value={formData.relevantExperience}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="form-group">
                    <label>Work Samples or Screenshots (optional, up to 5 files · PDF, JPG, PNG, WEBP)</label>
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.75rem",
                        padding: "1rem",
                        borderRadius: 12,
                        border: "1px dashed rgba(6, 182, 212, 0.5)",
                        background: "rgba(6, 182, 212, 0.06)",
                        cursor: "pointer",
                      }}
                    >
                      <RiFileTextLine size={24} color="#22d3ee" />
                      <span>
                        {workSamples.length > 0
                          ? `${workSamples.length} file(s) selected: ${workSamples.map((f) => f.name).join(", ")}`
                          : "Upload project screenshots or PDF case studies"}
                      </span>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
                        onChange={handleWorkSamplesChange}
                        style={{ display: "none" }}
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Skills & Teaching Profile */}
              <div className="mentor-card">
                <h3>Skills & Expertise</h3>

                <div className="form-group">
                  <label>Skills You Can Teach (comma-separated) *</label>
                  <input
                    type="text"
                    name="skills"
                    placeholder="React, Node.js, MongoDB"
                    value={formData.skills}
                    onChange={handleChange}
                  />
                </div>

                <div className="grid-2">
                  <div className="form-group">
                    <label>Experience</label>
                    <input
                      type="text"
                      name="experience"
                      placeholder="2 Years"
                      value={formData.experience}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="form-group">
                    <label>Qualification (optional for self-taught)</label>
                    <input
                      type="text"
                      name="qualification"
                      placeholder="BCA / Self-Taught Engineer"
                      value={formData.qualification}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              </div>

              <div className="mentor-card">
                <h3>Teaching Preferences & Bio</h3>

                <div className="grid-2">
                  <div className="form-group">
                    <label>Teaching Mode</label>
                    <select name="teachingMode" value={formData.teachingMode} onChange={handleChange}>
                      <option>Online</option>
                      <option>Offline</option>
                      <option>Both</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Language</label>
                    <select name="language" value={formData.language} onChange={handleChange}>
                      <option>English</option>
                      <option>Hindi</option>
                      <option>Gujarati</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>LinkedIn Link</label>
                  <input
                    type="url"
                    name="linkedin"
                    placeholder="https://linkedin.com/in/..."
                    value={formData.linkedin}
                    onChange={handleChange}
                  />
                </div>

                <div className="form-group">
                  <label>Mentor Bio</label>
                  <textarea
                    rows="4"
                    name="bio"
                    placeholder="Tell students about your teaching approach and expertise..."
                    value={formData.bio}
                    onChange={handleChange}
                  />
                </div>
              </div>

              <div className="mentor-note">
                Your submission will be verified by an administrator before mentor access is enabled.
              </div>

              <button className="submit-btn" disabled={loading}>
                {loading
                  ? "Submitting..."
                  : existingApp
                  ? "Resubmit Application"
                  : "Submit Application"}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
};

export default BecomeMentor;
