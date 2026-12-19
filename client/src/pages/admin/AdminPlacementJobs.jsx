import { useEffect, useState } from "react";
import { RiBriefcaseLine, RiCheckLine, RiDeleteBinLine } from "react-icons/ri";
import { apiClient, formatDateShort, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const AdminPlacementJobs = () => {
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState({});
  const [types, setTypes] = useState([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadJobs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (typeFilter) params.set("type", typeFilter);
      if (statusFilter) params.set("status", statusFilter);
      const res = await apiClient.get(apiUrl(`/api/admin/jobs?${params.toString()}`));
      setJobs(res.data?.jobs || []);
      setStats(res.data?.stats || {});
      setTypes(res.data?.employmentTypes || []);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJobs();
  }, [search, typeFilter, statusFilter]);

  const handleApprove = async (jobId) => {
    try {
      await apiClient.put(apiUrl(`/api/admin/jobs/${jobId}/approve`));
      setBanner({ type: "success", text: "Job approved and set active." });
      await loadJobs();
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiClient.delete(apiUrl(`/api/admin/jobs/${deleteTarget.id}`));
      setBanner({ type: "success", text: "Job deleted." });
      await loadJobs();
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Admin Control</p>
          <h1 className="career-title">Manage Placement Jobs</h1>
          <p className="career-subtitle">Monitor, approve, or remove recruiter job listings.</p>
        </div>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="career-stats-grid">
        <div className="career-stat-box">
          <div className="career-stat-top"><span className="career-stat-icon"><RiBriefcaseLine /></span></div>
          <div className="career-stat-value">{stats.totalJobs || 0}</div>
          <div className="career-stat-label">Total Jobs</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-value">{stats.activeJobs || 0}</div>
          <div className="career-stat-label">Active Listings</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-value">{stats.draftJobs || 0}</div>
          <div className="career-stat-label">Pending / Draft</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-value">{stats.totalApplications || 0}</div>
          <div className="career-stat-label">Total Applications</div>
        </div>
      </div>

      <div className="career-filter-card">
        <div className="career-filter-row">
          <div>
            <label className="label">Search title or company</label>
            <input className="input" placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div>
            <label className="label">Employment Type</label>
            <select className="input" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All Types</option>
              {types.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Status</label>
            <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading jobs...</div>
      ) : (
        <div className="career-table-wrap">
          <table className="career-table">
            <thead>
              <tr>
                <th>Job Title</th>
                <th>Company</th>
                <th>Type &amp; Mode</th>
                <th>Applications</th>
                <th>Posted</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{job.title}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{job.location}</div>
                  </td>
                  <td>{job.companyName}</td>
                  <td>{job.employmentType} • {job.workMode}</td>
                  <td>{job.applicationsCount || 0}</td>
                  <td>{formatDateShort(job.createdAt)}</td>
                  <td>
                    <span className={`badge ${statusBadgeClass(job.status)}`}>{formatStatusLabel(job.status)}</span>
                  </td>
                  <td>
                    <div className="career-actions-cell">
                      {job.status === "draft" && (
                        <button type="button" className="career-btn-sm success" onClick={() => handleApprove(job.id)}>
                          <RiCheckLine /> Approve
                        </button>
                      )}
                      <button type="button" className="career-btn-sm danger" onClick={() => setDeleteTarget(job)}>
                        <RiDeleteBinLine /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {deleteTarget && (
        <div className="career-modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="career-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>Delete Job?</h2>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
              Delete <strong>{deleteTarget.title}</strong> ({deleteTarget.companyName})?
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
              <button type="button" className="btn-secondary" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button type="button" className="btn-danger" onClick={confirmDelete}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPlacementJobs;
