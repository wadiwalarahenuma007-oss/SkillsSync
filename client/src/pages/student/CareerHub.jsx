import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  RiBriefcaseLine,
  RiBookmarkLine,
  RiStarLine,
  RiCalendarCheckLine,
  RiFileTextLine,
  RiUserSettingsLine,
  RiLightbulbLine,
  RiArrowRightLine,
  RiMapPinLine,
  RiMoneyRupeeCircleLine,
} from "react-icons/ri";
import { apiClient, formatDateShort, getErrorMessage, statusBadgeClass, formatStatusLabel } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const CareerHub = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiClient
      .get(apiUrl("/api/placement/dashboard"))
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, "Could not load career overview."));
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
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>
          Loading career workspace...
        </div>
      </div>
    );
  }

  const stats = data?.stats || {};
  const recommendedJobs = data?.recommendedJobs || [];
  const recMode = data?.recommendationMode || "no_skills";
  const studentSkills = data?.studentSkills || [];
  const recentApps = data?.recentApplications || [];
  const interviews = data?.upcomingInterviews || [];
  const skillDemand = data?.skillDemand || [];

  const kpiCards = [
    { label: "Total Applications", value: stats.totalApplications || 0, icon: <RiBriefcaseLine />, to: "/applications" },
    { label: "Shortlisted", value: stats.shortlistedCount || 0, icon: <RiStarLine />, to: "/shortlisted" },
    { label: "Saved Jobs", value: stats.savedJobsCount || 0, icon: <RiBookmarkLine />, to: "/saved-jobs" },
    { label: "Upcoming Interviews", value: stats.upcomingInterviewsCount || 0, icon: <RiCalendarCheckLine />, to: "/interviews" },
    { label: "Profile Readiness", value: `${stats.profileCompletion || 0}%`, icon: <RiUserSettingsLine />, to: "/career-profile" },
  ];

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Career &amp; Placement</p>
          <h1 className="career-title">Career Opportunities Hub</h1>
          <p className="career-subtitle">
            Discover internships and jobs matched to your skills, manage resumes, and track interviews.
          </p>
        </div>
        <div className="career-header-actions">
          <Link to="/career-profile" className="btn-secondary">
            <RiFileTextLine /> Career Profile &amp; Resume
          </Link>
          <Link to="/jobs" className="btn-primary">
            Explore Jobs <RiArrowRightLine />
          </Link>
        </div>
      </div>

      {error && <div className="career-banner error">{error}</div>}

      <div className="career-stats-grid">
        {kpiCards.map((card) => (
          <Link key={card.label} to={card.to} className="career-stat-box" style={{ textDecoration: "none" }}>
            <div className="career-stat-top">
              <span className="career-stat-icon">{card.icon}</span>
              <span style={{ fontSize: "0.75rem", color: "#a78bfa", fontWeight: 600 }}>Open →</span>
            </div>
            <div className="career-stat-value">{card.value}</div>
            <div className="career-stat-label">{card.label}</div>
          </Link>
        ))}
      </div>

      {/* Quick Navigation Pills */}
      <div className="career-tabs">
        <Link to="/jobs" className="career-tab">Find Jobs</Link>
        <Link to="/saved-jobs" className="career-tab">Saved Jobs</Link>
        <Link to="/applications" className="career-tab">My Applications</Link>
        <Link to="/shortlisted" className="career-tab">Shortlisted</Link>
        <Link to="/interviews" className="career-tab">Interviews</Link>
        <Link to="/career-profile" className="career-tab">Resume &amp; Profile</Link>
        <Link to="/career-tips" className="career-tab">
          <RiLightbulbLine style={{ verticalAlign: "middle", marginRight: 4 }} /> Career Tips
        </Link>
      </div>

      <div className="career-split-grid">
        {/* Left: Recommended Jobs */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div className="career-header">
            <div>
              <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>Recommended Opportunities</h2>
              <p className="career-subtitle">
                {recMode === "skills_matched" && studentSkills.length > 0
                  ? `Matched to your skills: ${studentSkills.slice(0, 5).join(", ")}`
                  : recMode === "no_skills"
                  ? "Add your skills in Career Profile for personalized job recommendations"
                  : "Based on your SkillSync & Career skills"}
              </p>
            </div>
            <Link to="/jobs" className="career-btn-sm">View all jobs</Link>
          </div>

          {recommendedJobs.length === 0 ? (
            <div className="career-empty">
              <p style={{ margin: "0 0 0.75rem" }}>
                {recMode === "no_matches"
                  ? "No active roles matched your current skills right now. Browse all jobs or update your skills!"
                  : "No active recommendations available right now. Browse all open positions!"}
              </p>
              <div style={{ display: "flex", justifyContent: "center", gap: "0.65rem", flexWrap: "wrap" }}>
                <Link to="/career-profile" className="btn-secondary">Update Skills</Link>
                <Link to="/jobs" className="btn-primary">Browse All Jobs</Link>
              </div>
            </div>
          ) : (
            <div className="career-cards-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
              {recommendedJobs.map((job) => (
                <div key={job.id} className="career-item-card" style={{ padding: "1rem" }}>
                  <div className="career-card-head">
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>{job.title}</h3>
                      <p style={{ margin: "0.2rem 0 0", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        {job.companyName}
                      </p>
                    </div>
                    {job.matchScore > 0 ? (
                      <span className="badge badge-green">{job.matchScore}% Match</span>
                    ) : (
                      <span className="badge badge-primary">{job.employmentType}</span>
                    )}
                  </div>
                  {(job.matchedSkills?.length > 0 || job.skills?.length > 0) && (
                    <div className="career-skills-wrap">
                      {(job.matchedSkills?.length ? job.matchedSkills : job.skills).slice(0, 4).map((sk) => (
                        <span
                          key={sk}
                          className="career-skill-chip"
                          style={
                            job.matchedSkills?.includes(sk)
                              ? { borderColor: "rgba(16,185,129,0.45)", color: "#10b981", background: "rgba(16,185,129,0.12)" }
                              : undefined
                          }
                        >
                          {job.matchedSkills?.includes(sk) ? `✓ ${sk}` : sk}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="career-meta-row">
                    {job.location && (
                      <span className="career-meta-item"><RiMapPinLine /> {job.location}</span>
                    )}
                    {job.salary && (
                      <span className="career-meta-item"><RiMoneyRupeeCircleLine /> {job.salary}</span>
                    )}
                  </div>
                  <div className="career-card-actions">
                    <span className="badge badge-cyan">{job.workMode || "On-site"}</span>
                    <Link to={`/jobs/${job.id}`} className="career-btn-sm primary">
                      View Details
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Recent Applications & Interviews */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
            <div className="career-header">
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Recent Applications</h2>
              <Link to="/applications" className="career-btn-sm">All</Link>
            </div>
            {recentApps.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                You have not applied to any jobs yet.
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
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.5rem",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{app.job?.title}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                      {app.job?.companyName} • {app.appliedAgo}
                    </div>
                  </div>
                  <span className={`badge ${statusBadgeClass(app.status)}`}>
                    {formatStatusLabel(app.status)}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
            <div className="career-header">
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Upcoming Interviews</h2>
              <Link to="/interviews" className="career-btn-sm">Schedule</Link>
            </div>
            {interviews.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                No upcoming interviews scheduled.
              </p>
            ) : (
              interviews.map((iv) => (
                <div
                  key={iv.id}
                  style={{
                    padding: "0.75rem",
                    borderRadius: "0.75rem",
                    border: "1px solid var(--border-color)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.25rem",
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{iv.jobTitle}</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                    {iv.companyName} • {formatDateShort(iv.interviewDate)} at {iv.interviewTime}
                  </div>
                </div>
              ))
            )}
          </div>

          {skillDemand.length > 0 && (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Your Skill Demand</h2>
              {skillDemand.map((s) => (
                <div key={s.skill} style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
                    <span style={{ fontWeight: 600, textTransform: "capitalize" }}>{s.skill}</span>
                    <span style={{ color: "var(--text-secondary)" }}>{s.jobsMatching} open roles</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: "var(--muted-bg)", overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%",
                        width: `${Math.max(8, s.demandPercent)}%`,
                        background: "linear-gradient(90deg, #7c3aed, #06b6d4)",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CareerHub;
