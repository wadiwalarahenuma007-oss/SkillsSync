import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiCalendarCheckLine, RiStarLine, RiTrophyLine } from "react-icons/ri";
import { apiClient, formatDateShort, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const ShortlistedJobs = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiClient
      .get(apiUrl("/api/placement/shortlisted"))
      .then((res) => {
        if (active) setItems(res.data?.shortlisted || []);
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

  const interviewsScheduled = items.filter((i) => i.interview || i.status === "interview").length;
  const offersCount = items.filter((i) => ["selected", "offered"].includes(i.status)).length;

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Screening Progress</p>
          <h1 className="career-title">Shortlisted Jobs</h1>
          <p className="career-subtitle">Positions where you cleared initial recruiter screening.</p>
        </div>
        <Link to="/interviews" className="btn-primary">View Interviews</Link>
      </div>

      {error && <div className="career-banner error">{error}</div>}

      <div className="career-stats-grid">
        <div className="career-stat-box">
          <div className="career-stat-top"><span className="career-stat-icon"><RiStarLine /></span></div>
          <div className="career-stat-value">{items.length}</div>
          <div className="career-stat-label">Total Shortlisted</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-top"><span className="career-stat-icon"><RiCalendarCheckLine /></span></div>
          <div className="career-stat-value">{interviewsScheduled}</div>
          <div className="career-stat-label">Interviews Scheduled</div>
        </div>
        <div className="career-stat-box">
          <div className="career-stat-top"><span className="career-stat-icon"><RiTrophyLine /></span></div>
          <div className="career-stat-value">{offersCount}</div>
          <div className="career-stat-label">Offers Received</div>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading shortlisted roles...</div>
      ) : items.length === 0 ? (
        <div className="career-empty">
          <p>No shortlisted applications yet.</p>
          <Link to="/jobs" className="btn-primary">Explore Jobs</Link>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {items.map((item) => (
            <div key={item.id} className="card" style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
              <div className="career-header">
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
                    <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>{item.job?.title}</h3>
                    <span className={`badge ${statusBadgeClass(item.status)}`}>
                      {formatStatusLabel(item.status)}
                    </span>
                  </div>
                  <p style={{ margin: "0.25rem 0 0", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                    {item.job?.companyName} • {item.job?.employmentType} • {item.job?.location}
                  </p>
                </div>

                <div className="career-header-actions">
                  {item.interview && (
                    <Link to="/interviews" className="career-btn-sm primary">View Interview</Link>
                  )}
                  <Link to={`/jobs/${item.job?.id}`} className="career-btn-sm">View Job</Link>
                </div>
              </div>

              {item.interview ? (
                <div className="career-banner success">
                  <span>
                    Interview scheduled for{" "}
                    <strong>{formatDateShort(item.interview.interviewDate)}</strong> at{" "}
                    <strong>{item.interview.interviewTime}</strong> ({item.interview.interviewType})
                  </span>
                </div>
              ) : (
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  Next: Waiting for recruiter to schedule an interview slot.
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ShortlistedJobs;
