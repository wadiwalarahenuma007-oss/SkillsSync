import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiBookmarkFill, RiMapPinLine, RiMoneyRupeeCircleLine } from "react-icons/ri";
import { apiClient, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const SavedJobs = () => {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    let active = true;
    apiClient
      .get(apiUrl("/api/placement/saved-jobs"))
      .then((res) => {
        if (active) setJobs(res.data?.jobs || []);
      })
      .catch((err) => {
        if (active) setBanner({ type: "error", text: getErrorMessage(err) });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUnsave = async (jobId) => {
    try {
      await apiClient.post(apiUrl(`/api/jobs/${jobId}/save`));
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      setBanner({ type: "success", text: "Job removed from saved list." });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Bookmarks</p>
          <h1 className="career-title">Saved Jobs</h1>
          <p className="career-subtitle">Roles you bookmarked to review and apply later.</p>
        </div>
        <Link to="/jobs" className="btn-primary">Browse More Jobs</Link>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading saved jobs...</div>
      ) : jobs.length === 0 ? (
        <div className="career-empty">
          <p>You have no saved jobs yet.</p>
          <Link to="/jobs" className="btn-primary">Find Jobs</Link>
        </div>
      ) : (
        <div className="career-cards-grid">
          {jobs.map((job) => (
            <div key={job.id} className="career-item-card">
              <div className="career-card-head">
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>{job.title}</h3>
                  <p style={{ margin: "0.2rem 0 0", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                    {job.companyName}
                  </p>
                </div>
                <button type="button" className="career-btn-sm danger" onClick={() => handleUnsave(job.id)}>
                  <RiBookmarkFill /> Remove
                </button>
              </div>
              <div className="career-meta-row">
                {job.location && <span className="career-meta-item"><RiMapPinLine /> {job.location}</span>}
                {job.salary && <span className="career-meta-item"><RiMoneyRupeeCircleLine /> {job.salary}</span>}
              </div>
              <div className="career-skills-wrap">
                {job.employmentType && <span className="badge badge-primary">{job.employmentType}</span>}
                {job.workMode && <span className="badge badge-cyan">{job.workMode}</span>}
              </div>
              <div className="career-card-actions">
                {job.hasApplied ? (
                  <span className={`badge ${statusBadgeClass(job.applicationStatus)}`}>
                    {formatStatusLabel(job.applicationStatus)}
                  </span>
                ) : (
                  <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Ready to apply</span>
                )}
                <Link to={`/jobs/${job.id}`} className="career-btn-sm primary">
                  View Job
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SavedJobs;
