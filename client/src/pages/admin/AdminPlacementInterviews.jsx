import { useEffect, useState } from "react";
import { apiClient, formatDateShort, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const AdminPlacementInterviews = () => {
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiClient
      .get(apiUrl("/api/admin/interviews"))
      .then((res) => setInterviews(res.data?.interviews || []))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Admin Control</p>
          <h1 className="career-title">Placement Interviews</h1>
          <p className="career-subtitle">Platform-wide recruiter interview schedule overview ({interviews.length} scheduled).</p>
        </div>
      </div>

      {error && <div className="career-banner error">{error}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading interviews...</div>
      ) : interviews.length === 0 ? (
        <div className="career-empty">No placement interviews found.</div>
      ) : (
        <div className="career-table-wrap">
          <table className="career-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Position</th>
                <th>Company</th>
                <th>Schedule</th>
                <th>Format</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {interviews.map((iv) => (
                <tr key={iv.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{iv.studentName}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{iv.studentEmail}</div>
                  </td>
                  <td>{iv.jobTitle}</td>
                  <td>{iv.companyName}</td>
                  <td>{formatDateShort(iv.interviewDate)} • {iv.interviewTime}</td>
                  <td>{iv.interviewType}</td>
                  <td>
                    <span className={`badge ${statusBadgeClass(iv.status)}`}>{formatStatusLabel(iv.status)}</span>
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

export default AdminPlacementInterviews;
