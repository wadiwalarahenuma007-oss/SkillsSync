import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { apiClient, getErrorMessage } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const AdminPlacementReports = () => {
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    apiClient
      .get(apiUrl(`/api/admin/placement-reports?year=${year}`))
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [year]);

  const stats = data?.stats || {};
  const chartData = (data?.monthlyApplications || []).map((count, i) => ({
    month: MONTHS[i],
    applications: count,
  }));

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Analytics</p>
          <h1 className="career-title">Placement Statistics &amp; Reports</h1>
          <p className="career-subtitle">Track hiring funnel metrics, student placements, and monthly trends.</p>
        </div>
        <select className="input" style={{ width: 130 }} value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[2026, 2025, 2024].map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>

      {error && <div className="career-banner error">{error}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading placement analytics...</div>
      ) : (
        <>
          <div className="career-stats-grid">
            <div className="career-stat-box">
              <div className="career-stat-value">{stats.totalStudents || 0}</div>
              <div className="career-stat-label">Registered Students</div>
            </div>
            <div className="career-stat-box">
              <div className="career-stat-value">{stats.totalCompanies || 0}</div>
              <div className="career-stat-label">Employer Accounts</div>
            </div>
            <div className="career-stat-box">
              <div className="career-stat-value">{stats.activeJobs || 0} / {stats.totalJobs || 0}</div>
              <div className="career-stat-label">Active / Total Jobs</div>
            </div>
            <div className="career-stat-box">
              <div className="career-stat-value">{stats.totalApplications || 0}</div>
              <div className="career-stat-label">Applications</div>
            </div>
            <div className="career-stat-box">
              <div className="career-stat-value">{stats.placementRatePct || 0}%</div>
              <div className="career-stat-label">Selection Rate ({stats.placements || 0} placed)</div>
            </div>
          </div>

          <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>
              Monthly Applications ({year})
            </h2>
            <div style={{ width: "100%", height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="month" stroke="#94a3b8" />
                  <YAxis stroke="#94a3b8" allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="applications" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default AdminPlacementReports;
