import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  RiArrowLeftLine,
  RiBookmarkFill,
  RiBookmarkLine,
  RiBriefcaseLine,
  RiCheckDoubleLine,
  RiGlobalLine,
  RiMapPinLine,
  RiMoneyRupeeCircleLine,
  RiTimeLine,
} from "react-icons/ri";
import { apiClient, formatDateShort, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl, resolveAssetUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const JobDetails = () => {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [companyProfile, setCompanyProfile] = useState(null);
  const [similarJobs, setSimilarJobs] = useState([]);
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      apiClient.get(apiUrl(`/api/jobs/${id}`)),
      apiClient.get(apiUrl("/api/placement/resumes")).catch(() => ({ data: { resumes: [] } })),
    ])
      .then(([jobRes, resRes]) => {
        if (!active) return;
        setJob(jobRes.data.job);
        setCompanyProfile(jobRes.data.companyProfile);
        setSimilarJobs(jobRes.data.similarJobs || []);
        const list = resRes.data?.resumes || [];
        setResumes(list);
        if (list[0]) setSelectedResumeId(list[0].id);
      })
      .catch((err) => {
        if (active) setBanner({ type: "error", text: getErrorMessage(err, "Job details unavailable.") });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleToggleSave = async () => {
    if (!job) return;
    try {
      const res = await apiClient.post(apiUrl(`/api/jobs/${job.id}/save`));
      const saved = Boolean(res.data?.saved);
      setJob((prev) => ({ ...prev, isSaved: saved }));
      setBanner({ type: "success", text: saved ? "Job saved." : "Removed from saved jobs." });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    if (!job || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post(apiUrl(`/api/jobs/${job.id}/apply`), {
        resumeId: selectedResumeId || undefined,
        coverLetter,
      });
      setJob((prev) => ({
        ...prev,
        hasApplied: true,
        applicationStatus: res.data?.application?.status || "review",
      }));
      setShowApplyModal(false);
      setBanner({ type: "success", text: "Application submitted! The recruiter has been notified." });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err, "Could not submit application.") });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="career-page">
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading job details...</div>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="career-page">
        <div className="career-empty">
          <p>{banner?.text || "Job not found."}</p>
          <Link to="/jobs" className="btn-primary">Back to Jobs</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="career-page">
      <div className="career-header">
        <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <Link to="/jobs" className="btn-secondary">
            <RiArrowLeftLine /> Back to Jobs
          </Link>
          <div className="career-avatar-badge" style={{ width: 54, height: 54 }}>
            {job.companyLogo ? (
              <img src={resolveAssetUrl(job.companyLogo)} alt={job.companyName} />
            ) : (
              (job.companyName || "C").charAt(0).toUpperCase()
            )}
          </div>
          <div>
            <p className="career-eyebrow">{job.companyName}</p>
            <h1 className="career-title">{job.title}</h1>
            <div className="career-meta-row" style={{ marginTop: "0.35rem" }}>
              {job.location && <span className="career-meta-item"><RiMapPinLine /> {job.location}</span>}
              {job.salary && <span className="career-meta-item"><RiMoneyRupeeCircleLine /> {job.salary}</span>}
              <span className="career-meta-item"><RiTimeLine /> Posted {job.postedAgo}</span>
            </div>
          </div>
        </div>

        <div className="career-header-actions">
          <button type="button" onClick={handleToggleSave} className="btn-secondary">
            {job.isSaved ? <RiBookmarkFill /> : <RiBookmarkLine />}
            {job.isSaved ? "Saved" : "Save Job"}
          </button>

          {job.hasApplied ? (
            <span className={`badge ${statusBadgeClass(job.applicationStatus)}`} style={{ padding: "0.6rem 1rem", fontSize: "0.85rem" }}>
              <RiCheckDoubleLine /> Status: {formatStatusLabel(job.applicationStatus)}
            </span>
          ) : (
            <button type="button" onClick={() => setShowApplyModal(true)} className="btn-primary">
              Apply Now
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className={`career-banner ${banner.type}`}>
          <span>{banner.text}</span>
          <button type="button" className="career-btn-sm" onClick={() => setBanner(null)}>Close</button>
        </div>
      )}

      <div className="career-split-grid">
        {/* Left: Full Description */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>Role Description</h2>
            <p style={{ margin: 0, whiteSpace: "pre-line", color: "var(--text-secondary)", lineHeight: 1.7 }}>
              {job.description || "No description provided."}
            </p>

            {job.responsibilities && (
              <>
                <h3 style={{ margin: "0.5rem 0 0", fontSize: "1rem", fontWeight: 700 }}>Responsibilities</h3>
                <p style={{ margin: 0, whiteSpace: "pre-line", color: "var(--text-secondary)", lineHeight: 1.7 }}>
                  {job.responsibilities}
                </p>
              </>
            )}

            {job.requirements && (
              <>
                <h3 style={{ margin: "0.5rem 0 0", fontSize: "1rem", fontWeight: 700 }}>Requirements</h3>
                <p style={{ margin: 0, whiteSpace: "pre-line", color: "var(--text-secondary)", lineHeight: 1.7 }}>
                  {job.requirements}
                </p>
              </>
            )}
          </div>

          <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Required Skills</h2>
            <div className="career-skills-wrap">
              {(job.skills || []).length === 0 ? (
                <span style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>No specific skills listed.</span>
              ) : (
                job.skills.map((skill) => <span key={skill} className="career-skill-chip">{skill}</span>)
              )}
            </div>
          </div>
        </div>

        {/* Right: Job Metadata & Company Info */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Job Overview</h2>
            <div className="career-meta-row" style={{ flexDirection: "column", gap: "0.65rem" }}>
              <div><strong style={{ color: "var(--text-primary)" }}>Employment Type:</strong> {job.employmentType || "—"}</div>
              <div><strong style={{ color: "var(--text-primary)" }}>Work Mode:</strong> {job.workMode || "—"}</div>
              <div><strong style={{ color: "var(--text-primary)" }}>Department:</strong> {job.department || "General"}</div>
              <div><strong style={{ color: "var(--text-primary)" }}>Experience:</strong> {job.experience || "Fresher / Any"}</div>
              <div><strong style={{ color: "var(--text-primary)" }}>Deadline:</strong> {formatDateShort(job.deadline)}</div>
              <div><strong style={{ color: "var(--text-primary)" }}>Applicants:</strong> {job.applicantCount ?? 0}</div>
            </div>
          </div>

          <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>About {job.companyName}</h2>
            {companyProfile ? (
              <div style={{ fontSize: "0.88rem", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {companyProfile.industry && <div><RiBriefcaseLine /> Industry: {companyProfile.industry}</div>}
                {companyProfile.location && <div><RiMapPinLine /> Headquarters: {companyProfile.location}</div>}
                {companyProfile.website && (
                  <div>
                    <RiGlobalLine />{" "}
                    <a href={companyProfile.website} target="_blank" rel="noreferrer" style={{ color: "#22d3ee" }}>
                      {companyProfile.website}
                    </a>
                  </div>
                )}
                {companyProfile.description && (
                  <p style={{ margin: "0.25rem 0 0", lineHeight: 1.6 }}>{companyProfile.description}</p>
                )}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                Verified SkillSync employer account.
              </p>
            )}
          </div>
        </div>
      </div>

      {similarJobs.length > 0 && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>Similar Opportunities</h2>
          <div className="career-cards-grid">
            {similarJobs.map((sim) => (
              <div key={sim.id} className="career-item-card" style={{ padding: "1rem" }}>
                <div style={{ fontWeight: 700 }}>{sim.title}</div>
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>{sim.companyName} • {sim.location}</div>
                <div className="career-card-actions">
                  <span className="badge badge-cyan">{sim.workMode}</span>
                  <Link to={`/jobs/${sim.id}`} className="career-btn-sm primary">View</Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showApplyModal && (
        <div className="career-modal-backdrop" onClick={() => setShowApplyModal(false)}>
          <div className="career-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 700 }}>Apply to {job.title}</h2>
            <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              Submitting application to {job.companyName}.
            </p>
            <form onSubmit={handleApplySubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div>
                <label className="label">Select Resume</label>
                {resumes.length === 0 ? (
                  <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)", margin: 0 }}>
                    No uploaded resume found. You can still apply or{" "}
                    <Link to="/career-profile" style={{ color: "#a78bfa" }}>upload a resume first</Link>.
                  </p>
                ) : (
                  <select className="input" value={selectedResumeId} onChange={(e) => setSelectedResumeId(e.target.value)}>
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>{r.title} ({r.originalName})</option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="label">Cover Letter / Note (optional)</label>
                <textarea
                  className="input"
                  rows={4}
                  placeholder="Share why you're a strong match for this role..."
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
                <button type="button" className="btn-secondary" onClick={() => setShowApplyModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? "Submitting..." : "Submit Application"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default JobDetails;
