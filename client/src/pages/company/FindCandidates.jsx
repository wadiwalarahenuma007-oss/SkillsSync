import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiDownload2Line, RiMapPinLine, RiSendPlaneLine, RiUserLine } from "react-icons/ri";
import { apiClient, downloadProtectedFile, getErrorMessage } from "../../utils/placementApi";
import { apiUrl, resolveAssetUrl } from "../../utils/api";
import SendJobInviteModal from "../../components/company/SendJobInviteModal";
import "../../styles/Placement/Placement.css";

const FindCandidates = () => {
  const [candidates, setCandidates] = useState([]);
  const [activeJobs, setActiveJobs] = useState([]);
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [inviteTarget, setInviteTarget] = useState(null);

  useEffect(() => {
    let active = true;
    apiClient
      .get(apiUrl("/api/company/jobs?status=active"))
      .then((res) => {
        if (active) setActiveJobs(res.data?.jobs || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (location.trim()) params.set("location", location.trim());

    apiClient
      .get(apiUrl(`/api/company/candidates?${params.toString()}`))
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
  }, [search, location]);

  const handleInvited = (studentId, invitation, msg) => {
    setCandidates((prev) =>
      prev.map((c) =>
        c.id === studentId
          ? { ...c, invitations: [invitation, ...(c.invitations || [])] }
          : c
      )
    );
    setBanner({
      type: "success",
      text: msg || "Job invitation sent to candidate!",
    });
  };

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Talent Search</p>
          <h1 className="career-title">Find Candidates</h1>
          <p className="career-subtitle">
            Discover verified SkillSync students by skills, course, or location ({candidates.length} candidates).
          </p>
        </div>
        <Link to="/company/post-job" className="btn-primary">Post New Job</Link>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="career-filter-card">
        <div className="career-filter-row">
          <div>
            <label className="label">Search by skill, course, or name</label>
            <input
              className="input"
              placeholder="e.g. React, Python, TY-BCA..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Location</label>
            <input
              className="input"
              placeholder="e.g. Surat, Gujarat..."
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          <div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setSearch("");
                setLocation("");
              }}
              style={{ width: "100%", justifyContent: "center" }}
            >
              Reset Filters
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Searching candidates...</div>
      ) : candidates.length === 0 ? (
        <div className="career-empty">No candidates matched your search criteria.</div>
      ) : (
        <div className="career-cards-grid">
          {candidates.map((c) => (
            <div key={c.id} className="career-item-card">
              <div className="career-card-head">
                <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", minWidth: 0 }}>
                  <div className="career-avatar-badge">
                    {c.profilePicture ? (
                      <img src={resolveAssetUrl(c.profilePicture)} alt={c.name} />
                    ) : (
                      (c.name || "S").charAt(0).toUpperCase()
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: "1.02rem", fontWeight: 700 }}>{c.name}</h3>
                    <p style={{ margin: "0.15rem 0 0", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      {c.course || "Student"} {c.location ? `• ${c.location}` : ""}
                    </p>
                  </div>
                </div>
                {(c.invitations || []).length > 0 && (
                  <span className="badge badge-cyan">
                    Invited ({c.invitations.length})
                  </span>
                )}
              </div>

              {c.location && (
                <div className="career-meta-row">
                  <span className="career-meta-item"><RiMapPinLine /> {c.location}</span>
                </div>
              )}

              <div className="career-skills-wrap">
                {(c.skills || []).length === 0 ? (
                  <span className="career-skill-chip">No skills listed</span>
                ) : (
                  c.skills.slice(0, 5).map((s) => (
                    <span key={s} className="career-skill-chip">{s}</span>
                  ))
                )}
              </div>

              {c.bio && (
                <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>
                  {c.bio.slice(0, 120)}{c.bio.length > 120 ? "..." : ""}
                </p>
              )}

              <div className="career-card-actions">
                <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                  {c.hasResume ? (
                    <button
                      type="button"
                      className="career-btn-sm"
                      onClick={() =>
                        downloadProtectedFile(
                          `/api/company/candidates/${c.id}/resume/download`,
                          `${c.name.replace(/\s+/g, "_")}_Resume.pdf`
                        ).catch((e) => setBanner({ type: "error", text: getErrorMessage(e) }))
                      }
                    >
                      <RiDownload2Line /> Resume
                    </button>
                  ) : (
                    <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>No resume</span>
                  )}
                  <Link to={`/company/candidates/${c.id}`} className="career-btn-sm">
                    <RiUserLine /> Profile
                  </Link>
                </div>
                <button
                  type="button"
                  className="career-btn-sm primary"
                  onClick={() => setInviteTarget(c)}
                  data-testid={`invite-candidate-btn-${c.id}`}
                >
                  <RiSendPlaneLine /> Send Invite
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SendJobInviteModal
        candidate={inviteTarget}
        activeJobs={activeJobs}
        onClose={() => setInviteTarget(null)}
        onInvited={handleInvited}
      />
    </div>
  );
};

export default FindCandidates;
