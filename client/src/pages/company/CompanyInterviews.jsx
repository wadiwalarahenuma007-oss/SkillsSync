import { useEffect, useState } from "react";
import { RiCalendarLine, RiExternalLinkLine, RiTimeLine } from "react-icons/ri";
import { apiClient, formatDateShort, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const CompanyInterviews = () => {
  const [interviews, setInterviews] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const loadInterviews = async () => {
    setLoading(true);
    try {
      const q = statusFilter ? `?status=${statusFilter}` : "";
      const res = await apiClient.get(apiUrl(`/api/company/interviews${q}`));
      setInterviews(res.data?.interviews || []);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInterviews();
  }, [statusFilter]);

  const updateInterviewStatus = async (id, status) => {
    try {
      await apiClient.put(apiUrl(`/api/company/interviews/${id}`), { status });
      setInterviews((prev) => prev.map((iv) => (iv.id === id ? { ...iv, status } : iv)));
      setBanner({ type: "success", text: `Interview marked as ${status}.` });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Recruiter</p>
          <h1 className="career-title">Scheduled Interviews</h1>
          <p className="career-subtitle">Manage upcoming and completed candidate interviews.</p>
        </div>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="career-tabs">
        {["", "upcoming", "completed", "rescheduled", "cancelled"].map((st) => (
          <button
            key={st || "all"}
            type="button"
            className={`career-tab ${statusFilter === st ? "active" : ""}`}
            onClick={() => setStatusFilter(st)}
          >
            {st ? formatStatusLabel(st) : "All"}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading interviews...</div>
      ) : interviews.length === 0 ? (
        <div className="career-empty">No interviews found for this filter.</div>
      ) : (
        <div className="career-cards-grid">
          {interviews.map((iv) => (
            <div key={iv.id} className="career-item-card">
              <div className="career-card-head">
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>{iv.student?.name}</h3>
                  <p style={{ margin: "0.15rem 0 0", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                    {iv.job?.title}
                  </p>
                </div>
                <span className={`badge ${statusBadgeClass(iv.status)}`}>{formatStatusLabel(iv.status)}</span>
              </div>

              <div className="career-meta-row">
                <span className="career-meta-item"><RiCalendarLine /> {formatDateShort(iv.interviewDate)}</span>
                <span className="career-meta-item"><RiTimeLine /> {iv.interviewTime}</span>
              </div>
              <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                Format: {iv.interviewType} {iv.interviewerName ? `• By ${iv.interviewerName}` : ""}
              </div>

              <div className="career-card-actions">
                {iv.meetingLink && (
                  <a href={iv.meetingLink} target="_blank" rel="noreferrer" className="career-btn-sm">
                    Meeting <RiExternalLinkLine />
                  </a>
                )}
                <div style={{ display: "flex", gap: "0.45rem" }}>
                  {iv.status === "upcoming" && (
                    <button type="button" className="career-btn-sm success" onClick={() => updateInterviewStatus(iv.id, "completed")}>
                      Complete
                    </button>
                  )}
                  {iv.status !== "cancelled" && iv.status !== "completed" && (
                    <button type="button" className="career-btn-sm danger" onClick={() => updateInterviewStatus(iv.id, "cancelled")}>
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CompanyInterviews;
