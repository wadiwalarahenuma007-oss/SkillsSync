import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiDeleteBinLine, RiFileTextLine } from "react-icons/ri";
import {
  apiClient,
  downloadProtectedFile,
  formatDateShort,
  formatStatusLabel,
  getErrorMessage,
  statusBadgeClass,
} from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const STATUS_TABS = ["all", "review", "shortlisted", "interview", "selected", "offered", "rejected"];

const MyApplications = () => {
  const [applications, setApplications] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [withdrawTarget, setWithdrawTarget] = useState(null);

  const loadApplications = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(apiUrl("/api/placement/applications"));
      setApplications(res.data?.applications || []);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApplications();
  }, []);

  const confirmWithdraw = async () => {
    if (!withdrawTarget) return;
    try {
      await apiClient.delete(apiUrl(`/api/placement/applications/${withdrawTarget.id}`));
      setApplications((prev) => prev.filter((a) => a.id !== withdrawTarget.id));
      setBanner({ type: "success", text: `Withdrew application for ${withdrawTarget.job?.title}.` });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setWithdrawTarget(null);
    }
  };

  const visible =
    statusFilter === "all"
      ? applications
      : applications.filter((a) => a.status === statusFilter);

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Application Tracker</p>
          <h1 className="career-title">My Applications</h1>
          <p className="career-subtitle">Track every job application, resume submission, and interview stage.</p>
        </div>
        <Link to="/jobs" className="btn-primary">Find More Jobs</Link>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="career-tabs">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            className={`career-tab ${statusFilter === tab ? "active" : ""}`}
            onClick={() => setStatusFilter(tab)}
          >
            {tab === "all" ? `All (${applications.length})` : formatStatusLabel(tab)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading applications...</div>
      ) : visible.length === 0 ? (
        <div className="career-empty">
          <p>No applications found in this category.</p>
          <Link to="/jobs" className="btn-primary">Browse Open Roles</Link>
        </div>
      ) : (
        <div className="career-table-wrap">
          <table className="career-table">
            <thead>
              <tr>
                <th>Job Role</th>
                <th>Company</th>
                <th>Resume</th>
                <th>Applied On</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((app) => (
                <tr key={app.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{app.job?.title}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{app.job?.location}</div>
                  </td>
                  <td>{app.job?.companyName}</td>
                  <td>
                    {app.resume ? (
                      <button
                        type="button"
                        className="career-btn-sm"
                        onClick={() =>
                          downloadProtectedFile(
                            `/api/placement/resumes/${app.resume.id}/download`,
                            app.resume.originalName || "resume.pdf"
                          ).catch((e) => setBanner({ type: "error", text: getErrorMessage(e) }))
                        }
                      >
                        <RiFileTextLine /> {app.resume.originalName || "Resume"}
                      </button>
                    ) : (
                      <span style={{ color: "var(--text-muted)", fontSize: "0.82rem" }}>No file attached</span>
                    )}
                  </td>
                  <td>{formatDateShort(app.appliedAt)}</td>
                  <td>
                    <span className={`badge ${statusBadgeClass(app.status)}`}>
                      {formatStatusLabel(app.status)}
                    </span>
                  </td>
                  <td>
                    <div className="career-actions-cell">
                      <Link to={`/jobs/${app.job?.id}`} className="career-btn-sm">View Job</Link>
                      {!["selected", "offered"].includes(app.status) && (
                        <button
                          type="button"
                          className="career-btn-sm danger"
                          onClick={() => setWithdrawTarget(app)}
                        >
                          <RiDeleteBinLine /> Withdraw
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {withdrawTarget && (
        <div className="career-modal-backdrop" onClick={() => setWithdrawTarget(null)}>
          <div className="career-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>Withdraw Application?</h2>
            <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--text-secondary)" }}>
              Are you sure you want to withdraw your application for{" "}
              <strong>{withdrawTarget.job?.title}</strong> at{" "}
              <strong>{withdrawTarget.job?.companyName}</strong>?
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
              <button type="button" className="btn-secondary" onClick={() => setWithdrawTarget(null)}>Cancel</button>
              <button type="button" className="btn-danger" onClick={confirmWithdraw}>Withdraw</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyApplications;
