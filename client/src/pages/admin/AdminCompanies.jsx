import { useEffect, useState } from "react";
import { RiBuildingLine, RiCheckDoubleLine, RiDeleteBinLine, RiShieldCheckLine } from "react-icons/ri";
import { apiClient, formatDateShort, getErrorMessage } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const AdminCompanies = () => {
  const [companies, setCompanies] = useState([]);
  const [stats, setStats] = useState({});
  const [industries, setIndustries] = useState([]);
  const [search, setSearch] = useState("");
  const [industry, setIndustry] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadCompanies = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (industry) params.set("industry", industry);
      if (statusFilter) params.set("status", statusFilter);
      const res = await apiClient.get(apiUrl(`/api/admin/companies?${params.toString()}`));
      setCompanies(res.data?.companies || []);
      setStats(res.data?.stats || {});
      setIndustries(res.data?.industries || []);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCompanies();
  }, [search, industry, statusFilter]);

  const handleVerify = async (c) => {
    try {
      await apiClient.put(apiUrl(`/api/admin/companies/${c.id}/verify`), { companyName: c.companyName });
      setBanner({ type: "success", text: `${c.companyName} verified.` });
      await loadCompanies();
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiClient.delete(apiUrl(`/api/admin/companies/${deleteTarget.id}`));
      setBanner({ type: "success", text: `${deleteTarget.companyName} removed.` });
      await loadCompanies();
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
          <h1 className="career-title">Manage Companies</h1>
          <p className="career-subtitle">Verify employer organizations and monitor active job postings.</p>
        </div>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="career-stats-grid">
        <div className="career-stat-box">
          <div className="career-stat-top"><span className="career-stat-icon"><RiBuildingLine /></span></div>
          <div className="career-stat-value">{stats.totalCompanies || 0}</div>
          <div className="career-stat-label">Total Companies</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-top"><span className="career-stat-icon"><RiShieldCheckLine /></span></div>
          <div className="career-stat-value">{stats.verifiedCompanies || 0}</div>
          <div className="career-stat-label">Verified Employers</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-value">{stats.pendingCompanies || 0}</div>
          <div className="career-stat-label">Pending Verification</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-value">{stats.totalJobsPosted || 0}</div>
          <div className="career-stat-label">Jobs Posted</div>
        </div>
      </div>

      <div className="career-filter-card">
        <div className="career-filter-row">
          <div>
            <label className="label">Search company</label>
            <input className="input" placeholder="Name or email..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div>
            <label className="label">Industry</label>
            <select className="input" value={industry} onChange={(e) => setIndustry(e.target.value)}>
              <option value="">All Industries</option>
              {industries.map((ind) => <option key={ind} value={ind}>{ind}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Verification Status</label>
            <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="verified">Verified</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading companies...</div>
      ) : (
        <div className="career-table-wrap">
          <table className="career-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Contact</th>
                <th>Industry &amp; Location</th>
                <th>Jobs</th>
                <th>Joined</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{c.companyName}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{c.website || "—"}</div>
                  </td>
                  <td>
                    <div>{c.name}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{c.email}</div>
                  </td>
                  <td>{c.industry || "—"} {c.location ? `• ${c.location}` : ""}</td>
                  <td>{c.jobsCount}</td>
                  <td>{formatDateShort(c.createdAt)}</td>
                  <td>
                    <span className={`badge ${c.isVerified ? "badge-green" : "badge-yellow"}`}>
                      {c.isVerified ? "Verified" : "Pending"}
                    </span>
                  </td>
                  <td>
                    <div className="career-actions-cell">
                      {!c.isVerified && (
                        <button type="button" className="career-btn-sm success" onClick={() => handleVerify(c)}>
                          <RiCheckDoubleLine /> Verify
                        </button>
                      )}
                      <button type="button" className="career-btn-sm danger" onClick={() => setDeleteTarget(c)}>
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
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>Remove Company?</h2>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
              Remove <strong>{deleteTarget.companyName}</strong> and cascade delete its jobs &amp; applications?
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

export default AdminCompanies;
