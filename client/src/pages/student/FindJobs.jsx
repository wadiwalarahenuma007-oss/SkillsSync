import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  RiBookmarkFill,
  RiBookmarkLine,
  RiMapPinLine,
  RiMoneyRupeeCircleLine,
  RiSearchLine,
  RiTimeLine,
  RiCheckDoubleLine,
} from "react-icons/ri";
import { apiClient, getErrorMessage, statusBadgeClass, formatStatusLabel } from "../../utils/placementApi";
import { apiUrl, resolveAssetUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const FindJobs = () => {
  const [jobs, setJobs] = useState([]);
  const [filtersMeta, setFiltersMeta] = useState({ locations: [], employmentTypes: [], departments: [] });
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [workMode, setWorkMode] = useState("");
  const [location, setLocation] = useState("");
  const [sort, setSort] = useState("newest");

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (type) params.set("type", type);
      if (workMode) params.set("workMode", workMode);
      if (location) params.set("location", location);
      if (sort) params.set("sort", sort);

      const res = await apiClient.get(apiUrl(`/api/jobs?${params.toString()}`));
      setJobs(res.data?.jobs || []);
      if (res.data?.filters) setFiltersMeta(res.data.filters);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err, "Could not load jobs.") });
    } finally {
      setLoading(false);
    }
  }, [search, type, workMode, location, sort]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const handleToggleSave = async (jobId) => {
    try {
      const res = await apiClient.post(apiUrl(`/api/jobs/${jobId}/save`));
      const saved = Boolean(res.data?.saved);
      setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, isSaved: saved } : j)));
      setBanner({ type: "success", text: saved ? "Job saved to your list." : "Removed from saved jobs." });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err, "Could not update saved job.") });
    }
  };

  const clearFilters = () => {
    setSearch("");
    setType("");
    setWorkMode("");
    setLocation("");
    setSort("newest");
  };

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Placement Board</p>
          <h1 className="career-title">Find Jobs &amp; Internships</h1>
          <p className="career-subtitle">
            Browse verified recruiter openings ({jobs.length} results).
          </p>
        </div>
        <div className="career-header-actions">
          <Link to="/saved-jobs" className="btn-secondary">Saved Jobs</Link>
          <Link to="/applications" className="btn-primary">My Applications</Link>
        </div>
      </div>

      {banner && (
        <div className={`career-banner ${banner.type}`}>
          <span>{banner.text}</span>
          <button type="button" className="career-btn-sm" onClick={() => setBanner(null)}>Dismiss</button>
        </div>
      )}

      <div className="career-filter-card">
        <div className="career-filter-row">
          <div>
            <label className="label">Search role, company, or skill</label>
            <div style={{ position: "relative" }}>
              <input
                type="text"
                className="input"
                placeholder="e.g. React, Tech Nova, Python..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label">Job Type</label>
            <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">All Types</option>
              {(filtersMeta.employmentTypes || []).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Work Mode</label>
            <select className="input" value={workMode} onChange={(e) => setWorkMode(e.target.value)}>
              <option value="">All Modes</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
            </select>
          </div>

          <div>
            <label className="label">Location</label>
            <select className="input" value={location} onChange={(e) => setLocation(e.target.value)}>
              <option value="">Any Location</option>
              {(filtersMeta.locations || []).map((loc) => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Sort By</label>
            <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="newest">Newest First</option>
              <option value="salary_high">Highest Salary</option>
              <option value="deadline">Earliest Deadline</option>
            </select>
          </div>

          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" className="btn-secondary" onClick={clearFilters} style={{ width: "100%", justifyContent: "center" }}>
              Reset
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>
          <RiSearchLine size={24} style={{ marginBottom: 8 }} /> Loading job listings...
        </div>
      ) : jobs.length === 0 ? (
        <div className="career-empty">
          No jobs match the current filters. Try clearing filters to view all opportunities.
        </div>
      ) : (
        <div className="career-cards-grid">
          {jobs.map((job) => (
            <div key={job.id} className="career-item-card">
              <div className="career-card-head">
                <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", minWidth: 0 }}>
                  <div className="career-avatar-badge">
                    {job.companyLogo ? (
                      <img src={resolveAssetUrl(job.companyLogo)} alt={job.companyName} />
                    ) : (
                      (job.companyName || "C").charAt(0).toUpperCase()
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>{job.title}</h3>
                    <p style={{ margin: "0.15rem 0 0", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                      {job.companyName || "Company"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleSave(job.id)}
                  className="career-btn-sm"
                  aria-label={job.isSaved ? "Unsave job" : "Save job"}
                  title={job.isSaved ? "Remove bookmark" : "Save job"}
                >
                  {job.isSaved ? <RiBookmarkFill color="#a78bfa" /> : <RiBookmarkLine />}
                </button>
              </div>

              <div className="career-meta-row">
                {job.location && (
                  <span className="career-meta-item"><RiMapPinLine /> {job.location}</span>
                )}
                {job.salary && (
                  <span className="career-meta-item"><RiMoneyRupeeCircleLine /> {job.salary}</span>
                )}
                <span className="career-meta-item"><RiTimeLine /> {job.postedAgo}</span>
              </div>

              <div className="career-skills-wrap">
                {job.employmentType && <span className="badge badge-primary">{job.employmentType}</span>}
                {job.workMode && <span className="badge badge-cyan">{job.workMode}</span>}
                {(job.skills || []).slice(0, 4).map((skill) => (
                  <span key={skill} className="career-skill-chip">{skill}</span>
                ))}
              </div>

              <div className="career-card-actions">
                {job.hasApplied ? (
                  <span className={`badge ${statusBadgeClass(job.applicationStatus)}`}>
                    <RiCheckDoubleLine /> {formatStatusLabel(job.applicationStatus || "applied")}
                  </span>
                ) : (
                  <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    {job.experience || "Open"}
                  </span>
                )}
                <Link to={`/jobs/${job.id}`} className="career-btn-sm primary">
                  {job.hasApplied ? "View Status" : "View & Apply"}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default FindJobs;
