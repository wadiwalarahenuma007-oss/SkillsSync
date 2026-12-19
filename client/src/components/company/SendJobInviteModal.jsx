import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiCloseLine, RiSendPlane2Line } from "react-icons/ri";
import { apiClient, formatStatusLabel, getErrorMessage, statusBadgeClass } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";

const SendJobInviteModal = ({ candidate, activeJobs, onClose, onInvited }) => {
  const [selectedJobId, setSelectedJobId] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!candidate) return;
    const invitedIds = new Set((candidate.invitations || []).map((i) => String(i.jobId)));
    const appliedIds = new Set((candidate.appliedJobs || []).map((a) => String(a.jobId)));
    const firstEligible = (activeJobs || []).find(
      (j) => !invitedIds.has(String(j.id)) && !appliedIds.has(String(j.id))
    );
    setSelectedJobId(firstEligible?.id || activeJobs?.[0]?.id || "");
    setMessage(
      `Hi ${candidate.name?.split(" ")[0] || "there"}, we reviewed your SkillSync profile and would love to invite you to apply for this opening.`
    );
    setError("");
  }, [candidate, activeJobs]);

  if (!candidate) return null;

  const invitedMap = new Map(
    (candidate.invitations || []).map((i) => [String(i.jobId), i])
  );
  const appliedMap = new Map(
    (candidate.appliedJobs || []).map((a) => [String(a.jobId), a])
  );

  const existingInvite = invitedMap.get(String(selectedJobId));
  const existingApp = appliedMap.get(String(selectedJobId));
  const alreadyHandled = Boolean(existingInvite || existingApp);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedJobId || submitting || alreadyHandled) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await apiClient.post(
        apiUrl(`/api/company/candidates/${candidate.id}/invite`),
        { jobId: selectedJobId, message }
      );
      if (onInvited) {
        onInvited(candidate.id, res.data?.invitation, res.data?.message);
      }
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Could not send job invitation."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="career-modal-backdrop" onClick={onClose}>
      <div
        className="career-modal"
        style={{ maxWidth: 520 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-modal-title"
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem" }}>
          <div>
            <p className="career-eyebrow" style={{ marginBottom: "0.2rem" }}>Direct Talent Outreach</p>
            <h2 id="invite-modal-title" style={{ margin: 0, fontSize: "1.18rem", fontWeight: 700 }}>
              Invite {candidate.name}
            </h2>
          </div>
          <button type="button" className="career-btn-sm" onClick={onClose} aria-label="Close">
            <RiCloseLine size={16} />
          </button>
        </div>

        <p style={{ margin: "0.55rem 0 1rem", fontSize: "0.86rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>
          Select one of your active jobs to send an application invitation directly to this candidate.
        </p>

        {activeJobs.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
            <div className="career-banner warning" style={{ margin: 0 }}>
              You do not have any active job postings right now. Post an active job first to invite candidates.
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.65rem" }}>
              <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
              <Link to="/company/post-job" className="btn-primary">Post New Job</Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
            <div>
              <label className="label" htmlFor="invite-job-select">Select Active Job *</label>
              <select
                id="invite-job-select"
                className="input"
                value={selectedJobId}
                onChange={(e) => {
                  setSelectedJobId(e.target.value);
                  setError("");
                }}
              >
                {activeJobs.map((j) => {
                  const inv = invitedMap.get(String(j.id));
                  const app = appliedMap.get(String(j.id));
                  const tag = app
                    ? ` (Applied: ${formatStatusLabel(app.status)})`
                    : inv
                    ? ` (Invited: ${formatStatusLabel(inv.status)})`
                    : "";
                  return (
                    <option key={j.id} value={j.id}>
                      {j.title}{j.location ? ` — ${j.location}` : ""}{tag}
                    </option>
                  );
                })}
              </select>
            </div>

            {existingApp && (
              <div className="career-banner info" style={{ margin: 0 }}>
                {candidate.name} has already applied to this role (Status:{" "}
                <span className={`badge ${statusBadgeClass(existingApp.status)}`}>
                  {formatStatusLabel(existingApp.status)}
                </span>
                ).
              </div>
            )}

            {!existingApp && existingInvite && (
              <div className="career-banner info" style={{ margin: 0 }}>
                You already sent an invitation for this job (Status:{" "}
                <span className={`badge ${statusBadgeClass(existingInvite.status)}`}>
                  {formatStatusLabel(existingInvite.status)}
                </span>
                ).
              </div>
            )}

            <div>
              <label className="label" htmlFor="invite-note">Personal Message (Optional)</label>
              <textarea
                id="invite-note"
                className="input"
                rows={4}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share why they are a great fit for this role..."
              />
            </div>

            {error && (
              <div className="career-banner error" style={{ margin: 0 }}>
                {error}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.65rem", marginTop: "0.25rem" }}>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={submitting || !selectedJobId || alreadyHandled}
                data-testid="confirm-send-invite-btn"
              >
                <RiSendPlane2Line /> {submitting ? "Sending..." : "Send Job Invite"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default SendJobInviteModal;
