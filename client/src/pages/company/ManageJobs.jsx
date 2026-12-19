import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiAddCircleLine, RiCloseCircleLine, RiDeleteBinLine, RiEditLine } from "react-icons/ri";
import { apiClient, formatDateShort, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const ManageJobs = () => {
  const [jobs, setJobs] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadJobs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await apiClient.get(apiUrl(`/api/company/jobs?${params.toString()}`));
      setJobs(res.data?.jobs || []);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJobs();
  }, [statusFilter, search]);

  const handleCloseJob = async (jobId) => {
    try {
      await apiClient.put(apiUrl(`/api/company/jobs/${jobId}/close`));
      setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, status: "closed" } : j)));
      setBanner({ type: "success", text: "Job closed." });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiClient.delete(apiUrl(`/api/company/jobs/${deleteTarget.id}`));
      setJobs((prev) => prev.filter((j) => j.id !== deleteTarget.id));
      setBanner({ type: "success", text: "Job deleted." });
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
          <p className="career-eyebrow">SkillSync Recruiter</p>
          <h1 className="career-title">Manage Jobs</h1>
          <p className="career-subtitle">Edit openings, inspect applicant volume, or close filled roles.</p>
        </div>
        <Link to="/company/post-job" className="btn-primary"><RiAddCircleLine /> Post Job</Link>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="career-filter-card">
        <div className="career-filter-row">
          <div>
            <label className="label">Search jobs</label>
            <input className="input" placeholder="Search title or location..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div>
            <label className="label">Status</label>
            <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading job postings...</div>
      ) : jobs.length === 0 ? (
        <div className="career-empty">
          <p>No job postings found.</p>
          <Link to="/company/post-job" className="btn-primary">Create Job Posting</Link>
        </div>
      ) : (
        <div className="career-table-wrap">
          <table className="career-table">
            <thead>
              <tr>
                <th>Job Title</th>
                <th>Type &amp; Mode</th>
                <th>Applicants</th>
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
                  <td>{job.employmentType} • {job.workMode}</td>
                  <td>
                    <Link to={`/company/applications?jobId=${job.id}`} style={{ color: "#22d3ee", fontWeight: 600 }}>
                      {job.applicationsCount || 0} applicants
                    </Link>
                  </td>
                  <td>{formatDateShort(job.createdAt)}</td>
                  <td>
                    <span className={`badge ${statusBadgeClass(job.status)}`}>{formatStatusLabel(job.status)}</span>
                  </td>
                  <td>
                    <div className="career-actions-cell">
                      <Link to={`/company/jobs/${job.id}/edit`} className="career-btn-sm">
                        <RiEditLine /> Edit
                      </Link>
                      {job.status !== "closed" && (
                        <button type="button" className="career-btn-sm" onClick={() => handleCloseJob(job.id)}>
                          <RiCloseCircleLine /> Close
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
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>Delete Job Posting?</h2>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
              Delete <strong>{deleteTarget.title}</strong> and its associated application records?
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
              <button type="button" className="btn-secondary" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button type="button" className="btn-danger" onClick={confirmDelete}>Delete Job</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageJobs;
