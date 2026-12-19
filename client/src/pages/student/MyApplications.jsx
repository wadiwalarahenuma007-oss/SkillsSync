import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiCheckDoubleLine, RiCloseLine, RiDeleteBinLine, RiFileTextLine, RiMailCheckLine } from "react-icons/ri";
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

const STATUS_TABS = ["all", "invitations", "review", "shortlisted", "interview", "selected", "offered", "rejected"];

const MyApplications = () => {
  const [applications, setApplications] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [resumes, setResumes] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [respondingId, setRespondingId] = useState(null);
  const [acceptTarget, setAcceptTarget] = useState(null);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [coverLetter, setCoverLetter] = useState("");

  const loadApplications = async () => {
    setLoading(true);
    try {
      const [appsRes, invRes, resRes] = await Promise.all([
        apiClient.get(apiUrl("/api/placement/applications")),
        apiClient.get(apiUrl("/api/placement/invitations")).catch(() => ({ data: { invitations: [] } })),
        apiClient.get(apiUrl("/api/placement/resumes")).catch(() => ({ data: { resumes: [] } })),
      ]);
      setApplications(appsRes.data?.applications || []);
      setInvitations(invRes.data?.invitations || []);
      const resList = resRes.data?.resumes || [];
      setResumes(resList);
      if (resList[0]) setSelectedResumeId(resList[0].id);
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

  const handleDeclineInvite = async (inv) => {
    if (!inv || respondingId) return;
    setRespondingId(inv.id);
    try {
      await apiClient.post(apiUrl(`/api/placement/invitations/${inv.id}/respond`), {
        action: "decline",
      });
      setInvitations((prev) =>
        prev.map((item) => (item.id === inv.id ? { ...item, status: "declined" } : item))
      );
      setBanner({ type: "info", text: `Declined invitation for ${inv.job?.title}.` });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setRespondingId(null);
    }
  };

  const openAcceptModal = (inv) => {
    setAcceptTarget(inv);
    setCoverLetter("Applied via company recruitment invitation.");
    if (!selectedResumeId && resumes[0]) {
      setSelectedResumeId(resumes[0].id);
    }
  };

  const handleAcceptInviteSubmit = async (e) => {
    e.preventDefault();
    if (!acceptTarget || respondingId) return;
    setRespondingId(acceptTarget.id);
    try {
      const res = await apiClient.post(apiUrl(`/api/placement/invitations/${acceptTarget.id}/respond`), {
        action: "accept",
        resumeId: selectedResumeId || undefined,
        coverLetter,
      });
      setBanner({
        type: "success",
        text: res.data?.message || `Applied to ${acceptTarget.job?.title}!`,
      });
      setAcceptTarget(null);
      await loadApplications();
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setRespondingId(null);
    }
  };

  const pendingInvitesCount = invitations.filter((i) => i.status === "pending").length;

  const visible =
    statusFilter === "all"
      ? applications
      : statusFilter === "invitations"
      ? []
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

      {pendingInvitesCount > 0 && statusFilter !== "invitations" && (
        <div
          className="career-banner info"
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}
        >
          <span>
            <RiMailCheckLine style={{ verticalAlign: "middle", marginRight: "0.35rem" }} />
            You have <strong>{pendingInvitesCount}</strong> pending job{" "}
            {pendingInvitesCount === 1 ? "invitation" : "invitations"} from companies!
          </span>
          <button
            type="button"
            className="career-btn-sm primary"
            onClick={() => setStatusFilter("invitations")}
            data-testid="view-invitations-banner-btn"
          >
            Review Invitations
          </button>
        </div>
      )}

      <div className="career-tabs">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            className={`career-tab ${statusFilter === tab ? "active" : ""}`}
            onClick={() => setStatusFilter(tab)}
            data-testid={`applications-tab-${tab}`}
          >
            {tab === "all"
              ? `All (${applications.length})`
              : tab === "invitations"
              ? `Job Invitations (${invitations.length})`
              : formatStatusLabel(tab)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading applications...</div>
      ) : statusFilter === "invitations" ? (
        invitations.length === 0 ? (
          <div className="career-empty">
            <p>No company job invitations yet. Keep your SkillSync profile and resume updated!</p>
            <Link to="/career-profile" className="btn-primary">Update Career Profile</Link>
          </div>
        ) : (
          <div className="career-cards-grid">
            {invitations.map((inv) => (
              <div key={inv.id} className="career-item-card" data-testid={`job-invite-card-${inv.id}`}>
                <div className="career-card-head">
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1.02rem", fontWeight: 700 }}>{inv.job?.title}</h3>
                    <p style={{ margin: "0.15rem 0 0", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                      {inv.companyName} {inv.job?.location ? `• ${inv.job.location}` : ""}
                    </p>
                  </div>
                  <span
                    className={`badge ${statusBadgeClass(
                      inv.status === "accepted" ? "selected" : inv.status === "declined" ? "rejected" : "pending"
                    )}`}
                  >
                    {formatStatusLabel(inv.status)}
                  </span>
                </div>

                {inv.message && (
                  <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>
                    "{inv.message}"
                  </p>
                )}

                <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                  Invited {inv.createdAgo || formatDateShort(inv.createdAt)}
                </div>

                <div className="career-card-actions">
                  <Link to={`/jobs/${inv.job?.id}`} className="career-btn-sm">View Job</Link>
                  {inv.status === "pending" && (
                    <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="career-btn-sm danger"
                        disabled={respondingId === inv.id}
                        onClick={() => handleDeclineInvite(inv)}
                      >
                        <RiCloseLine /> Decline
                      </button>
                      <button
                        type="button"
                        className="career-btn-sm primary"
                        disabled={respondingId === inv.id}
                        onClick={() => openAcceptModal(inv)}
                        data-testid={`accept-invite-btn-${inv.id}`}
                      >
                        <RiCheckDoubleLine /> Accept &amp; Apply
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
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

      {acceptTarget && (
        <div className="career-modal-backdrop" onClick={() => setAcceptTarget(null)}>
          <div className="career-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>
              Accept Invitation &amp; Apply
            </h2>
            <p style={{ margin: "0.45rem 0 0.9rem", fontSize: "0.88rem", color: "var(--text-secondary)" }}>
              Submitting your application for <strong>{acceptTarget.job?.title}</strong> at{" "}
              <strong>{acceptTarget.companyName}</strong>.
            </p>
            <form onSubmit={handleAcceptInviteSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
              <div>
                <label className="label" htmlFor="invite-resume-select">Select Resume</label>
                {resumes.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                    No uploaded resume found — your SkillSync profile will still be shared.
                  </p>
                ) : (
                  <select
                    id="invite-resume-select"
                    className="input"
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                  >
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title || r.originalName}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="label" htmlFor="invite-cover-letter">Message to Recruiter (Optional)</label>
                <textarea
                  id="invite-cover-letter"
                  className="input"
                  rows={3}
                  maxLength={2000}
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
                <button type="button" className="btn-secondary" onClick={() => setAcceptTarget(null)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={Boolean(respondingId)} data-testid="confirm-accept-invite-btn">
                  {respondingId ? "Applying..." : "Confirm & Apply"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyApplications;
