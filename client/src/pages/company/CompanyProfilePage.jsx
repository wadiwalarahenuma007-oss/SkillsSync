import { useEffect, useState } from "react";
import { RiSaveLine, RiShieldCheckLine, RiUploadCloud2Line } from "react-icons/ri";
import { apiClient, getErrorMessage } from "../../utils/placementApi";
import { apiUrl, resolveAssetUrl } from "../../utils/api";
import "../../styles/Placement/Placement.css";

const CompanyProfilePage = () => {
  const [form, setForm] = useState({
    companyName: "",
    industry: "",
    location: "",
    website: "",
    companySize: "",
    foundedYear: "",
    phone: "",
    description: "",
  });
  const [logoUrl, setLogoUrl] = useState("");
  const [isVerified, setIsVerified] = useState(false);
  const [logoFile, setLogoFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    apiClient
      .get(apiUrl("/api/company/profile"))
      .then((res) => {
        const p = res.data?.profile || {};
        setForm({
          companyName: p.companyName || "",
          industry: p.industry || "",
          location: p.location || "",
          website: p.website || "",
          companySize: p.companySize || "",
          foundedYear: p.foundedYear || "",
          phone: p.phone || "",
          description: p.description || "",
        });
        setLogoUrl(p.logoUrl || "");
        setIsVerified(Boolean(p.isVerified));
      })
      .catch((err) => setBanner({ type: "error", text: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiClient.put(apiUrl("/api/company/profile"), form);
      setIsVerified(Boolean(res.data?.profile?.isVerified));
      setBanner({ type: "success", text: "Company profile updated successfully." });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e) => {
    e.preventDefault();
    if (!logoFile) return;
    try {
      const fd = new FormData();
      fd.append("logo", logoFile);
      const res = await apiClient.post(apiUrl("/api/company/profile/logo"), fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setLogoUrl(res.data?.logoUrl || "");
      setLogoFile(null);
      setBanner({ type: "success", text: "Company logo updated." });
    } catch (err) {
      setBanner({ type: "error", text: getErrorMessage(err) });
    }
  };

  if (loading) {
    return (
      <div className="career-page">
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>Loading company profile...</div>
      </div>
    );
  }

  return (
    <div className="career-page">
      <div className="career-header">
        <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <div className="career-avatar-badge" style={{ width: 56, height: 56 }}>
            {logoUrl ? (
              <img src={resolveAssetUrl(logoUrl)} alt={form.companyName} />
            ) : (
              (form.companyName || "C").charAt(0).toUpperCase()
            )}
          </div>
          <div>
            <p className="career-eyebrow">SkillSync Organization Profile</p>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
              <h1 className="career-title">{form.companyName || "Company Profile"}</h1>
              <span className={`badge ${isVerified ? "badge-green" : "badge-yellow"}`}>
                <RiShieldCheckLine /> {isVerified ? "Verified" : "Pending Verification"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {banner && <div className={`career-banner ${banner.type}`}>{banner.text}</div>}

      <div className="career-split-grid">
        <form onSubmit={handleSave} className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>Company Information</h2>
          <div className="career-form-grid">
            <div>
              <label className="label">Company Name *</label>
              <input required className="input" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
            </div>
            <div>
              <label className="label">Industry</label>
              <input className="input" placeholder="e.g. Software & IT" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
            </div>
            <div>
              <label className="label">Headquarters Location</label>
              <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
            <div>
              <label className="label">Website</label>
              <input className="input" placeholder="https://example.com" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            </div>
            <div>
              <label className="label">Company Size</label>
              <input className="input" placeholder="e.g. 10-50" value={form.companySize} onChange={(e) => setForm({ ...form, companySize: e.target.value })} />
            </div>
            <div>
              <label className="label">Founded Year</label>
              <input className="input" placeholder="e.g. 2022" value={form.foundedYear} onChange={(e) => setForm({ ...form, foundedYear: e.target.value })} />
            </div>
            <div className="career-form-full">
              <label className="label">Contact Phone</label>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="career-form-full">
              <label className="label">Description</label>
              <textarea className="input" rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn-primary" disabled={saving}>
              <RiSaveLine /> {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>

        <form onSubmit={handleLogoUpload} className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}><RiUploadCloud2Line /> Company Logo</h2>
          <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            Upload JPG, PNG, or WEBP (max 5 MB).
          </p>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="input" onChange={(e) => setLogoFile(e.target.files?.[0] || null)} />
          <button type="submit" className="btn-primary" disabled={!logoFile}>Upload Logo</button>
        </form>
      </div>
    </div>
  );
};

export default CompanyProfilePage;
