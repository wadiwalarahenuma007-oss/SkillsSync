import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { RiArrowLeftLine, RiSaveLine } from "react-icons/ri";
import { apiClient, getErrorMessage } from "../../utils/placementApi";
import { apiUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const PostJob = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [form, setForm] = useState({
    title: "",
    department: "",
    location: "",
    employmentType: "Internship",
    workMode: "Hybrid",
    salary: "",
    experience: "Fresher",
    skills: "",
    deadline: "",
    status: "active",
    description: "",
    requirements: "",
    responsibilities: "",
  });
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    if (!isEdit) return;
    apiClient
      .get(apiUrl(`/api/jobs/${id}`))
      .then((res) => {
        const j = res.data?.job;
        if (!j) return;
        setForm({
          title: j.title || "",
          department: j.department || "",
          location: j.location || "",
          employmentType: j.employmentType || "Full Time",
          workMode: j.workMode || "On-site",
          salary: j.salary || "",
          experience: j.experience || "",
          skills: Array.isArray(j.skills) ? j.skills.join(", ") : "",
          deadline: j.deadline ? String(j.deadline).slice(0, 10) : "",
          status: j.status || "active",
          description: j.description || "",
          requirements: j.requirements || "",
          responsibilities: j.responsibilities || "",
        });
      })
      .catch((err) => setBanner({ type: "error", text: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setBanner(null);
    try {
      if (isEdit) {
        await apiClient.put(apiUrl(`/api/company/jobs/${id}`), form);
        setBanner({ type: "success", text: "Job updated successfully." });
      } else {
        await apiClient.post(apiUrl("/api/company/jobs"), form);
        navigate("/company/jobs");
      }
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="career-page">
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading job form...</div>
      </div>
    );
  }

  return (
    <div className="career-page">
      <div className="career-header">
        <div>
          <p className="career-eyebrow">SkillSync Recruiter</p>
          <h1 className="career-title">{isEdit ? "Edit Job Posting" : "Post New Job"}</h1>
          <p className="career-subtitle">Publish roles for verified SkillSync students and graduates.</p>
        </div>
        <Link to="/company/jobs" className="btn-secondary"><RiArrowLeftLine /> Manage Jobs</Link>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <form onSubmit={handleSubmit} className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div className="career-form-grid">
          <div>
            <label className="label">Job Title *</label>
            <input
              required
              className="input"
              placeholder="e.g. Full Stack MERN Intern"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Department</label>
            <input
              className="input"
              placeholder="e.g. Engineering, Design, Marketing"
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Location</label>
            <input
              className="input"
              placeholder="e.g. Surat, Gujarat / Remote"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Employment Type</label>
            <select className="input" value={form.employmentType} onChange={(e) => setForm({ ...form, employmentType: e.target.value })}>
              <option value="Internship">Internship</option>
              <option value="Full Time">Full Time</option>
              <option value="Part Time">Part Time</option>
              <option value="Contract">Contract</option>
            </select>
          </div>
          <div>
            <label className="label">Work Mode</label>
            <select className="input" value={form.workMode} onChange={(e) => setForm({ ...form, workMode: e.target.value })}>
              <option value="Hybrid">Hybrid</option>
              <option value="Remote">Remote</option>
              <option value="On-site">On-site</option>
            </select>
          </div>
          <div>
            <label className="label">Compensation / Stipend</label>
            <input
              className="input"
              placeholder="e.g. ₹15,000 / month"
              value={form.salary}
              onChange={(e) => setForm({ ...form, salary: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Experience</label>
            <input
              className="input"
              placeholder="e.g. Fresher / 0-2 years"
              value={form.experience}
              onChange={(e) => setForm({ ...form, experience: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Application Deadline</label>
            <input
              type="date"
              className="input"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Required Skills (comma separated)</label>
            <input
              className="input"
              placeholder="React, Node.js, MongoDB"
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Visibility Status</label>
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="active">Active (Visible to candidates)</option>
              <option value="draft">Draft</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div className="career-form-full">
            <label className="label">Job Description</label>
            <textarea className="input" rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <label className="label">Responsibilities</label>
            <textarea className="input" rows={3} value={form.responsibilities} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} />
          </div>
          <div>
            <label className="label">Requirements</label>
            <textarea className="input" rows={3} value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} />
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
          <Link to="/company/jobs" className="btn-secondary">Cancel</Link>
          <button type="submit" className="btn-primary" disabled={submitting}>
            <RiSaveLine /> {submitting ? "Saving..." : isEdit ? "Update Job" : "Publish Job"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default PostJob;
