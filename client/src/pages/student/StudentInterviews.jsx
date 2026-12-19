import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiCalendarLine, RiExternalLinkLine, RiTimeLine, RiUserVoiceLine } from "react-icons/ri";
import { apiClient, formatDateShort, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const StudentInterviews = () => {
  const [interviews, setInterviews] = useState([]);
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiClient
      .get(apiUrl("/api/placement/interviews"))
      .then((res) => {
        if (active) setInterviews(res.data?.interviews || []);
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

  const visible =
    filter === "all" ? interviews : interviews.filter((iv) => iv.status === filter);

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Schedule</p>
          <h1 className="career-title">Interview Schedule</h1>
          <p className="career-subtitle">Track upcoming and completed recruiter interviews.</p>
        </div>
        <Link to="/applications" className="btn-secondary">My Applications</Link>
      </div>

      {error && <div className="career-banner error">{error}</div>}

      <div className="career-tabs">
        {["all", "upcoming", "completed", "rescheduled", "cancelled"].map((s) => (
          <button
            key={s}
            type="button"
            className={`career-tab ${filter === s ? "active" : ""}`}
            onClick={() => setFilter(s)}
          >
            {s === "all" ? `All (${interviews.length})` : formatStatusLabel(s)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading interviews...</div>
      ) : visible.length === 0 ? (
        <div className="career-empty">
          <p>No interviews in this view.</p>
        </div>
      ) : (
        <div className="career-cards-grid">
          {visible.map((iv) => (
            <div key={iv.id} className="career-item-card">
              <div className="career-card-head">
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>{iv.job?.title}</h3>
                  <p style={{ margin: "0.2rem 0 0", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                    {iv.job?.companyName}
                  </p>
                </div>
                <span className={`badge ${statusBadgeClass(iv.status)}`}>
                  {formatStatusLabel(iv.status)}
                </span>
              </div>

              <div className="career-meta-row">
                <span className="career-meta-item"><RiCalendarLine /> {formatDateShort(iv.interviewDate)}</span>
                <span className="career-meta-item"><RiTimeLine /> {iv.interviewTime}</span>
                {iv.interviewerName && (
                  <span className="career-meta-item"><RiUserVoiceLine /> {iv.interviewerName}</span>
                )}
              </div>

              <div className="career-skills-wrap">
                <span className="badge badge-cyan">{iv.interviewType}</span>
              </div>

              <div className="career-card-actions">
                <button type="button" className="career-btn-sm" onClick={() => setSelected(iv)}>
                  Details
                </button>
                {iv.meetingLink ? (
                  <a
                    href={iv.meetingLink}
                    target="_blank"
                    rel="noreferrer"
                    className="career-btn-sm primary"
                  >
                    Join Link <RiExternalLinkLine />
                  </a>
                ) : (
                  <Link to={`/jobs/${iv.job?.id}`} className="career-btn-sm">View Job</Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className="career-modal-backdrop" onClick={() => setSelected(null)}>
          <div className="career-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 700 }}>
              {selected.job?.title} — Interview Details
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", fontSize: "0.9rem" }}>
              <div><strong>Company:</strong> {selected.job?.companyName}</div>
              <div><strong>Date &amp; Time:</strong> {formatDateShort(selected.interviewDate)} at {selected.interviewTime}</div>
              <div><strong>Format:</strong> {selected.interviewType}</div>
              <div><strong>Interviewer:</strong> {selected.interviewerName || "Hiring Team"}</div>
              <div><strong>Status:</strong> {formatStatusLabel(selected.status)}</div>
              {selected.meetingLink && (
                <div>
                  <strong>Meeting Link:</strong>{" "}
                  <a href={selected.meetingLink} target="_blank" rel="noreferrer" style={{ color: "#22d3ee" }}>
                    {selected.meetingLink}
                  </a>
                </div>
              )}
              {selected.notes && (
                <div>
                  <strong>Notes:</strong>
                  <p style={{ margin: "0.25rem 0 0", color: "var(--text-secondary)" }}>{selected.notes}</p>
                </div>
              )}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="button" className="btn-primary" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentInterviews;
