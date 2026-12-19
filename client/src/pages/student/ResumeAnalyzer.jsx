import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  RiAlertLine,
  RiArrowRightLine,
  RiAwardLine,
  RiBriefcaseLine,
  RiCheckDoubleLine,
  RiCloseLine,
  RiCpuLine,
  RiErrorWarningLine,
  RiFileEditLine,
  RiFileTextLine,
  RiLightbulbLine,
  RiShieldCheckLine,
  RiSparklingLine,
  RiUploadCloud2Line,
} from "react-icons/ri";
import { apiClient, getErrorMessage } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";
import "./ResumeAnalyzer.css";

const ROLE_PRESETS = [
  "Frontend Developer",
  "Backend Developer",
  "Full Stack Developer",
  "Data Analyst",
  "Software Engineer",
];

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

function validateResumeFile(file) {
  if (!file) return "Please select a PDF or DOCX resume file.";
  const name = String(file.name || "").toLowerCase();
  const validExt = name.endsWith(".pdf") || name.endsWith(".docx");
  const validMime = !file.type || ALLOWED_MIME_TYPES.includes(file.type);
  if (!validExt || !validMime) {
    return "Unsupported format. Please upload a PDF or DOCX file only.";
  }
  if (file.size === 0) {
    return "The selected file is empty. Please choose a valid resume.";
  }
  if (file.size > MAX_BYTES) {
    return "File exceeds the 5 MB size limit. Please upload a smaller PDF or DOCX file.";
  }
  return null;
}

function getScoreTone(score) {
  if (score >= 80) return { label: "Strong", stroke: "#10b981", badge: "badge-green" };
  if (score >= 60) return { label: "Moderate", stroke: "#06b6d4", badge: "badge-cyan" };
  return { label: "Needs Work", stroke: "#f59e0b", badge: "badge-yellow" };
}

const ResumeAnalyzer = () => {
  const fileInputRef = useRef(null);

  const [statusLoading, setStatusLoading] = useState(true);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [aiProvider, setAiProvider] = useState(null);

  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [targetJobRole, setTargetJobRole] = useState("");

  const [analyzing, setAnalyzing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [banner, setBanner] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    apiClient
      .get(apiUrl("/api/placement/resume-analyzer/status"))
      .then((res) => {
        if (!active) return;
        setAiConfigured(Boolean(res.data?.configured));
        setAiProvider(res.data?.provider || null);
      })
      .catch(() => {
        if (active) setAiConfigured(false);
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const pickFile = (candidate) => {
    if (!candidate) return;
    const errMsg = validateResumeFile(candidate);
    if (errMsg) {
      setBanner({ type: "error", text: errMsg });
      toast.error(errMsg);
      return;
    }
    setBanner(null);
    setFile(candidate);
  };

  const handleClearFile = () => {
    setFile(null);
    setUploadProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    const errMsg = validateResumeFile(file);
    if (errMsg) {
      setBanner({ type: "error", text: errMsg });
      toast.error(errMsg);
      return;
    }

    setBanner(null);
    setResult(null);
    setAnalyzing(true);
    setUploadProgress(8);

    try {
      const formData = new FormData();
      formData.append("resume", file);
      if (targetJobRole.trim()) {
        formData.append("targetJobRole", targetJobRole.trim());
      }

      const res = await apiClient.post(apiUrl("/api/placement/resume-analyzer/analyze"), formData, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(85, Math.max(15, Math.round((evt.loaded * 85) / evt.total)));
            setUploadProgress(pct);
          }
        },
      });

      setUploadProgress(100);
      setResult(res.data);
      const okMsg = "AI resume analysis completed.";
      setBanner({ type: "success", text: okMsg });
      toast.success(okMsg);
    } catch (err) {
      const errCode = err?.response?.data?.code;
      if (errCode === "AI_NOT_CONFIGURED") {
        setAiConfigured(false);
      }
      const msg = getErrorMessage(err, "Could not analyze this resume. Please try again.");
      setBanner({ type: "error", text: msg });
      toast.error(msg);
      setUploadProgress(0);
    } finally {
      setAnalyzing(false);
    }
  };

  const analysis = result?.analysis || null;
  const fileMeta = result?.fileMeta || null;
  const scoreTone = getScoreTone(analysis?.overallScore ?? 0);
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - ((analysis?.overallScore ?? 0) / 100) * ringCircumference;

  return (
    <div className="career-page">
      {/* Header */}
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SKILLSYNC RESUME STUDIO</p>
          <h1 className="career-title">AI Resume Analyzer</h1>
          <p className="career-subtitle">
            Upload your PDF or DOCX resume to check ATS compatibility, extracted skills, skill gaps, and actionable improvements.
          </p>
        </div>

        <div className="career-header-actions">
          <Link to="/resume-studio" className="btn-secondary">
            <RiFileEditLine /> Create Resume
          </Link>
        </div>
      </div>

      {/* Missing AI configuration banner */}
      {!statusLoading && !aiConfigured && (
        <div className="career-banner error" role="alert">
          <div>
            <strong>AI Analysis Not Configured:</strong> No AI provider key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, or `GROQ_API_KEY`) is configured on the SkillSync server. Uploaded files can still be validated, and once an administrator configures a server AI key, full AI scoring and recommendations will run automatically.
          </div>
        </div>
      )}

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="ra-layout">
        {/* Upload & Target Role Form */}
        <form className="ra-upload-card" onSubmit={handleAnalyze}>
          <div>
            <h2 className="ra-card-title">
              <RiSparklingLine color="#a78bfa" /> Upload Existing Resume
            </h2>
            <p className="career-subtitle" style={{ marginTop: "0.2rem" }}>
              Supported formats: <strong>PDF</strong> and <strong>DOCX</strong> (max 5 MB). Uploaded files are deleted immediately after analysis for privacy.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            style={{ display: "none" }}
            aria-label="Upload resume file"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />

          <div
            role="button"
            tabIndex={0}
            className={`ra-dropzone ${dragging ? "dragging" : ""}`}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pickFile(e.dataTransfer.files?.[0]);
            }}
          >
            <span className="ra-drop-icon">
              <RiUploadCloud2Line />
            </span>
            <div>
              <strong style={{ color: "var(--text-primary)", fontSize: "0.98rem" }}>
                Drag & drop your resume here
              </strong>
              <p style={{ margin: "0.2rem 0 0", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                or click to browse a PDF or DOCX file from your device
              </p>
            </div>
            <button
              type="button"
              className="career-btn-sm primary"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
            >
              Browse Files
            </button>
          </div>

          {file && (
            <div className="ra-selected-file">
              <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", minWidth: 0 }}>
                <RiFileTextLine size={22} color="#a78bfa" style={{ flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.9rem", color: "var(--text-primary)", overflowWrap: "anywhere" }}>
                    {file.name}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                    {file.name.toLowerCase().endsWith(".docx") ? "DOCX" : "PDF"} •{" "}
                    {Math.max(1, Math.round(file.size / 1024))} KB
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button
                  type="button"
                  className="career-btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={analyzing}
                >
                  Replace
                </button>
                <button
                  type="button"
                  className="career-btn-sm danger"
                  onClick={handleClearFile}
                  disabled={analyzing}
                >
                  <RiCloseLine /> Clear
                </button>
              </div>
            </div>
          )}

          {/* Optional Target Job Role */}
          <div>
            <label className="career-label" htmlFor="ra-target-role">
              Target Job Role (Optional)
            </label>
            <input
              id="ra-target-role"
              className="input"
              placeholder="e.g., Full Stack Developer, Data Analyst, Frontend Developer"
              value={targetJobRole}
              onChange={(e) => setTargetJobRole(e.target.value)}
              disabled={analyzing}
            />
            <div className="ra-role-chips">
              {ROLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`ra-role-chip ${targetJobRole === preset ? "active" : ""}`}
                  onClick={() => setTargetJobRole(targetJobRole === preset ? "" : preset)}
                  disabled={analyzing}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {analyzing && (
            <div className="ra-progress-wrap" aria-live="polite">
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                <span>
                  {uploadProgress < 85 ? "Uploading & extracting resume text..." : "Analyzing ATS compatibility & skills with AI..."}
                </span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="ra-progress-track">
                <div className="ra-progress-fill" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", flexWrap: "wrap" }}>
            <button
              type="submit"
              className="btn-primary"
              disabled={!file || analyzing || !aiConfigured}
            >
              <RiCpuLine /> {analyzing ? "Analyzing Resume..." : "Analyze Resume"}
            </button>
          </div>
        </form>

        {/* Empty State before Analysis */}
        {!analyzing && !analysis && (
          <div className="career-empty">
            <RiFileTextLine size={32} color="#8b5cf6" style={{ marginBottom: "0.4rem" }} />
            <h3 style={{ margin: "0 0 0.35rem", fontSize: "1.05rem", color: "var(--text-primary)" }}>
              Ready to evaluate your resume
            </h3>
            <p style={{ margin: "0 auto", maxWidth: 480, fontSize: "0.88rem" }}>
              Upload a PDF or DOCX resume above and optionally choose a target role. You will see an overall score out of 100, ATS formatting checks, extracted skills, missing keywords, and concrete bullet improvements.
            </p>
          </div>
        )}

        {/* Analysis Results Dashboard */}
        {analysis && (
          <div className="ra-results-grid" aria-live="polite">
            {/* A. Overall Score */}
            <section className="ra-card full">
              <div className="ra-card-head">
                <h2 className="ra-card-title">
                  <RiAwardLine color="#a78bfa" /> Overall Resume Score
                </h2>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span className={`badge ${scoreTone.badge}`}>{scoreTone.label}</span>
                  {result?.provider && (
                    <span className="badge badge-primary">Provider: {result.provider}</span>
                  )}
                </div>
              </div>

              <div className="ra-score-hero">
                <div className="ra-score-ring">
                  <svg width="112" height="112" viewBox="0 0 112 112">
                    <circle
                      cx="56"
                      cy="56"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--border-color)"
                      strokeWidth="10"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r={ringRadius}
                      fill="none"
                      stroke={scoreTone.stroke}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className="ra-score-ring-value">
                    <span className="ra-score-num">{analysis.overallScore}</span>
                    <span className="ra-score-den">/ 100</span>
                  </div>
                </div>

                <div style={{ flex: 1, minWidth: 220 }}>
                  <p style={{ margin: 0, fontSize: "0.96rem", color: "var(--text-primary)", lineHeight: 1.55 }}>
                    {analysis.summaryVerdict || "AI evaluation completed based on your extracted resume content."}
                  </p>
                  {fileMeta && (
                    <div style={{ marginTop: "0.75rem", display: "flex", flexWrap: "wrap", gap: "0.75rem", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                      <span>File: <strong>{fileMeta.fileName}</strong></span>
                      <span>Words Extracted: <strong>{fileMeta.wordCount}</strong></span>
                      {fileMeta.targetJobRole && (
                        <span>Target Role: <strong>{fileMeta.targetJobRole}</strong></span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* B. ATS Compatibility */}
            <section className="ra-card">
              <div className="ra-card-head">
                <h2 className="ra-card-title">
                  <RiShieldCheckLine color="#22d3ee" /> ATS Compatibility
                </h2>
                <span className="badge badge-cyan">
                  {analysis.atsCompatibility.score} / 100 ({analysis.atsCompatibility.status})
                </span>
              </div>

              <div className="ra-progress-track">
                <div
                  className="ra-progress-fill"
                  style={{ width: `${analysis.atsCompatibility.score}%` }}
                />
              </div>

              {analysis.atsCompatibility.structureCheck && (
                <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
                  {analysis.atsCompatibility.structureCheck}
                </p>
              )}

              {analysis.atsCompatibility.sectionHeadingsFound?.length > 0 && (
                <div>
                  <p className="ra-sub-label">Section Headings Detected</p>
                  <div className="ra-pill-group">
                    {analysis.atsCompatibility.sectionHeadingsFound.map((h, i) => (
                      <span key={`head-${i}`} className="ra-pill soft">{h}</span>
                    ))}
                  </div>
                </div>
              )}

              {analysis.atsCompatibility.missingSections?.length > 0 && (
                <div>
                  <p className="ra-sub-label">Missing Recommended Sections</p>
                  <ul className="ra-list">
                    {analysis.atsCompatibility.missingSections.map((m, i) => (
                      <li key={`msec-${i}`}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.atsCompatibility.formattingIssues?.length > 0 && (
                <div>
                  <p className="ra-sub-label">Formatting Problems</p>
                  <ul className="ra-list">
                    {analysis.atsCompatibility.formattingIssues.map((f, i) => (
                      <li key={`fmt-${i}`}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.atsCompatibility.missingInformation?.length > 0 && (
                <div>
                  <p className="ra-sub-label">Missing Important Information</p>
                  <ul className="ra-list">
                    {analysis.atsCompatibility.missingInformation.map((info, i) => (
                      <li key={`minf-${i}`}>{info}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* E. Skills Analysis */}
            <section className="ra-card">
              <div className="ra-card-head">
                <h2 className="ra-card-title">
                  <RiBriefcaseLine color="#a78bfa" /> Skills Analysis
                </h2>
              </div>

              {analysis.skillsAnalysis.roleRelevanceSummary && (
                <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
                  {analysis.skillsAnalysis.roleRelevanceSummary}
                </p>
              )}

              <div>
                <p className="ra-sub-label">Extracted Technical Skills</p>
                {analysis.skillsAnalysis.technicalSkills?.length > 0 ? (
                  <div className="ra-pill-group">
                    {analysis.skillsAnalysis.technicalSkills.map((sk, i) => (
                      <span key={`ts-${i}`} className="ra-pill tech">{sk}</span>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-secondary)" }}>No technical skills clearly detected.</p>
                )}
              </div>

              {analysis.skillsAnalysis.softSkills?.length > 0 && (
                <div>
                  <p className="ra-sub-label">Soft Skills</p>
                  <div className="ra-pill-group">
                    {analysis.skillsAnalysis.softSkills.map((sk, i) => (
                      <span key={`ss-${i}`} className="ra-pill soft">{sk}</span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="ra-sub-label">Recommended Missing Skills</p>
                {analysis.skillsAnalysis.missingSkills?.length > 0 ? (
                  <div className="ra-pill-group">
                    {analysis.skillsAnalysis.missingSkills.map((sk, i) => (
                      <span key={`ms-${i}`} className="ra-pill missing">{sk}</span>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-secondary)" }}>No major missing skills flagged.</p>
                )}
              </div>
            </section>

            {/* C. Resume Strengths */}
            <section className="ra-card">
              <div className="ra-card-head">
                <h2 className="ra-card-title">
                  <RiCheckDoubleLine color="#34d399" /> Resume Strengths
                </h2>
              </div>
              {analysis.strengths?.length > 0 ? (
                <ul className="ra-list">
                  {analysis.strengths.map((item, i) => (
                    <li key={`str-${i}`}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                  Add measurable impact metrics and detailed project stacks to highlight strengths.
                </p>
              )}
            </section>

            {/* D. Areas for Improvement (Weaknesses) */}
            <section className="ra-card">
              <div className="ra-card-head">
                <h2 className="ra-card-title">
                  <RiAlertLine color="#fbbf24" /> Areas for Improvement
                </h2>
              </div>
              {analysis.areasForImprovement?.length > 0 ? (
                <ul className="ra-list">
                  {analysis.areasForImprovement.map((item, i) => (
                    <li key={`imp-${i}`}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                  No major weaknesses flagged.
                </p>
              )}
            </section>

            {/* F. Improvement Suggestions */}
            <section className="ra-card full">
              <div className="ra-card-head">
                <h2 className="ra-card-title">
                  <RiLightbulbLine color="#a78bfa" /> Improvement Suggestions
                </h2>
                <Link to="/resume-studio" className="career-btn-sm primary" style={{ textDecoration: "none" }}>
                  Apply Fixes in Resume Builder <RiArrowRightLine />
                </Link>
              </div>

              {analysis.improvementSuggestions.summaryRewriteTip && (
                <div>
                  <p className="ra-sub-label">Professional Summary Suggestion</p>
                  <div className="ra-tip-box">
                    {analysis.improvementSuggestions.summaryRewriteTip}
                  </div>
                </div>
              )}

              {analysis.improvementSuggestions.actionableRecommendations?.length > 0 && (
                <div>
                  <p className="ra-sub-label">Actionable Recommendations</p>
                  <ul className="ra-list">
                    {analysis.improvementSuggestions.actionableRecommendations.map((tip, i) => (
                      <li key={`act-${i}`}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.improvementSuggestions.projectDescriptionTips?.length > 0 && (
                <div>
                  <p className="ra-sub-label">Project & Experience Description Tips</p>
                  <ul className="ra-list">
                    {analysis.improvementSuggestions.projectDescriptionTips.map((tip, i) => (
                      <li key={`proj-${i}`}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.improvementSuggestions.repetitiveOrUnnecessaryContent?.length > 0 && (
                <div>
                  <p className="ra-sub-label">
                    <RiErrorWarningLine style={{ verticalAlign: "middle", marginRight: 4 }} />
                    Unnecessary or Repetitive Content
                  </p>
                  <ul className="ra-list">
                    {analysis.improvementSuggestions.repetitiveOrUnnecessaryContent.map((tip, i) => (
                      <li key={`rep-${i}`}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export default ResumeAnalyzer;
