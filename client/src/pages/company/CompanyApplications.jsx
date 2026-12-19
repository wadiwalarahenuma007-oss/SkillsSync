import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { RiCalendarCheckLine, RiDownload2Line, RiUserLine } from "react-icons/ri";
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

const CompanyApplications = () => {
  const [searchParams] = useSearchParams();
  const initialJobId = searchParams.get("jobId") || "";

  const [applications, setApplications] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [ivForm, setIvForm] = useState({
    interviewDate: "",
    interviewTime: "11:00 AM",
    interviewType: "Online Video",
    meetingLink: "",
    interviewerName: "",
    notes: "",
  });

  const loadApps = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (initialJobId) params.set("jobId", initialJobId);
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await apiClient.get(apiUrl(`/api/company/applications?${params.toString()}`));
      setApplications(res.data?.applications || []);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApps();
  }, [initialJobId, statusFilter, search]);

  const updateStatus = async (appId, status) => {
    try {
      await apiClient.put(apiUrl(`/api/company/applications/${appId}/status`), { status });
      setApplications((prev) => prev.map((a) => (a.id === appId ? { ...a, status } : a)));
      setBanner({ type: "success", text: `Candidate updated to ${formatStatusLabel(status)}.` });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    try {
      await apiClient.post(apiUrl("/api/company/interviews"), {
        applicationId: scheduleTarget.id,
        ...ivForm,
      });
      setApplications((prev) =>
        prev.map((a) => (a.id === scheduleTarget.id ? { ...a, status: "interview" } : a))
      );
      setBanner({ type: "success", text: `Interview scheduled for ${scheduleTarget.student?.name}.` });
      setScheduleTarget(null);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Hiring Pipeline</p>
          <h1 className="career-title">Applicant Tracking</h1>
          <p className="career-subtitle">Review candidates, download resumes, shortlist talent, and schedule interviews.</p>
        </div>
        <Link to="/company/shortlisted" className="btn-secondary">Shortlisted Candidates</Link>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="career-filter-card">
        <div className="career-filter-row">
          <div>
            <label className="label">Search applicant or role</label>
            <input className="input" placeholder="Candidate name, email, or job..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div>
            <label className="label">Application Stage</label>
            <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Stages</option>
              <option value="review">In Review</option>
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
      ) : applications.length === 0 ? (
        <div className="career-empty">No applications match your filter.</div>
      ) : (
        <div className="career-table-wrap">
          <table className="career-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Job Role</th>
                <th>Resume</th>
                <th>Applied On</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((app) => (
                <tr key={app.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{app.student?.name}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                      {app.student?.email} • {app.student?.course || "Student"}
                    </div>
                  </td>
                  <td>{app.job?.title}</td>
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
                        <RiDownload2Line /> Resume
                      </button>
                    ) : (
                      <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>—</span>
                    )}
                  </td>
                  <td>{formatDateShort(app.appliedAt)}</td>
                  <td>
                    <span className={`badge ${statusBadgeClass(app.status)}`}>{formatStatusLabel(app.status)}</span>
                  </td>
                  <td>
                    <div className="career-actions-cell">
                      <Link to={`/company/candidates/${app.student?.id}`} className="career-btn-sm">
                        <RiUserLine /> Profile
                      </Link>
                      {app.status !== "shortlisted" && (
                        <button type="button" className="career-btn-sm success" onClick={() => updateStatus(app.id, "shortlisted")}>
                          Shortlist
                        </button>
                      )}
                      <button
                        type="button"
                        className="career-btn-sm primary"
                        onClick={() => setScheduleTarget(app)}
                      >
                        <RiCalendarCheckLine /> Interview
                      </button>
                      {app.status !== "offered" && (
                        <button type="button" className="career-btn-sm success" onClick={() => updateStatus(app.id, "offered")}>
                          Offer
                        </button>
                      )}
                      {app.status !== "rejected" && (
                        <button type="button" className="career-btn-sm danger" onClick={() => updateStatus(app.id, "rejected")}>
                          Reject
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

      {scheduleTarget && (
        <div className="career-modal-backdrop" onClick={() => setScheduleTarget(null)}>
          <div className="career-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>
              Schedule Interview — {scheduleTarget.student?.name}
            </h2>
            <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              Role: {scheduleTarget.job?.title}
            </p>
            <form onSubmit={handleScheduleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              <div className="career-form-grid">
                <div>
                  <label className="label">Date *</label>
                  <input type="date" required className="input" value={ivForm.interviewDate} onChange={(e) => setIvForm({ ...ivForm, interviewDate: e.target.value })} />
                </div>
                <div>
                  <label className="label">Time *</label>
                  <input required className="input" placeholder="11:00 AM" value={ivForm.interviewTime} onChange={(e) => setIvForm({ ...ivForm, interviewTime: e.target.value })} />
                </div>
                <div>
                  <label className="label">Interview Type</label>
                  <select className="input" value={ivForm.interviewType} onChange={(e) => setIvForm({ ...ivForm, interviewType: e.target.value })}>
                    <option value="Online Video">Online Video</option>
                    <option value="In-person">In-person</option>
                    <option value="Phone Screening">Phone Screening</option>
                  </select>
                </div>
                <div>
                  <label className="label">Interviewer Name</label>
                  <input className="input" placeholder="HR Manager" value={ivForm.interviewerName} onChange={(e) => setIvForm({ ...ivForm, interviewerName: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Meeting Link / Location</label>
                <input className="input" placeholder="https://meet.google.com/..." value={ivForm.meetingLink} onChange={(e) => setIvForm({ ...ivForm, meetingLink: e.target.value })} />
              </div>
              <div>
                <label className="label">Notes</label>
                <textarea className="input" rows={2} value={ivForm.notes} onChange={(e) => setIvForm({ ...ivForm, notes: e.target.value })} />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
                <button type="button" className="btn-secondary" onClick={() => setScheduleTarget(null)}>Cancel</button>
                <button type="submit" className="btn-primary">Confirm Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CompanyApplications;
