import { useEffect, useState } from "react";
import {
  RiAddLine,
  RiAwardLine,
  RiBriefcaseLine,
  RiCodeSSlashLine,
  RiDeleteBinLine,
  RiDownload2Line,
  RiFileTextLine,
  RiGraduationCapLine,
  RiUploadCloud2Line,
} from "react-icons/ri";
import {
  apiClient,
  downloadProtectedFile,
  formatDateShort,
  getErrorMessage,
} from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const SECTIONS = [
  { id: "overview", label: "Career Details" },
  { id: "resumes", label: "Resumes" },
  { id: "education", label: "Education" },
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "certificates", label: "External Certificates" },
];

const CareerProfile = ({ initialTab = "overview" }) => {
  const [tab, setTab] = useState(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [profileForm, setProfileForm] = useState({
    name: "",
    phone: "",
    course: "",
    university: "",
    location: "",
    careerAvailability: "",
    skillsCsv: "",
    bio: "",
    github: "",
    linkedin: "",
    portfolio: "",
  });
  const [completion, setCompletion] = useState(0);
  const [savingProfile, setSavingProfile] = useState(false);

  const [resumes, setResumes] = useState([]);
  const [resumeTitle, setResumeTitle] = useState("");
  const [resumeFile, setResumeFile] = useState(null);
  const [uploadingResume, setUploadingResume] = useState(false);

  const [education, setEducation] = useState([]);
  const [experience, setExperience] = useState([]);
  const [projects, setProjects] = useState([]);
  const [certificates, setCertificates] = useState([]);

  const [newEdu, setNewEdu] = useState({ institution: "", degree: "", fieldOfStudy: "", startYear: "", endYear: "", grade: "" });
  const [newExp, setNewExp] = useState({ title: "", company: "", location: "", startDate: "", endDate: "", description: "" });
  const [newProj, setNewProj] = useState({ title: "", skillsUsed: "", projectUrl: "", description: "" });
  const [newCert, setNewCert] = useState({ title: "", issuingOrganization: "", issueDate: "", credentialId: "", credentialUrl: "" });

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(apiUrl("/api/placement/profile"));
      const p = res.data?.profile || {};
      setProfileForm({
        name: p.name || "",
        phone: p.phone || "",
        course: p.course || "",
        university: p.university || "",
        location: p.location || "",
        careerAvailability: p.careerAvailability || p.availability || "",
        skillsCsv: p.skillsCsv || "",
        bio: p.bio || "",
        github: p.socialLinks?.github || "",
        linkedin: p.socialLinks?.linkedin || "",
        portfolio: p.socialLinks?.portfolio || "",
      });
      setCompletion(p.profileCompletion || 0);
      setEducation(res.data?.education || []);
      setExperience(res.data?.experience || []);
      setProjects(res.data?.projects || []);
      setCertificates(res.data?.certificates || []);
      setResumes(res.data?.resumes || []);
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiClient.put(apiUrl("/api/placement/profile"), {
        name: profileForm.name,
        phone: profileForm.phone,
        course: profileForm.course,
        university: profileForm.university,
        location: profileForm.location,
        availability: profileForm.careerAvailability,
        careerSkills: profileForm.skillsCsv,
        bio: profileForm.bio,
        socialLinks: {
          github: profileForm.github,
          linkedin: profileForm.linkedin,
          portfolio: profileForm.portfolio,
        },
      });
      setBanner({ type: "success", text: "Career profile saved successfully." });
      await loadAll();
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUploadResume = async (e) => {
    e.preventDefault();
    if (!resumeFile) {
      setBanner({ type: "error", text: "Please choose a PDF, DOC, or DOCX resume file." });
      return;
    }
    setUploadingResume(true);
    try {
      const formData = new FormData();
      formData.append("resume", resumeFile);
      if (resumeTitle.trim()) formData.append("title", resumeTitle.trim());
      await apiClient.post(apiUrl("/api/placement/resumes"), formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResumeFile(null);
      setResumeTitle("");
      setBanner({ type: "success", text: "Resume uploaded cleanly." });
      await loadAll();
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err, "Upload failed.") });
    } finally {
      setUploadingResume(false);
    }
  };

  const handleDeleteResume = async (id) => {
    try {
      await apiClient.delete(apiUrl(`/api/placement/resumes/${id}`));
      setResumes((prev) => prev.filter((r) => r.id !== id));
      setBanner({ type: "success", text: "Resume deleted." });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  const addItem = async (section, payload, resetFn) => {
    try {
      await apiClient.post(apiUrl(`/api/placement/profile-items/${section}`), payload);
      resetFn();
      setBanner({ type: "success", text: `Added ${section} entry.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  const deleteItem = async (section, itemId) => {
    try {
      await apiClient.delete(apiUrl(`/api/placement/profile-items/${section}/${itemId}`));
      setBanner({ type: "success", text: "Entry removed." });
      await loadAll();
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  if (loading) {
    return (
      <div className="career-page">
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading career profile...</div>
      </div>
    );
  }

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Career Readiness</p>
          <h1 className="career-title">Career Profile &amp; Resumes</h1>
          <p className="career-subtitle">
            Manage your job profile, resumes, education, projects, and external credentials separately from your SkillSync certificates.
          </p>
        </div>
        <div className="career-stat-box" style={{ minWidth: 200, padding: "0.9rem 1.15rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem" }}>
            <span>Profile Completion</span>
            <strong style={{ color: "#22d3ee" }}>{completion}%</strong>
          </div>
          <div style={{ height: 7, borderRadius: 999, background: "var(--muted-bg)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${completion}%`, background: "linear-gradient(90deg,#7c3aed,#06b6d4)" }} />
          </div>
        </div>
      </div>

      {banner && (
        <div className={`career-banner ${banner.type}`}>
          <span>{banner.text}</span>
          <button type="button" className="career-btn-sm" onClick={() => setBanner(null)}>Close</button>
        </div>
      )}

      <div className="career-tabs">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`career-tab ${tab === s.id ? "active" : ""}`}
            onClick={() => setTab(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <form onSubmit={handleSaveProfile} className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>Career Information</h2>
          <div className="career-form-grid">
            <div>
              <label className="label">Full Name</label>
              <input className="input" value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Phone</label>
              <input className="input" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
            </div>
            <div>
              <label className="label">Course / Degree</label>
              <input className="input" placeholder="e.g. B.Tech CS / BCA" value={profileForm.course} onChange={(e) => setProfileForm({ ...profileForm, course: e.target.value })} />
            </div>
            <div>
              <label className="label">University / College</label>
              <input className="input" value={profileForm.university} onChange={(e) => setProfileForm({ ...profileForm, university: e.target.value })} />
            </div>
            <div>
              <label className="label">Location</label>
              <input className="input" placeholder="City, State" value={profileForm.location} onChange={(e) => setProfileForm({ ...profileForm, location: e.target.value })} />
            </div>
            <div>
              <label className="label">Job Availability</label>
              <input className="input" placeholder="e.g. Available for Internships" value={profileForm.careerAvailability} onChange={(e) => setProfileForm({ ...profileForm, careerAvailability: e.target.value })} />
            </div>
            <div className="career-form-full">
              <label className="label">Career Skills (comma separated)</label>
              <input className="input" placeholder="React, Node.js, Python, SQL" value={profileForm.skillsCsv} onChange={(e) => setProfileForm({ ...profileForm, skillsCsv: e.target.value })} />
            </div>
            <div className="career-form-full">
              <label className="label">Professional Summary</label>
              <textarea className="input" rows={3} value={profileForm.bio} onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })} />
            </div>
            <div>
              <label className="label">GitHub URL</label>
              <input className="input" value={profileForm.github} onChange={(e) => setProfileForm({ ...profileForm, github: e.target.value })} />
            </div>
            <div>
              <label className="label">LinkedIn URL</label>
              <input className="input" value={profileForm.linkedin} onChange={(e) => setProfileForm({ ...profileForm, linkedin: e.target.value })} />
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn-primary" disabled={savingProfile}>
              {savingProfile ? "Saving..." : "Save Career Profile"}
            </button>
          </div>
        </form>
      )}

      {tab === "resumes" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <form onSubmit={handleUploadResume} className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <RiUploadCloud2Line /> Upload Resume (PDF, DOC, DOCX — max 5 MB)
            </h2>
            <div className="career-form-grid">
              <div>
                <label className="label">Resume Title</label>
                <input
                  className="input"
                  placeholder="e.g. Full Stack MERN Resume"
                  value={resumeTitle}
                  onChange={(e) => setResumeTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Select File</label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  className="input"
                  onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn-primary" disabled={uploadingResume}>
                {uploadingResume ? "Uploading..." : "Upload Resume"}
              </button>
            </div>
          </form>

          <div className="career-cards-grid">
            {resumes.length === 0 ? (
              <div className="career-empty">No resumes uploaded yet.</div>
            ) : (
              resumes.map((r) => (
                <div key={r.id} className="career-item-card">
                  <div className="career-card-head">
                    <div style={{ display: "flex", gap: "0.65rem", alignItems: "flex-start", flex: 1, minWidth: 0 }}>
                      <RiFileTextLine size={24} color="#a78bfa" style={{ flexShrink: 0, marginTop: "0.1rem" }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, overflowWrap: "anywhere" }}>{r.title}</h3>
                        <p
                          style={{
                            margin: "0.15rem 0 0",
                            fontSize: "0.8rem",
                            color: "var(--text-secondary)",
                            overflowWrap: "anywhere",
                            wordBreak: "break-word",
                          }}
                        >
                          {r.originalName}
                        </p>
                      </div>
                    </div>
                    <span className="badge badge-cyan" style={{ flexShrink: 0, whiteSpace: "nowrap" }}>
                      ATS {r.atsScore || 80}%
                    </span>
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                    Uploaded: {formatDateShort(r.createdAt)} • {Math.round((r.fileSize || 0) / 1024)} KB
                  </div>
                  <div className="career-card-actions">
                    <button
                      type="button"
                      className="career-btn-sm primary"
                      onClick={() =>
                        downloadProtectedFile(`/api/placement/resumes/${r.id}/download`, r.originalName || "resume.pdf").catch((err) =>
                          setBanner({ type: "error", text: getErrorMessage(err) })
                        )
                      }
                    >
                      <RiDownload2Line /> Download
                    </button>
                    <button type="button" className="career-btn-sm danger" onClick={() => handleDeleteResume(r.id)}>
                      <RiDeleteBinLine /> Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "education" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addItem("education", newEdu, () => setNewEdu({ institution: "", degree: "", fieldOfStudy: "", startYear: "", endYear: "", grade: "" }));
            }}
            className="card"
            style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
          >
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}><RiGraduationCapLine /> Add Education</h2>
            <div className="career-form-grid">
              <input className="input" required placeholder="Institution" value={newEdu.institution} onChange={(e) => setNewEdu({ ...newEdu, institution: e.target.value })} />
              <input className="input" placeholder="Degree (e.g. BCA / B.Tech)" value={newEdu.degree} onChange={(e) => setNewEdu({ ...newEdu, degree: e.target.value })} />
              <input className="input" placeholder="Field of Study" value={newEdu.fieldOfStudy} onChange={(e) => setNewEdu({ ...newEdu, fieldOfStudy: e.target.value })} />
              <input className="input" placeholder="Grade / CGPA" value={newEdu.grade} onChange={(e) => setNewEdu({ ...newEdu, grade: e.target.value })} />
              <input className="input" placeholder="Start Year" value={newEdu.startYear} onChange={(e) => setNewEdu({ ...newEdu, startYear: e.target.value })} />
              <input className="input" placeholder="End Year" value={newEdu.endYear} onChange={(e) => setNewEdu({ ...newEdu, endYear: e.target.value })} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn-primary"><RiAddLine /> Add Education</button>
            </div>
          </form>

          <div className="career-cards-grid">
            {education.map((edu) => (
              <div key={edu.id} className="career-item-card">
                <div className="career-card-head">
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>{edu.institution}</h3>
                    <p style={{ margin: "0.2rem 0 0", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                      {edu.degree} {edu.fieldOfStudy ? `• ${edu.fieldOfStudy}` : ""}
                    </p>
                  </div>
                  <button type="button" className="career-btn-sm danger" onClick={() => deleteItem("education", edu.id)}>
                    <RiDeleteBinLine />
                  </button>
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                  {edu.startYear} – {edu.endYear || "Present"} {edu.grade ? `• Grade: ${edu.grade}` : ""}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "experience" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addItem("experience", newExp, () => setNewExp({ title: "", company: "", location: "", startDate: "", endDate: "", description: "" }));
            }}
            className="card"
            style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
          >
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}><RiBriefcaseLine /> Add Experience</h2>
            <div className="career-form-grid">
              <input className="input" required placeholder="Role Title" value={newExp.title} onChange={(e) => setNewExp({ ...newExp, title: e.target.value })} />
              <input className="input" placeholder="Company" value={newExp.company} onChange={(e) => setNewExp({ ...newExp, company: e.target.value })} />
              <input className="input" placeholder="Start Date" value={newExp.startDate} onChange={(e) => setNewExp({ ...newExp, startDate: e.target.value })} />
              <input className="input" placeholder="End Date (or Present)" value={newExp.endDate} onChange={(e) => setNewExp({ ...newExp, endDate: e.target.value })} />
              <textarea className="input career-form-full" rows={2} placeholder="Key responsibilities or achievements" value={newExp.description} onChange={(e) => setNewExp({ ...newExp, description: e.target.value })} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn-primary"><RiAddLine /> Add Experience</button>
            </div>
          </form>

          <div className="career-cards-grid">
            {experience.map((exp) => (
              <div key={exp.id} className="career-item-card">
                <div className="career-card-head">
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>{exp.title}</h3>
                    <p style={{ margin: "0.2rem 0 0", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                      {exp.company} • {exp.startDate} – {exp.endDate || "Present"}
                    </p>
                  </div>
                  <button type="button" className="career-btn-sm danger" onClick={() => deleteItem("experience", exp.id)}>
                    <RiDeleteBinLine />
                  </button>
                </div>
                {exp.description && <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>{exp.description}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "projects" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addItem("projects", newProj, () => setNewProj({ title: "", skillsUsed: "", projectUrl: "", description: "" }));
            }}
            className="card"
            style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
          >
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}><RiCodeSSlashLine /> Add Project</h2>
            <div className="career-form-grid">
              <input className="input" required placeholder="Project Title" value={newProj.title} onChange={(e) => setNewProj({ ...newProj, title: e.target.value })} />
              <input className="input" placeholder="Tech Stack / Skills Used" value={newProj.skillsUsed} onChange={(e) => setNewProj({ ...newProj, skillsUsed: e.target.value })} />
              <input className="input career-form-full" placeholder="Project / GitHub URL" value={newProj.projectUrl} onChange={(e) => setNewProj({ ...newProj, projectUrl: e.target.value })} />
              <textarea className="input career-form-full" rows={2} placeholder="Project summary" value={newProj.description} onChange={(e) => setNewProj({ ...newProj, description: e.target.value })} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn-primary"><RiAddLine /> Add Project</button>
            </div>
          </form>

          <div className="career-cards-grid">
            {projects.map((p) => (
              <div key={p.id} className="career-item-card">
                <div className="career-card-head">
                  <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>{p.title}</h3>
                  <button type="button" className="career-btn-sm danger" onClick={() => deleteItem("projects", p.id)}>
                    <RiDeleteBinLine />
                  </button>
                </div>
                {p.skillsUsed && <span className="badge badge-primary">{p.skillsUsed}</span>}
                {p.description && <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>{p.description}</p>}
                {p.projectUrl && (
                  <a href={p.projectUrl} target="_blank" rel="noreferrer" style={{ color: "#22d3ee", fontSize: "0.84rem" }}>
                    View Project →
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "certificates" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addItem("certificates", newCert, () => setNewCert({ title: "", issuingOrganization: "", issueDate: "", credentialId: "", credentialUrl: "" }));
            }}
            className="card"
            style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
          >
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}><RiAwardLine /> Add External Resume Certificate</h2>
            <div className="career-form-grid">
              <input className="input" required placeholder="Certificate Title" value={newCert.title} onChange={(e) => setNewCert({ ...newCert, title: e.target.value })} />
              <input className="input" placeholder="Issuing Organization" value={newCert.issuingOrganization} onChange={(e) => setNewCert({ ...newCert, issuingOrganization: e.target.value })} />
              <input className="input" placeholder="Issue Date (e.g. Oct 2026)" value={newCert.issueDate} onChange={(e) => setNewCert({ ...newCert, issueDate: e.target.value })} />
              <input className="input" placeholder="Credential ID / URL" value={newCert.credentialUrl} onChange={(e) => setNewCert({ ...newCert, credentialUrl: e.target.value })} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn-primary"><RiAddLine /> Add External Certificate</button>
            </div>
          </form>

          <div className="career-cards-grid">
            {certificates.map((c) => (
              <div key={c.id} className="career-item-card">
                <div className="career-card-head">
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>{c.title}</h3>
                    <p style={{ margin: "0.2rem 0 0", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                      {c.issuingOrganization} {c.issueDate ? `• ${c.issueDate}` : ""}
                    </p>
                  </div>
                  <button type="button" className="career-btn-sm danger" onClick={() => deleteItem("certificates", c.id)}>
                    <RiDeleteBinLine />
                  </button>
                </div>
                {c.credentialUrl && (
                  <a href={c.credentialUrl} target="_blank" rel="noreferrer" style={{ color: "#22d3ee", fontSize: "0.84rem" }}>
                    View Credential →
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default CareerProfile;
