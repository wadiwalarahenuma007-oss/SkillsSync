import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { RiArrowLeftLine, RiDownload2Line, RiMailLine, RiMapPinLine, RiPhoneLine } from "react-icons/ri";
import { apiClient, downloadProtectedFile, formatDateShort, getErrorMessage } from "../../utils/placementApi";
import { apiUrl, resolveAssetUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const CandidateDetails = () => {
  const { studentId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    let active = true;
    apiClient
      .get(apiUrl(`/api/company/candidates/${studentId}`))
      .then((res) => {
        if (active) setData(res.data);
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
  }, [studentId]);

  if (loading) {
    return (
      <div className="career-page">
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading candidate profile...</div>
      </div>
    );
  }

  const c = data?.candidate;
  if (!c) {
    return (
      <div className="career-page">
        <div className="career-empty">
          <p>{banner?.text || "Candidate not found."}</p>
          <Link to="/company/candidates" className="btn-primary">Back to Candidates</Link>
        </div>
      </div>
    );
  }

  const resumes = data?.resumes || [];
  const education = data?.education || [];
  const experience = data?.experience || [];
  const projects = data?.projects || [];
  const certificates = data?.certificates || [];

  return (
    <div className="career-page">
      <div className="career-header">
        <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <Link to="/company/candidates" className="btn-secondary"><RiArrowLeftLine /> Back</Link>
          <div className="career-avatar-badge" style={{ width: 54, height: 54 }}>
            {c.profilePicture ? (
              <img src={resolveAssetUrl(c.profilePicture)} alt={c.name} />
            ) : (
              (c.name || "S").charAt(0).toUpperCase()
            )}
          </div>
          <div>
            <p className="career-eyebrow">SkillSync Candidate Profile</p>
            <h1 className="career-title">{c.name}</h1>
            <div className="career-meta-row" style={{ marginTop: "0.25rem" }}>
              <span className="career-meta-item"><RiMailLine /> {c.email}</span>
              {c.phone && <span className="career-meta-item"><RiPhoneLine /> {c.phone}</span>}
              {c.location && <span className="career-meta-item"><RiMapPinLine /> {c.location}</span>}
            </div>
          </div>
        </div>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="career-split-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>About &amp; Skills</h2>
            <p style={{ margin: 0, color: "var(--text-secondary)", lineHeight: 1.65 }}>
              {c.bio || "SkillSync candidate profile."}
            </p>
            <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
              <strong>Course:</strong> {c.course || "—"} {c.university ? `• ${c.university}` : ""}
            </div>
            <div className="career-skills-wrap">
              {(c.skills || []).map((s) => (
                <span key={s} className="career-skill-chip">{s}</span>
              ))}
            </div>
          </div>

          {education.length > 0 && (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Education</h2>
              {education.map((e) => (
                <div key={e.id} style={{ paddingBottom: "0.5rem", borderBottom: "1px solid var(--border-color)" }}>
                  <div style={{ fontWeight: 600 }}>{e.institution}</div>
                  <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                    {e.degree} {e.fieldOfStudy} ({e.startYear}–{e.endYear || "Present"}) {e.grade ? `• ${e.grade}` : ""}
                  </div>
                </div>
              ))}
            </div>
          )}

          {experience.length > 0 && (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Experience</h2>
              {experience.map((e) => (
                <div key={e.id} style={{ paddingBottom: "0.5rem", borderBottom: "1px solid var(--border-color)" }}>
                  <div style={{ fontWeight: 600 }}>{e.title} {e.company ? `at ${e.company}` : ""}</div>
                  <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>{e.startDate}–{e.endDate || "Present"}</div>
                  {e.description && <p style={{ margin: "0.25rem 0 0", fontSize: "0.84rem", color: "var(--text-secondary)" }}>{e.description}</p>}
                </div>
              ))}
            </div>
          )}

          {projects.length > 0 && (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Projects</h2>
              {projects.map((p) => (
                <div key={p.id}>
                  <div style={{ fontWeight: 600 }}>{p.title}</div>
                  {p.skillsUsed && <span className="badge badge-primary">{p.skillsUsed}</span>}
                  {p.description && <p style={{ margin: "0.25rem 0 0", fontSize: "0.84rem", color: "var(--text-secondary)" }}>{p.description}</p>}
                </div>
              ))}
            </div>
          )}

          {certificates.length > 0 && (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>External Certificates</h2>
              {certificates.map((cert) => (
                <div key={cert.id}>
                  <div style={{ fontWeight: 600 }}>{cert.title}</div>
                  <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>{cert.issuingOrganization}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Protected Resume Downloads */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Resumes</h2>
          {resumes.length === 0 ? (
            <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              No uploaded resume files found.
            </p>
          ) : (
            resumes.map((r) => (
              <div
                key={r.id}
                style={{
                  padding: "0.85rem",
                  borderRadius: "0.75rem",
                  border: "1px solid var(--border-color)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.5rem",
                }}
              >
                <div style={{ fontWeight: 600 }}>{r.title}</div>
                <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                  {r.originalName} • {formatDateShort(r.createdAt)}
                </div>
                <button
                  type="button"
                  className="career-btn-sm primary"
                  onClick={() =>
                    downloadProtectedFile(`/api/placement/resumes/${r.id}/download`, r.originalName || "resume.pdf").catch((e) =>
                      setBanner({ type: "error", text: getErrorMessage(e) })
                    )
                  }
                >
                  <RiDownload2Line /> Download Resume
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default CandidateDetails;
