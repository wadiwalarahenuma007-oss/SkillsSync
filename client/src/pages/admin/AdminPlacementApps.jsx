import { useEffect, useState } from "react";
import { apiClient, formatDateShort, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const AdminPlacementApps = () => {
  const [applications, setApplications] = useState([]);
  const [stats, setStats] = useState({});
  const [companies, setCompanies] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const loadApps = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (companyFilter) params.set("company", companyFilter);
      const res = await apiClient.get(apiUrl(`/api/admin/applications?${params.toString()}`));
      setApplications(res.data?.applications || []);
      setStats(res.data?.stats || {});
      setCompanies(res.data?.companies || []);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApps();
  }, [search, statusFilter, companyFilter]);

  const handleStatusChange = async (appId, status) => {
    try {
      await apiClient.put(apiUrl(`/api/admin/applications/${appId}/status`), { status });
      setBanner({ type: "success", text: `Updated application status to ${status}.` });
      await loadApps();
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Admin Control</p>
          <h1 className="career-title">Placement Applications</h1>
          <p className="career-subtitle">Monitor and moderate student applications across all verified employers.</p>
        </div>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="career-stats-grid">
        <div className="career-stat-box">
          <div className="career-stat-value">{stats.totalApplications || 0}</div>
          <div className="career-stat-label">Total Applications</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-value">{stats.pendingApplications || 0}</div>
          <div className="career-stat-label">In Review</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-value">{stats.interviewApplications || 0}</div>
          <div className="career-stat-label">Interviewing</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-value">{stats.selectedApplications || 0}</div>
          <div className="career-stat-label">Selected / Offered</div>
        </div>
      </div>

      <div className="career-filter-card">
        <div className="career-filter-row">
          <div>
            <label className="label">Search student or job</label>
            <input className="input" placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div>
            <label className="label">Company</label>
            <select className="input" value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)}>
              <option value="">All Companies</option>
              {companies.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Status</label>
            <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="review">Review</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="interview">Interview</option>
              <option value="selected">Selected</option>
              <option value="offered">Offered</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading applications...</div>
      ) : (
        <div className="career-table-wrap">
          <table className="career-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Job Role</th>
                <th>Company</th>
                <th>Applied On</th>
                <th>Status</th>
                <th>Override Stage</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((a) => (
                <tr key={a.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{a.studentName}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{a.studentEmail}</div>
                  </td>
                  <td>{a.jobTitle}</td>
                  <td>{a.companyName}</td>
                  <td>{formatDateShort(a.appliedAt)}</td>
                  <td>
                    <span className={`badge ${statusBadgeClass(a.status)}`}>{formatStatusLabel(a.status)}</span>
                  </td>
                  <td>
                    <select
                      className="input"
                      style={{ minWidth: 140, padding: "0.35rem 0.65rem" }}
                      value={a.status}
                      onChange={(e) => handleStatusChange(a.id, e.target.value)}
                    >
                      <option value="review">Review</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="interview">Interview</option>
                      <option value="selected">Selected</option>
                      <option value="offered">Offered</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AdminPlacementApps;
