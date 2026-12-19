import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  RiAddLine,
  RiAwardLine,
  RiBriefcaseLine,
  RiCodeSSlashLine,
  RiDeleteBinLine,
  RiDownload2Line,
  RiEditLine,
  RiEyeLine,
  RiFileAddLine,
  RiFileTextLine,
  RiGithubLine,
  RiGlobalLine,
  RiGraduationCapLine,
  RiLinkedinBoxLine,
  RiMailLine,
  RiMapPinLine,
  RiPhoneLine,
  RiSaveLine,
  RiSparklingLine,
  RiToolsLine,
  RiUserLine,
} from "react-icons/ri";
import { apiClient, formatDateShort, getErrorMessage } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import { downloadStudioResumePdf } from "../../utils/resumeStudioPdf";
import "../../styles/Placement/Placement.css";
import "./ResumeStudio.css";

const EMPTY_EDU = () => ({
  institution: "",
  degree: "",
  fieldOfStudy: "",
  startYear: "",
  endYear: "",
  grade: "",
});

const EMPTY_PROJECT = () => ({
  name: "",
  description: "",
  technologies: "",
  link: "",
});

const EMPTY_EXP = () => ({
  company: "",
  role: "",
  duration: "",
  responsibilities: "",
});

const EMPTY_CERT = () => ({
  name: "",
  organization: "",
  completionDate: "",
});

function buildEmptyForm(prefill = null) {
  const p = prefill?.personal || {};
  return {
    personal: {
      fullName: p.fullName || "",
      email: p.email || "",
      phone: p.phone || "",
      location: p.location || "",
      linkedin: p.linkedin || "",
      github: p.github || "",
      portfolio: p.portfolio || "",
    },
    summary: prefill?.summary || "",
    education: prefill?.education?.length ? prefill.education.map((e) => ({ ...EMPTY_EDU(), ...e })) : [EMPTY_EDU()],
    skills: Array.isArray(prefill?.skills) ? [...prefill.skills] : [],
    projects: prefill?.projects?.length ? prefill.projects.map((pr) => ({ ...EMPTY_PROJECT(), ...pr })) : [EMPTY_PROJECT()],
    experience: prefill?.experience?.length ? prefill.experience.map((ex) => ({ ...EMPTY_EXP(), ...ex })) : [EMPTY_EXP()],
    certifications: prefill?.certifications?.length
      ? prefill.certifications.map((c) => ({ ...EMPTY_CERT(), ...c }))
      : [EMPTY_CERT()],
  };
}

function hydrateFromSaved(doc) {
  const b = doc?.builderData || {};
  return {
    personal: {
      fullName: b.personal?.fullName || "",
      email: b.personal?.email || "",
      phone: b.personal?.phone || "",
      location: b.personal?.location || "",
      linkedin: b.personal?.linkedin || "",
      github: b.personal?.github || "",
      portfolio: b.personal?.portfolio || "",
    },
    summary: b.summary || "",
    education: Array.isArray(b.education) && b.education.length ? b.education.map((e) => ({ ...EMPTY_EDU(), ...e })) : [EMPTY_EDU()],
    skills: Array.isArray(b.skills) ? [...b.skills] : [],
    projects: Array.isArray(b.projects) && b.projects.length ? b.projects.map((pr) => ({ ...EMPTY_PROJECT(), ...pr })) : [EMPTY_PROJECT()],
    experience: Array.isArray(b.experience) && b.experience.length ? b.experience.map((ex) => ({ ...EMPTY_EXP(), ...ex })) : [EMPTY_EXP()],
    certifications: Array.isArray(b.certifications) && b.certifications.length
      ? b.certifications.map((c) => ({ ...EMPTY_CERT(), ...c }))
      : [EMPTY_CERT()],
  };
}

const ResumeStudio = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [banner, setBanner] = useState(null);

  const [savedResumes, setSavedResumes] = useState([]);
  const [prefillData, setPrefillData] = useState(null);
  const [editingId, setEditingId] = useState("");
  const [resumeTitle, setResumeTitle] = useState("My ATS Resume");
  const [formData, setFormData] = useState(() => buildEmptyForm());
  const [skillInput, setSkillInput] = useState("");
  const [errors, setErrors] = useState({});
  const [mobilePane, setMobilePane] = useState("edit"); // "edit" | "preview"

  const loadStudio = async (selectId = null) => {
    setLoading(true);
    try {
      const res = await apiClient.get(apiUrl("/api/placement/resume-studio"));
      const list = res.data?.resumes || [];
      const prefill = res.data?.prefill || null;
      setSavedResumes(list);
      setPrefillData(prefill);

      const target = selectId
        ? list.find((r) => r.id === selectId)
        : list[0];

      if (target && selectId !== "__new__") {
        setEditingId(target.id);
        setResumeTitle(target.title || "My ATS Resume");
        setFormData(hydrateFromSaved(target));
      } else if (!editingId || selectId === "__new__") {
        setEditingId("");
        const fullName = prefill?.personal?.fullName;
        setResumeTitle(fullName ? `${fullName} Resume` : "My ATS Resume");
        setFormData(buildEmptyForm(prefill));
      }
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err, "Failed to load Resume Studio.") });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudio();
  }, []);

  const updatePersonal = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      personal: { ...prev.personal, [field]: value },
    }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const handleSelectSaved = (id) => {
    setBanner(null);
    setErrors({});
    if (!id) {
      setEditingId("");
      setResumeTitle(prefillData?.personal?.fullName ? `${prefillData.personal.fullName} Resume` : "My ATS Resume");
      setFormData(buildEmptyForm(prefillData));
      return;
    }
    const found = savedResumes.find((r) => r.id === id);
    if (found) {
      setEditingId(found.id);
      setResumeTitle(found.title || "My ATS Resume");
      setFormData(hydrateFromSaved(found));
    }
  };

  const handleStartNew = () => {
    setBanner(null);
    setErrors({});
    setEditingId("");
    setResumeTitle("Untitled Resume");
    setFormData(buildEmptyForm());
    toast.success("Started a fresh blank resume.");
  };

  const handleImportProfile = () => {
    if (!prefillData) return;
    setErrors({});
    setFormData(buildEmptyForm(prefillData));
    if (!resumeTitle.trim() && prefillData.personal?.fullName) {
      setResumeTitle(`${prefillData.personal.fullName} Resume`);
    }
    toast.success("Pre-filled from your SkillSync Career Profile.");
  };

  const addSkillTag = () => {
    const tokens = skillInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setFormData((prev) => {
      const merged = [...prev.skills];
      for (const tok of tokens) {
        if (!merged.some((existing) => existing.toLowerCase() === tok.toLowerCase())) {
          merged.push(tok);
        }
      }
      return { ...prev, skills: merged };
    });
    setSkillInput("");
  };

  const removeSkillTag = (skill) => {
    setFormData((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s !== skill),
    }));
  };

  const updateListItem = (section, index, field, value) => {
    setFormData((prev) => ({
      ...prev,
      [section]: prev[section].map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    }));
  };

  const addListItem = (section, factory) => {
    setFormData((prev) => ({
      ...prev,
      [section]: [...prev[section], factory()],
    }));
  };

  const removeListItem = (section, index) => {
    setFormData((prev) => ({
      ...prev,
      [section]: prev[section].filter((_, i) => i !== index),
    }));
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!resumeTitle.trim()) nextErrors.title = "Resume title is required.";
    if (!formData.personal.fullName.trim()) nextErrors.fullName = "Full Name is required.";
    if (!formData.personal.email.trim()) {
      nextErrors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.personal.email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSave = async () => {
    setBanner(null);
    if (!validateForm()) {
      const msg = "Please fix the highlighted required fields before saving.";
      setBanner({ type: "error", text: msg });
      toast.error(msg);
      setMobilePane("edit");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: resumeTitle.trim(),
        builderData: formData,
      };
      const res = editingId
        ? await apiClient.put(apiUrl(`/api/placement/resume-studio/${editingId}`), payload)
        : await apiClient.post(apiUrl("/api/placement/resume-studio"), payload);

      const saved = res.data?.resume;
      if (saved?.id) {
        setEditingId(saved.id);
        setSavedResumes((prev) => {
          const exists = prev.some((r) => r.id === saved.id);
          return exists ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev];
        });
      }
      const okMsg = editingId ? "Resume updated successfully." : "Resume saved successfully.";
      setBanner({ type: "success", text: okMsg });
      toast.success(okMsg);
    } catch (err) {
      const errMsg = getErrorMessage(err, "Could not save resume.");
      setBanner({ type: "error", text: errMsg });
      toast.error(errMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSaved = async () => {
    if (!editingId) return;
    setDeleting(true);
    setBanner(null);
    try {
      await apiClient.delete(apiUrl(`/api/placement/resumes/${editingId}`));
      const remaining = savedResumes.filter((r) => r.id !== editingId);
      setSavedResumes(remaining);
      if (remaining[0]) {
        setEditingId(remaining[0].id);
        setResumeTitle(remaining[0].title || "My ATS Resume");
        setFormData(hydrateFromSaved(remaining[0]));
      } else {
        setEditingId("");
        setResumeTitle(prefillData?.personal?.fullName ? `${prefillData.personal.fullName} Resume` : "My ATS Resume");
        setFormData(buildEmptyForm(prefillData));
      }
      toast.success("Saved resume deleted.");
      setBanner({ type: "success", text: "Saved resume deleted." });
    } catch (err) {
      const msg = getErrorMessage(err, "Could not delete resume.");
      setBanner({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadPdf = () => {
    setBanner(null);
    if (!validateForm()) {
      const msg = "Please enter your Resume Title, Full Name, and valid Email before exporting PDF.";
      setBanner({ type: "error", text: msg });
      toast.error(msg);
      return;
    }
    try {
      downloadStudioResumePdf(resumeTitle, formData);
      toast.success("ATS PDF downloaded cleanly.");
    } catch (err) {
      const msg = err?.message || "Failed to generate PDF.";
      setBanner({ type: "error", text: msg });
      toast.error(msg);
    }
  };

  // Filtered populated sections for live preview
  const filledEducation = formData.education.filter(
    (e) => e.institution.trim() || e.degree.trim() || e.fieldOfStudy.trim() || e.grade.trim()
  );
  const filledProjects = formData.projects.filter(
    (p) => p.name.trim() || p.description.trim() || p.technologies.trim() || p.link.trim()
  );
  const filledExperience = formData.experience.filter(
    (ex) => ex.company.trim() || ex.role.trim() || ex.duration.trim() || ex.responsibilities.trim()
  );
  const filledCerts = formData.certifications.filter(
    (c) => c.name.trim() || c.organization.trim() || c.completionDate.trim()
  );

  const contactMeta = [
    formData.personal.email.trim(),
    formData.personal.phone.trim(),
    formData.personal.location.trim(),
  ].filter(Boolean);

  const linkMeta = [
    formData.personal.linkedin.trim(),
    formData.personal.github.trim(),
    formData.personal.portfolio.trim(),
  ].filter(Boolean);

  if (loading) {
    return (
      <div className="career-page">
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>
          Loading SkillSync Resume Studio...
        </div>
      </div>
    );
  }

  return (
    <div className="career-page">
      {/* Header */}
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SKILLSYNC RESUME STUDIO</p>
          <h1 className="career-title">Resume Builder</h1>
          <p className="career-subtitle">
            Build an ATS-friendly single-column resume, preview live in A4 format, save to your account, and export PDF.
          </p>
        </div>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      {/* Controls Toolbar */}
      <div className="rs-toolbar-card">
        <div className="rs-saved-controls">
          <select
            aria-label="Select saved resume"
            className="input rs-saved-select"
            value={editingId}
            onChange={(e) => handleSelectSaved(e.target.value)}
          >
            <option value="">
              + New Resume (From Career Profile)
            </option>
            {savedResumes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} (ATS {r.atsScore || 80}% • {formatDateShort(r.updatedAt || r.createdAt)})
              </option>
            ))}
          </select>

          <button type="button" className="btn-secondary" onClick={handleStartNew}>
            <RiFileAddLine /> New Blank
          </button>

          <button type="button" className="btn-secondary" onClick={handleImportProfile}>
            <RiSparklingLine /> Pre-fill Profile
          </button>
        </div>

        <div className="rs-action-buttons">
          {editingId && (
            <button
              type="button"
              className="career-btn-sm danger"
              onClick={handleDeleteSaved}
              disabled={deleting}
              style={{ padding: "0.62rem 0.9rem" }}
            >
              <RiDeleteBinLine /> {deleting ? "Deleting..." : "Delete"}
            </button>
          )}

          <button type="button" className="btn-secondary" onClick={handleSave} disabled={saving}>
            <RiSaveLine /> {saving ? "Saving..." : editingId ? "Update Resume" : "Save Resume"}
          </button>

          <button type="button" className="btn-primary" onClick={handleDownloadPdf}>
            <RiDownload2Line /> Download PDF
          </button>
        </div>
      </div>

      {/* Mobile Edit / Preview Switcher */}
      <div className="rs-mobile-tabs" role="tablist" aria-label="Resume Studio view mode">
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "edit"}
          className={`rs-mobile-tab ${mobilePane === "edit" ? "active" : ""}`}
          onClick={() => setMobilePane("edit")}
        >
          <RiEditLine /> Edit Form
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "preview"}
          className={`rs-mobile-tab ${mobilePane === "preview" ? "active" : ""}`}
          onClick={() => setMobilePane("preview")}
        >
          <RiEyeLine /> Live Preview
        </button>
      </div>

      {/* Main Split Builder + Live A4 Preview */}
      <div className="rs-workspace">
        {/* LEFT SIDE: Resume Form */}
        <div className={`rs-form-col ${mobilePane === "preview" ? "rs-col-hidden" : ""}`}>
          {/* Resume Title + Personal Information */}
          <section className="rs-section-card">
            <div className="rs-section-head">
              <h2 className="rs-section-title">
                <RiUserLine /> Personal Information
              </h2>
            </div>

            <div>
              <label className="career-label" htmlFor="rs-title">Resume Name / Title *</label>
              <input
                id="rs-title"
                className={`input ${errors.title ? "rs-input-invalid" : ""}`}
                placeholder="e.g., Full Stack Developer Resume"
                value={resumeTitle}
                onChange={(e) => {
                  setResumeTitle(e.target.value);
                  if (errors.title) setErrors((p) => ({ ...p, title: "" }));
                }}
              />
              {errors.title && <p className="rs-field-error">{errors.title}</p>}
            </div>

            <div className="career-form-grid">
              <div>
                <label className="career-label" htmlFor="rs-fullname">Full Name *</label>
                <input
                  id="rs-fullname"
                  className={`input ${errors.fullName ? "rs-input-invalid" : ""}`}
                  placeholder="Your full name"
                  value={formData.personal.fullName}
                  onChange={(e) => updatePersonal("fullName", e.target.value)}
                />
                {errors.fullName && <p className="rs-field-error">{errors.fullName}</p>}
              </div>

              <div>
                <label className="career-label" htmlFor="rs-email">Email *</label>
                <input
                  id="rs-email"
                  type="email"
                  className={`input ${errors.email ? "rs-input-invalid" : ""}`}
                  placeholder="you@example.com"
                  value={formData.personal.email}
                  onChange={(e) => updatePersonal("email", e.target.value)}
                />
                {errors.email && <p className="rs-field-error">{errors.email}</p>}
              </div>

              <div>
                <label className="career-label" htmlFor="rs-phone">Phone Number</label>
                <input
                  id="rs-phone"
                  className="input"
                  placeholder="+91 98765 43210"
                  value={formData.personal.phone}
                  onChange={(e) => updatePersonal("phone", e.target.value)}
                />
              </div>

              <div>
                <label className="career-label" htmlFor="rs-location">Location</label>
                <input
                  id="rs-location"
                  className="input"
                  placeholder="City, Country"
                  value={formData.personal.location}
                  onChange={(e) => updatePersonal("location", e.target.value)}
                />
              </div>

              <div>
                <label className="career-label" htmlFor="rs-linkedin">LinkedIn Profile</label>
                <input
                  id="rs-linkedin"
                  className="input"
                  placeholder="https://linkedin.com/in/username"
                  value={formData.personal.linkedin}
                  onChange={(e) => updatePersonal("linkedin", e.target.value)}
                />
              </div>

              <div>
                <label className="career-label" htmlFor="rs-github">GitHub Profile</label>
                <input
                  id="rs-github"
                  className="input"
                  placeholder="https://github.com/username"
                  value={formData.personal.github}
                  onChange={(e) => updatePersonal("github", e.target.value)}
                />
              </div>

              <div className="career-form-full">
                <label className="career-label" htmlFor="rs-portfolio">Portfolio Website</label>
                <input
                  id="rs-portfolio"
                  className="input"
                  placeholder="https://yourportfolio.com"
                  value={formData.personal.portfolio}
                  onChange={(e) => updatePersonal("portfolio", e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* Professional Summary */}
          <section className="rs-section-card">
            <div className="rs-section-head">
              <h2 className="rs-section-title">
                <RiFileTextLine /> Professional Summary
              </h2>
            </div>
            <div>
              <label className="career-label" htmlFor="rs-summary">Career Introduction</label>
              <textarea
                id="rs-summary"
                rows={4}
                className="input"
                placeholder="Write a concise 2–4 sentence summary highlighting your core stack, domain focus, and key strengths."
                value={formData.summary}
                onChange={(e) => setFormData((prev) => ({ ...prev, summary: e.target.value }))}
              />
            </div>
          </section>

          {/* Technical Skills */}
          <section className="rs-section-card">
            <div className="rs-section-head">
              <h2 className="rs-section-title">
                <RiToolsLine /> Technical Skills
              </h2>
            </div>
            <div className="rs-skill-input-row">
              <input
                aria-label="Add technical skill"
                className="input"
                placeholder="Type a skill (e.g., React, Node.js, MongoDB) and press Enter"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSkillTag();
                  }
                }}
              />
              <button type="button" className="btn-secondary" onClick={addSkillTag}>
                <RiAddLine /> Add Skill
              </button>
            </div>
            {formData.skills.length > 0 && (
              <div className="rs-skill-tags">
                {formData.skills.map((skill) => (
                  <span key={skill} className="rs-skill-chip">
                    {skill}
                    <button
                      type="button"
                      className="rs-skill-remove"
                      onClick={() => removeSkillTag(skill)}
                      aria-label={`Remove ${skill}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Education */}
          <section className="rs-section-card">
            <div className="rs-section-head">
              <h2 className="rs-section-title">
                <RiGraduationCapLine /> Education
              </h2>
              <button
                type="button"
                className="career-btn-sm primary"
                onClick={() => addListItem("education", EMPTY_EDU)}
              >
                <RiAddLine /> Add Education
              </button>
            </div>

            {formData.education.map((edu, idx) => (
              <div key={`edu-${idx}`} className="rs-entry-box">
                <div className="rs-entry-head">
                  <span className="rs-entry-label">Education #{idx + 1}</span>
                  {formData.education.length > 1 && (
                    <button
                      type="button"
                      className="career-btn-sm danger"
                      onClick={() => removeListItem("education", idx)}
                    >
                      <RiDeleteBinLine /> Remove
                    </button>
                  )}
                </div>
                <div className="career-form-grid">
                  <div className="career-form-full">
                    <label className="career-label">Institution Name</label>
                    <input
                      className="input"
                      placeholder="University / College name"
                      value={edu.institution}
                      onChange={(e) => updateListItem("education", idx, "institution", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="career-label">Degree</label>
                    <input
                      className="input"
                      placeholder="e.g., B.Tech / BCA"
                      value={edu.degree}
                      onChange={(e) => updateListItem("education", idx, "degree", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="career-label">Field of Study</label>
                    <input
                      className="input"
                      placeholder="e.g., Computer Science"
                      value={edu.fieldOfStudy}
                      onChange={(e) => updateListItem("education", idx, "fieldOfStudy", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="career-label">Start Year</label>
                    <input
                      className="input"
                      placeholder="2023"
                      value={edu.startYear}
                      onChange={(e) => updateListItem("education", idx, "startYear", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="career-label">End Year</label>
                    <input
                      className="input"
                      placeholder="2026"
                      value={edu.endYear}
                      onChange={(e) => updateListItem("education", idx, "endYear", e.target.value)}
                    />
                  </div>
                  <div className="career-form-full">
                    <label className="career-label">Grade / CGPA</label>
                    <input
                      className="input"
                      placeholder="e.g., 8.9 CGPA / 86%"
                      value={edu.grade}
                      onChange={(e) => updateListItem("education", idx, "grade", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </section>

          {/* Projects */}
          <section className="rs-section-card">
            <div className="rs-section-head">
              <h2 className="rs-section-title">
                <RiCodeSSlashLine /> Projects
              </h2>
              <button
                type="button"
                className="career-btn-sm primary"
                onClick={() => addListItem("projects", EMPTY_PROJECT)}
              >
                <RiAddLine /> Add Project
              </button>
            </div>

            {formData.projects.map((proj, idx) => (
              <div key={`proj-${idx}`} className="rs-entry-box">
                <div className="rs-entry-head">
                  <span className="rs-entry-label">Project #{idx + 1}</span>
                  {formData.projects.length > 1 && (
                    <button
                      type="button"
                      className="career-btn-sm danger"
                      onClick={() => removeListItem("projects", idx)}
                    >
                      <RiDeleteBinLine /> Remove
                    </button>
                  )}
                </div>
                <div className="career-form-grid">
                  <div>
                    <label className="career-label">Project Name</label>
                    <input
                      className="input"
                      placeholder="e.g., SkillSync Placement Portal"
                      value={proj.name}
                      onChange={(e) => updateListItem("projects", idx, "name", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="career-label">Technologies Used</label>
                    <input
                      className="input"
                      placeholder="React, Express, MongoDB"
                      value={proj.technologies}
                      onChange={(e) => updateListItem("projects", idx, "technologies", e.target.value)}
                    />
                  </div>
                  <div className="career-form-full">
                    <label className="career-label">Project Link</label>
                    <input
                      className="input"
                      placeholder="https://github.com/..."
                      value={proj.link}
                      onChange={(e) => updateListItem("projects", idx, "link", e.target.value)}
                    />
                  </div>
                  <div className="career-form-full">
                    <label className="career-label">Description</label>
                    <textarea
                      rows={3}
                      className="input"
                      placeholder="Describe what you built, architecture decisions, and measurable results."
                      value={proj.description}
                      onChange={(e) => updateListItem("projects", idx, "description", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </section>

          {/* Experience */}
          <section className="rs-section-card">
            <div className="rs-section-head">
              <h2 className="rs-section-title">
                <RiBriefcaseLine /> Experience
              </h2>
              <button
                type="button"
                className="career-btn-sm primary"
                onClick={() => addListItem("experience", EMPTY_EXP)}
              >
                <RiAddLine /> Add Experience
              </button>
            </div>

            {formData.experience.map((exp, idx) => (
              <div key={`exp-${idx}`} className="rs-entry-box">
                <div className="rs-entry-head">
                  <span className="rs-entry-label">Experience #{idx + 1}</span>
                  {formData.experience.length > 1 && (
                    <button
                      type="button"
                      className="career-btn-sm danger"
                      onClick={() => removeListItem("experience", idx)}
                    >
                      <RiDeleteBinLine /> Remove
                    </button>
                  )}
                </div>
                <div className="career-form-grid">
                  <div>
                    <label className="career-label">Company Name</label>
                    <input
                      className="input"
                      placeholder="e.g., Tech Nova"
                      value={exp.company}
                      onChange={(e) => updateListItem("experience", idx, "company", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="career-label">Job Role</label>
                    <input
                      className="input"
                      placeholder="e.g., Web Developer Intern"
                      value={exp.role}
                      onChange={(e) => updateListItem("experience", idx, "role", e.target.value)}
                    />
                  </div>
                  <div className="career-form-full">
                    <label className="career-label">Duration</label>
                    <input
                      className="input"
                      placeholder="e.g., Jun 2025 – Aug 2025"
                      value={exp.duration}
                      onChange={(e) => updateListItem("experience", idx, "duration", e.target.value)}
                    />
                  </div>
                  <div className="career-form-full">
                    <label className="career-label">Responsibilities</label>
                    <textarea
                      rows={3}
                      className="input"
                      placeholder="Write each responsibility or achievement on a new line."
                      value={exp.responsibilities}
                      onChange={(e) => updateListItem("experience", idx, "responsibilities", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </section>

          {/* Certifications */}
          <section className="rs-section-card">
            <div className="rs-section-head">
              <h2 className="rs-section-title">
                <RiAwardLine /> Certifications
              </h2>
              <button
                type="button"
                className="career-btn-sm primary"
                onClick={() => addListItem("certifications", EMPTY_CERT)}
              >
                <RiAddLine /> Add Certification
              </button>
            </div>

            {formData.certifications.map((cert, idx) => (
              <div key={`cert-${idx}`} className="rs-entry-box">
                <div className="rs-entry-head">
                  <span className="rs-entry-label">Certification #{idx + 1}</span>
                  {formData.certifications.length > 1 && (
                    <button
                      type="button"
                      className="career-btn-sm danger"
                      onClick={() => removeListItem("certifications", idx)}
                    >
                      <RiDeleteBinLine /> Remove
                    </button>
                  )}
                </div>
                <div className="career-form-grid">
                  <div>
                    <label className="career-label">Certificate Name</label>
                    <input
                      className="input"
                      placeholder="e.g., MERN Full Stack Certificate"
                      value={cert.name}
                      onChange={(e) => updateListItem("certifications", idx, "name", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="career-label">Issuing Organization</label>
                    <input
                      className="input"
                      placeholder="e.g., SkillSync"
                      value={cert.organization}
                      onChange={(e) => updateListItem("certifications", idx, "organization", e.target.value)}
                    />
                  </div>
                  <div className="career-form-full">
                    <label className="career-label">Completion Date</label>
                    <input
                      className="input"
                      placeholder="e.g., Oct 2026"
                      value={cert.completionDate}
                      onChange={(e) => updateListItem("certifications", idx, "completionDate", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </section>
        </div>

        {/* RIGHT SIDE: Live ATS-Friendly A4 Single-Column Resume Preview */}
        <aside className={`rs-preview-col ${mobilePane === "edit" ? "rs-col-hidden" : ""}`}>
          <div className="rs-preview-bar">
            <span style={{ fontWeight: 600 }}>Live Preview • ATS Single-Column A4</span>
            <span>Auto-updates as you type</span>
          </div>

          <div className="rs-preview-frame">
            <article className="rs-paper" aria-label="ATS Resume Live Preview">
              <header className="rs-paper-header">
                <h2 className="rs-paper-name">
                  {formData.personal.fullName.trim() || "Your Full Name"}
                </h2>
                {contactMeta.length > 0 && (
                  <p className="rs-paper-meta">
                    {formData.personal.email.trim() && (
                      <span className="rs-paper-chip"><RiMailLine size={13} /> {formData.personal.email.trim()}</span>
                    )}
                    {formData.personal.phone.trim() && (
                      <span className="rs-paper-chip"><RiPhoneLine size={13} /> {formData.personal.phone.trim()}</span>
                    )}
                    {formData.personal.location.trim() && (
                      <span className="rs-paper-chip"><RiMapPinLine size={13} /> {formData.personal.location.trim()}</span>
                    )}
                  </p>
                )}
                {linkMeta.length > 0 && (
                  <p className="rs-paper-links">
                    {formData.personal.linkedin.trim() && (
                      <span className="rs-paper-chip"><RiLinkedinBoxLine size={13} /> {formData.personal.linkedin.trim()}</span>
                    )}
                    {formData.personal.github.trim() && (
                      <span className="rs-paper-chip"><RiGithubLine size={13} /> {formData.personal.github.trim()}</span>
                    )}
                    {formData.personal.portfolio.trim() && (
                      <span className="rs-paper-chip"><RiGlobalLine size={13} /> {formData.personal.portfolio.trim()}</span>
                    )}
                  </p>
                )}
              </header>

              {formData.summary.trim() && (
                <section className="rs-paper-section">
                  <h3 className="rs-paper-heading">Professional Summary</h3>
                  <p className="rs-paper-summary-box">{formData.summary.trim()}</p>
                </section>
              )}

              {formData.skills.length > 0 && (
                <section className="rs-paper-section">
                  <h3 className="rs-paper-heading">Technical Skills</h3>
                  <div className="rs-paper-skills-row">
                    {formData.skills.map((skill, idx) => (
                      <span key={`p-skill-${idx}`} className="rs-paper-skill-pill">
                        {skill}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {filledExperience.length > 0 && (
                <section className="rs-paper-section">
                  <h3 className="rs-paper-heading">Experience</h3>
                  {filledExperience.map((exp, idx) => (
                    <div key={`p-exp-${idx}`} className="rs-paper-item">
                      <div className="rs-paper-item-row">
                        <span className="rs-paper-item-title">
                          {[exp.role.trim(), exp.company.trim()].filter(Boolean).join(" — ")}
                        </span>
                        {exp.duration.trim() && (
                          <span className="rs-paper-item-badge">{exp.duration.trim()}</span>
                        )}
                      </div>
                      {exp.responsibilities.trim() && (
                        <ul className="rs-paper-bullets">
                          {exp.responsibilities
                            .split(/\r?\n/)
                            .map((line) => line.replace(/^[-*]\s*/, "").trim())
                            .filter(Boolean)
                            .map((line, bIdx) => (
                              <li key={bIdx}>{line}</li>
                            ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </section>
              )}

              {filledProjects.length > 0 && (
                <section className="rs-paper-section">
                  <h3 className="rs-paper-heading">Projects</h3>
                  {filledProjects.map((pr, idx) => (
                    <div key={`p-proj-${idx}`} className="rs-paper-item">
                      <div className="rs-paper-item-row">
                        <span className="rs-paper-item-title">{pr.name.trim() || "Project"}</span>
                        {pr.technologies.trim() && (
                          <span className="rs-paper-item-badge">{pr.technologies.trim()}</span>
                        )}
                      </div>
                      {pr.description.trim() && (
                        <p className="rs-paper-text" style={{ marginTop: "0.24rem" }}>
                          {pr.description.trim()}
                        </p>
                      )}
                      {pr.link.trim() && (
                        <p className="rs-paper-links" style={{ marginTop: "0.2rem" }}>
                          <span className="rs-paper-chip"><RiGlobalLine size={12} /> {pr.link.trim()}</span>
                        </p>
                      )}
                    </div>
                  ))}
                </section>
              )}

              {filledEducation.length > 0 && (
                <section className="rs-paper-section">
                  <h3 className="rs-paper-heading">Education</h3>
                  {filledEducation.map((ed, idx) => (
                    <div key={`p-edu-${idx}`} className="rs-paper-item">
                      <div className="rs-paper-item-row">
                        <span className="rs-paper-item-title">{ed.institution.trim() || "Institution"}</span>
                        {(ed.startYear.trim() || ed.endYear.trim()) && (
                          <span className="rs-paper-item-badge">
                            {[ed.startYear.trim(), ed.endYear.trim()].filter(Boolean).join(" – ")}
                          </span>
                        )}
                      </div>
                      {(ed.degree.trim() || ed.fieldOfStudy.trim() || ed.grade.trim()) && (
                        <p className="rs-paper-text" style={{ marginTop: "0.18rem" }}>
                          {[ed.degree.trim(), ed.fieldOfStudy.trim()].filter(Boolean).join(" in ")}
                          {ed.grade.trim() && (
                            <span className="rs-paper-grade-pill">Grade/CGPA: {ed.grade.trim()}</span>
                          )}
                        </p>
                      )}
                    </div>
                  ))}
                </section>
              )}

              {filledCerts.length > 0 && (
                <section className="rs-paper-section">
                  <h3 className="rs-paper-heading">Certifications</h3>
                  <div>
                    {filledCerts.map((cert, idx) => (
                      <div key={`p-cert-${idx}`} className="rs-paper-cert-row">
                        <div>
                          <strong style={{ color: "#0f172a" }}>{cert.name.trim() || "Certificate"}</strong>
                          {cert.organization.trim() && (
                            <span style={{ color: "#475569" }}> — {cert.organization.trim()}</span>
                          )}
                        </div>
                        {cert.completionDate.trim() && (
                          <span className="rs-paper-item-badge">{cert.completionDate.trim()}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </article>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default ResumeStudio;
