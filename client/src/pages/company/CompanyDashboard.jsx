import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  RiAddCircleLine,
  RiBriefcaseLine,
  RiCalendarCheckLine,
  RiFileUserLine,
  RiShieldCheckLine,
  RiStarLine,
  RiTrophyLine,
  RiUserSearchLine,
} from "react-icons/ri";
import { apiClient, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl, resolveAssetUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const CompanyDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiClient
      .get(apiUrl("/api/company/dashboard"))
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="career-page">
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading company workspace...</div>
      </div>
    );
  }

  const company = data?.company || {};
  const stats = data?.stats || {};
  const jobsOverview = data?.jobsOverview || [];
  const recentApps = data?.recentApplications || [];

  return (
    <div className="career-page">
      <div className="career-header">
        <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <div className="career-avatar-badge" style={{ width: 52, height: 52 }}>
            {company.logoUrl ? (
              <img src={resolveAssetUrl(company.logoUrl)} alt={company.name} />
            ) : (
              (company.name || "C").charAt(0).toUpperCase()
            )}
          </div>
          <div>
            <p className="career-eyebrow">SkillSync Recruiter Workspace</p>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
              <h1 className="career-title">{company.name || "Company Dashboard"}</h1>
              {company.isVerified && (
                <span className="badge badge-green"><RiShieldCheckLine /> Verified</span>
              )}
            </div>
            <p className="career-subtitle">Manage job postings, review candidates, and schedule interviews.</p>
          </div>
        </div>

        <div className="career-header-actions">
          <Link to="/company/candidates" className="btn-secondary">
            <RiUserSearchLine /> Find Candidates
          </Link>
          <Link to="/company/post-job" className="btn-primary">
            <RiAddCircleLine /> Post New Job
          </Link>
        </div>
      </div>

      {error && <div className="career-banner error">{error}</div>}

      <div className="career-stats-grid">
        <Link to="/company/jobs" className="career-stat-box" style={{ textDecoration: "none" }}>
          <div className="career-stat-top"><span className="career-stat-icon"><RiBriefcaseLine /></span></div>
          <div className="career-stat-value">{stats.activeJobs || 0}</div>
          <div className="career-stat-label">Active Jobs ({stats.totalJobs || 0} total)</div>
        </Link>
        <Link to="/company/applications" className="career-stat-box" style={{ textDecoration: "none" }}>
          <div className="career-stat-top"><span className="career-stat-icon"><RiFileUserLine /></span></div>
          <div className="career-stat-value">{stats.totalApplications || 0}</div>
          <div className="career-stat-label">Total Applications</div>
        </Link>
        <Link to="/company/shortlisted" className="career-stat-box" style={{ textDecoration: "none" }}>
          <div className="career-stat-top"><span className="career-stat-icon"><RiStarLine /></span></div>
          <div className="career-stat-value">{stats.shortlistedCount || 0}</div>
          <div className="career-stat-label">Shortlisted Candidates</div>
        </Link>
        <Link to="/company/interviews" className="career-stat-box" style={{ textDecoration: "none" }}>
          <div className="career-stat-top"><span className="career-stat-icon"><RiCalendarCheckLine /></span></div>
          <div className="career-stat-value">{stats.upcomingInterviewsCount || 0}</div>
          <div className="career-stat-label">Upcoming Interviews</div>
        </Link>
        <div className="career-stat-box">
          <div className="career-stat-top"><span className="career-stat-icon"><RiTrophyLine /></span></div>
          <div className="career-stat-value">{stats.offersCount || 0}</div>
          <div className="career-stat-label">Offers Extended</div>
        </div>
      </div>

      <div className="career-split-grid">
        {/* Jobs Overview */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div className="career-header">
            <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>Jobs Overview</h2>
            <Link to="/company/jobs" className="career-btn-sm">Manage All</Link>
          </div>
          {jobsOverview.length === 0 ? (
            <div className="career-empty">
              <p>No jobs posted yet.</p>
              <Link to="/company/post-job" className="btn-primary">Post First Job</Link>
            </div>
          ) : (
            <div className="career-table-wrap">
              <table className="career-table" style={{ minWidth: 500 }}>
                <thead>
                  <tr>
                    <th>Role</th>
                    <th>Applications</th>
                    <th>Shortlisted</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {jobsOverview.map((job) => (
                    <tr key={job.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{job.title}</div>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                          {job.employmentType} • {job.workMode}
                        </div>
                      </td>
                      <td>{job.applicationsCount || 0}</td>
                      <td>{job.shortlistedCount || 0}</td>
                      <td>
                        <span className={`badge ${statusBadgeClass(job.status)}`}>
                          {formatStatusLabel(job.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Applicants */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          <div className="career-header">
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Recent Applications</h2>
            <Link to="/company/applications" className="career-btn-sm">View All</Link>
          </div>
          {recentApps.length === 0 ? (
            <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              No candidate applications yet.
            </p>
          ) : (
            recentApps.map((app) => (
              <div
                key={app.id}
                style={{
                  padding: "0.75rem",
                  borderRadius: "0.75rem",
                  border: "1px solid var(--border-color)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "0.5rem",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{app.candidate?.name}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                    {app.jobTitle} • {app.appliedAgo}
                  </div>
                </div>
                <span className={`badge ${statusBadgeClass(app.status)}`}>
                  {formatStatusLabel(app.status)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default CompanyDashboard;
