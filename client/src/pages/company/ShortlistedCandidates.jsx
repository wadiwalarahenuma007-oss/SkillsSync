import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiCalendarCheckLine, RiDownload2Line, RiUserLine } from "react-icons/ri";
import {
  apiClient,
  downloadProtectedFile,
  formatDateShort,
  formatStatusLabel,
  getErrorMessage,
  statusBadgeClass,
} from "../../utils/placementApi";
import { apiUrl, resolveAssetUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const ShortlistedCandidates = () => {
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [ivForm, setIvForm] = useState({
    interviewDate: "",
    interviewTime: "10:30 AM",
    interviewType: "Online Video",
    meetingLink: "",
    interviewerName: "",
  });

  useEffect(() => {
    let active = true;
    apiClient
      .get(apiUrl("/api/company/shortlisted"))
      .then((res) => {
        if (active) setCandidates(res.data?.candidates || []);
      })
      .catch((err) => {
        if (active) setBanner({ type: "error", text: getErrorMessage(err) });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSchedule = async (e) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    try {
      await apiClient.post(apiUrl("/api/company/interviews"), {
        applicationId: scheduleTarget.applicationId,
        ...ivForm,
      });
      setCandidates((prev) =>
        prev.map((c) => (c.applicationId === scheduleTarget.applicationId ? { ...c, status: "interview" } : c))
      );
      setBanner({ type: "success", text: `Interview scheduled with ${scheduleTarget.student?.name}.` });
      setScheduleTarget(null);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Recruiter</p>
          <h1 className="career-title">Shortlisted Candidates</h1>
          <p className="career-subtitle">Strong candidates advancing through your interview pipeline ({candidates.length}).</p>
        </div>
        <Link to="/company/applications" className="btn-secondary">All Applications</Link>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading shortlisted candidates...</div>
      ) : candidates.length === 0 ? (
        <div className="career-empty">No shortlisted candidates yet.</div>
      ) : (
        <div className="career-cards-grid">
          {candidates.map((c) => (
            <div key={c.applicationId} className="career-item-card">
              <div className="career-card-head">
                <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                  <div className="career-avatar-badge">
                    {c.student?.profilePicture ? (
                      <img src={resolveAssetUrl(c.student.profilePicture)} alt={c.student.name} />
                    ) : (
                      (c.student?.name || "S").charAt(0).toUpperCase()
                    )}
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>{c.student?.name}</h3>
                    <p style={{ margin: "0.15rem 0 0", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      {c.jobTitle}
                    </p>
                  </div>
                </div>
                <span className={`badge ${statusBadgeClass(c.status)}`}>{formatStatusLabel(c.status)}</span>
              </div>

              {c.student?.skills && (
                <div className="career-skills-wrap">
                  {c.student.skills.split(",").slice(0, 4).map((s) => (
                    <span key={s} className="career-skill-chip">{s.trim()}</span>
                  ))}
                </div>
              )}

              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                Applied {formatDateShort(c.appliedAt)} {c.student?.location ? `• ${c.student.location}` : ""}
              </div>

              <div className="career-card-actions">
                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                  <Link to={`/company/candidates/${c.student?.id}`} className="career-btn-sm">
                    <RiUserLine /> Profile
                  </Link>
                  {c.resume && (
                    <button
                      type="button"
                      className="career-btn-sm"
                      onClick={() =>
                        downloadProtectedFile(
                          `/api/placement/resumes/${c.resume.id}/download`,
                          c.resume.originalName || "resume.pdf"
                        ).catch((e) => setBanner({ type: "error", text: getErrorMessage(e) }))
                      }
                    >
                      <RiDownload2Line /> Resume
                    </button>
                  )}
                </div>
                <button type="button" className="career-btn-sm primary" onClick={() => setScheduleTarget(c)}>
                  <RiCalendarCheckLine /> Schedule Interview
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {scheduleTarget && (
        <div className="career-modal-backdrop" onClick={() => setScheduleTarget(null)}>
          <div className="career-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>
              Schedule Interview — {scheduleTarget.student?.name}
            </h2>
            <form onSubmit={handleSchedule} style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              <div className="career-form-grid">
                <input type="date" required className="input" value={ivForm.interviewDate} onChange={(e) => setIvForm({ ...ivForm, interviewDate: e.target.value })} />
                <input required className="input" placeholder="10:30 AM" value={ivForm.interviewTime} onChange={(e) => setIvForm({ ...ivForm, interviewTime: e.target.value })} />
                <select className="input" value={ivForm.interviewType} onChange={(e) => setIvForm({ ...ivForm, interviewType: e.target.value })}>
                  <option value="Online Video">Online Video</option>
                  <option value="In-person">In-person</option>
                  <option value="Phone Screening">Phone Screening</option>
                </select>
                <input className="input" placeholder="Interviewer Name" value={ivForm.interviewerName} onChange={(e) => setIvForm({ ...ivForm, interviewerName: e.target.value })} />
              </div>
              <input className="input" placeholder="Meeting Link" value={ivForm.meetingLink} onChange={(e) => setIvForm({ ...ivForm, meetingLink: e.target.value })} />
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
                <button type="button" className="btn-secondary" onClick={() => setScheduleTarget(null)}>Cancel</button>
                <button type="submit" className="btn-primary">Confirm Interview</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShortlistedCandidates;
