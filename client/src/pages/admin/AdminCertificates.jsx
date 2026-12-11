import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  RiAwardLine,
  RiSearchLine,
  RiShieldCheckLine,
  RiCloseCircleLine,
  RiEyeLine,
  RiLoader4Line,
  RiHistoryLine,
  RiTeamLine,
  RiExternalLinkLine,
} from "react-icons/ri";
import CertificatePreviewModal from "../../components/certificates/CertificatePreviewModal";
import { apiUrl } from "../../utils/api";

const fmtDate = (iso) => {
  if (!iso) return "N/A";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const AdminCertificates = () => {
  const [activeTab, setActiveTab] = useState("student"); // "student" | "mentor"
  const [loading, setLoading] = useState(true);

  // Student certificates state
  const [certificates, setCertificates] = useState([]);
  const [courses, setCourses] = useState([]);
  const [stats, setStats] = useState({ total: 0, valid: 0, revoked: 0 });
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Mentor submissions state
  const [mentorApps, setMentorApps] = useState([]);

  // Modals
  const [previewCert, setPreviewCert] = useState(null);
  const [detailsCert, setDetailsCert] = useState(null);
  const [revokeModal, setRevokeModal] = useState({ open: false, certId: "", reason: "" });
  const [mentorHistoryApp, setMentorHistoryApp] = useState(null);
  const [feedback, setFeedback] = useState("");

  const buildCertParams = () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (courseFilter !== "all") params.set("course", courseFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    return params.toString();
  };

  const fetchStudentCertificates = async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(
        apiUrl(`/api/admin/certificates?${buildCertParams()}`),
        { withCredentials: true }
      );
      setCertificates(data.certificates || []);
      setCourses(data.courses || []);
      setStats(data.stats || { total: 0, valid: 0, revoked: 0 });
    } catch (err) {
      console.error("Failed to fetch admin certificates:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (courseFilter !== "all") params.set("course", courseFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);

    axios
      .get(apiUrl(`/api/admin/certificates?${params.toString()}`), {
        withCredentials: true,
      })
      .then(({ data }) => {
        if (!active) return;
        setCertificates(data.certificates || []);
        setCourses(data.courses || []);
        setStats(data.stats || { total: 0, valid: 0, revoked: 0 });
      })
      .catch((err) => {
        console.error("Failed to fetch admin certificates:", err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [courseFilter, statusFilter, dateFrom, dateTo]);

  useEffect(() => {
    let active = true;
    axios
      .get(apiUrl("/api/admin/mentor-applications"), { withCredentials: true })
      .then(({ data }) => {
        if (active) setMentorApps(data.applications || []);
      })
      .catch((err) => {
        console.error("Failed to fetch mentor submissions:", err);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchStudentCertificates();
  };

  const handleVerifyAction = async (cert) => {
    try {
      const { data } = await axios.put(
        apiUrl(`/api/admin/certificates/${encodeURIComponent(cert.certificateId)}/verify`),
        { note: "Admin verified certificate integrity" },
        { withCredentials: true }
      );
      setFeedback(data.message);
      await fetchStudentCertificates();
      if (detailsCert?.certificateId === cert.certificateId) {
        setDetailsCert(data.certificate);
      }
    } catch (err) {
      setFeedback(err.response?.data?.message || "Verification action failed.");
    }
  };

  const handleConfirmRevoke = async (e) => {
    e.preventDefault();
    if (!revokeModal.reason.trim()) return;
    try {
      const { data } = await axios.put(
        apiUrl(`/api/admin/certificates/${encodeURIComponent(revokeModal.certId)}/revoke`),
        { reason: revokeModal.reason.trim() },
        { withCredentials: true }
      );
      setFeedback(data.message);
      setRevokeModal({ open: false, certId: "", reason: "" });
      await fetchStudentCertificates();
      if (detailsCert?.certificateId === revokeModal.certId) {
        setDetailsCert(data.certificate);
      }
    } catch (err) {
      setFeedback(err.response?.data?.message || "Revocation failed.");
    }
  };

  return (
    <div style={{ padding: "2rem", maxWidth: 1500, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "1.75rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              background: "rgba(124, 58, 237, 0.16)",
              color: "#a78bfa",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.75rem",
            }}
          >
            <RiAwardLine />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: "1.8rem", fontWeight: 800 }}>
              Certificate Management
            </h1>
            <p style={{ margin: "0.25rem 0 0", color: "var(--text-secondary)", fontSize: "0.9rem" }}>
              Manage issued student certificates and review mentor verification submissions separately.
            </p>
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.65rem" }}>
          <button
            type="button"
            className={activeTab === "student" ? "btn-primary" : "btn-secondary"}
            onClick={() => setActiveTab("student")}
          >
            <RiAwardLine /> Student Certificates ({stats.total})
          </button>
          <button
            type="button"
            className={activeTab === "mentor" ? "btn-primary" : "btn-secondary"}
            onClick={() => setActiveTab("mentor")}
          >
            <RiTeamLine /> Mentor Submissions ({mentorApps.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className="card"
          style={{
            marginBottom: "1.25rem",
            padding: "0.85rem 1.1rem",
            borderColor: "rgba(139, 92, 246, 0.4)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{feedback}</span>
          <button type="button" className="btn-ghost" onClick={() => setFeedback("")}>
            Dismiss
          </button>
        </div>
      )}

      {activeTab === "student" ? (
        <>
          {/* Summary Stats */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem", marginBottom: "1.5rem" }}>
            <div className="stat-card">
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Total Issued</div>
              <div style={{ fontSize: "1.85rem", fontWeight: 800, color: "#a78bfa" }}>{stats.total}</div>
            </div>
            <div className="stat-card">
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Valid Certificates</div>
              <div style={{ fontSize: "1.85rem", fontWeight: 800, color: "#34d399" }}>{stats.valid}</div>
            </div>
            <div className="stat-card">
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Revoked</div>
              <div style={{ fontSize: "1.85rem", fontWeight: 800, color: "#f87171" }}>{stats.revoked}</div>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="card" style={{ marginBottom: "1.5rem" }}>
            <form
              onSubmit={handleSearchSubmit}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.85rem", alignItems: "end" }}
            >
              <div>
                <label className="label">Search ID or Student</label>
                <div style={{ position: "relative" }}>
                  <RiSearchLine style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                  <input
                    type="text"
                    className="input"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="SS-2026-... or Student Name"
                    style={{ paddingLeft: "2.25rem" }}
                  />
                </div>
              </div>

              <div>
                <label className="label">Course</label>
                <select className="input" value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
                  <option value="all">All Courses</option>
                  {courses.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">Status</label>
                <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All Statuses</option>
                  <option value="valid">Valid</option>
                  <option value="revoked">Revoked</option>
                </select>
              </div>

              <div>
                <label className="label">Issue Date From</label>
                <input type="date" className="input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>

              <div>
                <label className="label">Issue Date To</label>
                <input type="date" className="input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>

              <button type="submit" className="btn-primary" style={{ justifyContent: "center" }}>
                <RiSearchLine /> Apply Search
              </button>
            </form>
          </div>

          {/* Certificates Table */}
          <div className="card table-container">
            {loading ? (
              <div style={{ textAlign: "center", padding: "3rem", color: "#94a3b8" }}>
                <RiLoader4Line size={28} style={{ animation: "spin 1s linear infinite" }} />
                <p>Loading certificates...</p>
              </div>
            ) : certificates.length === 0 ? (
              <div style={{ textAlign: "center", padding: "3rem", color: "var(--text-secondary)" }}>
                No student certificates match your filters.
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Certificate ID</th>
                    <th>Student</th>
                    <th>Course</th>
                    <th>Instructor</th>
                    <th>Issued On</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {certificates.map((cert) => (
                    <tr key={cert._id}>
                      <td><strong>{cert.certificateId}</strong></td>
                      <td>
                        <div>{cert.studentName}</div>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                          {cert.studentId?.email || ""}
                        </div>
                      </td>
                      <td>{cert.courseName}</td>
                      <td>{cert.instructorName}</td>
                      <td>{fmtDate(cert.issueDate)}</td>
                      <td>
                        {cert.verificationStatus === "revoked" ? (
                          <span className="badge badge-red">Revoked</span>
                        ) : (
                          <span className="badge badge-green">Valid</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }}
                            onClick={() => setDetailsCert(cert)}
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }}
                            onClick={() => setPreviewCert(cert)}
                          >
                            <RiEyeLine /> Preview
                          </button>
                          <button
                            type="button"
                            className="btn-success"
                            style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }}
                            onClick={() => handleVerifyAction(cert)}
                          >
                            <RiShieldCheckLine /> Verify
                          </button>
                          {cert.verificationStatus !== "revoked" && (
                            <button
                              type="button"
                              className="btn-danger"
                              style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }}
                              onClick={() =>
                                setRevokeModal({
                                  open: true,
                                  certId: cert.certificateId,
                                  reason: "",
                                })
                              }
                            >
                              <RiCloseCircleLine /> Revoke
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : (
        /* Separate Mentor Certificate Submissions & Verification History Tab */
        <div className="card table-container">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.5rem" }}>
            <h3 style={{ margin: 0 }}>Mentor Certificate & Portfolio Submissions</h3>
            <Link to="/admin/mentors" className="btn-primary" style={{ padding: "0.45rem 0.9rem", fontSize: "0.84rem" }}>
              Open Mentor Verification Workspace →
            </Link>
          </div>
          {mentorApps.length === 0 ? (
            <div style={{ textAlign: "center", padding: "3rem", color: "var(--text-secondary)" }}>
              No mentor submissions yet.
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Method</th>
                  <th>Credential / Portfolio</th>
                  <th>QR Scan</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th>History</th>
                </tr>
              </thead>
              <tbody>
                {mentorApps.map((app) => (
                  <tr key={app._id}>
                    <td>
                      <strong>{app.user?.name || "Unknown"}</strong>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>{app.user?.email}</div>
                    </td>
                    <td>
                      <span className="badge badge-primary">
                        {app.verificationMethod === "portfolio" ? "Portfolio" : "Certificate"}
                      </span>
                    </td>
                    <td>
                      {app.verificationMethod === "portfolio"
                        ? app.portfolioDetails?.githubUrl || app.portfolioDetails?.portfolioUrl || "Portfolio links"
                        : `${app.certificateDetails?.certificateName || "Certificate"} (${app.certificateDetails?.issuingOrganization || "—"})`}
                    </td>
                    <td>
                      {app.qrScanSummary?.scannedAt
                        ? `${app.qrScanSummary.qrCount} QR (${app.qrScanSummary.matchResult})`
                        : "Not scanned"}
                    </td>
                    <td>
                      <span className="badge badge-cyan">
                        {app.verificationStatus || app.status}
                      </span>
                    </td>
                    <td>{fmtDate(app.createdAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: "0.35rem 0.7rem", fontSize: "0.78rem" }}
                        onClick={() => setMentorHistoryApp(app)}
                      >
                        <RiHistoryLine /> History ({(app.verificationHistory || []).length})
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Certificate Details + Audit Log Modal */}
      {detailsCert && (
        <div
          onClick={() => setDetailsCert(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9998,
            background: "rgba(0,0,0,0.78)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 640,
              background: "#0f172a",
              border: "1px solid rgba(139,92,246,0.3)",
              borderRadius: 18,
              padding: "1.5rem",
              color: "#f8fafc",
              maxHeight: "88vh",
              overflowY: "auto",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h3 style={{ margin: 0 }}>Certificate Details — {detailsCert.certificateId}</h3>
              <button type="button" className="btn-secondary" onClick={() => setDetailsCert(null)}>
                Close
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", fontSize: "0.88rem", marginBottom: "1rem" }}>
              <div><span style={{ color: "#94a3b8" }}>Student:</span> <strong>{detailsCert.studentName}</strong></div>
              <div><span style={{ color: "#94a3b8" }}>Course:</span> <strong>{detailsCert.courseName}</strong></div>
              <div><span style={{ color: "#94a3b8" }}>Instructor:</span> <strong>{detailsCert.instructorName}</strong></div>
              <div><span style={{ color: "#94a3b8" }}>Completion:</span> <strong>{detailsCert.completionPercentageAtIssue}%</strong></div>
              <div><span style={{ color: "#94a3b8" }}>Issue Date:</span> <strong>{fmtDate(detailsCert.issueDate)}</strong></div>
              <div><span style={{ color: "#94a3b8" }}>Status:</span> <strong>{detailsCert.verificationStatus}</strong></div>
            </div>

            {detailsCert.verificationStatus === "revoked" && (
              <div style={{ padding: "0.75rem", borderRadius: 10, background: "rgba(239,68,68,0.12)", color: "#fca5a5", marginBottom: "1rem" }}>
                Revoked on {fmtDate(detailsCert.revokedAt)} — Reason: {detailsCert.revocationReason}
              </div>
            )}

            <div style={{ display: "flex", gap: "0.6rem", marginBottom: "1rem", flexWrap: "wrap" }}>
              <Link
                to={`/verify/${detailsCert.certificateId}`}
                target="_blank"
                className="btn-secondary"
              >
                <RiExternalLinkLine /> Public Verification Page
              </Link>
              <button type="button" className="btn-primary" onClick={() => setPreviewCert(detailsCert)}>
                <RiEyeLine /> Open Certificate Preview
              </button>
            </div>

            <h4 style={{ margin: "0 0 0.5rem" }}>Audit History</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
              {(detailsCert.auditLog || []).map((entry, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: "0.55rem 0.75rem",
                    borderRadius: 8,
                    background: "rgba(255,255,255,0.04)",
                    fontSize: "0.8rem",
                  }}
                >
                  <strong>{entry.action}</strong> by {entry.actorName} · {fmtDate(entry.timestamp)}
                  {entry.reason && <div style={{ color: "#94a3b8" }}>{entry.reason}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Revoke Certificate Modal */}
      {revokeModal.open && (
        <div
          onClick={() => setRevokeModal({ open: false, certId: "", reason: "" })}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            background: "rgba(0,0,0,0.78)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmRevoke}
            style={{
              width: "100%",
              maxWidth: 440,
              background: "#0f172a",
              border: "1px solid rgba(239,68,68,0.4)",
              borderRadius: 16,
              padding: "1.5rem",
              color: "#f8fafc",
            }}
          >
            <h3 style={{ margin: "0 0 0.5rem" }}>Revoke Certificate {revokeModal.certId}</h3>
            <p style={{ fontSize: "0.85rem", color: "#94a3b8", marginTop: 0 }}>
              Once revoked, the public verification page will immediately display this certificate as Revoked.
            </p>
            <label className="label">Revocation Reason *</label>
            <textarea
              rows="3"
              className="input"
              required
              value={revokeModal.reason}
              onChange={(e) => setRevokeModal((p) => ({ ...p, reason: e.target.value }))}
              placeholder="Enter reason for revocation..."
            />
            <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setRevokeModal({ open: false, certId: "", reason: "" })}
              >
                Cancel
              </button>
              <button type="submit" className="btn-danger">
                Confirm Revoke
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mentor Verification History Modal */}
      {mentorHistoryApp && (
        <div
          onClick={() => setMentorHistoryApp(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(0,0,0,0.78)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 580,
              background: "#0f172a",
              border: "1px solid rgba(139,92,246,0.3)",
              borderRadius: 16,
              padding: "1.5rem",
              color: "#f8fafc",
              maxHeight: "85vh",
              overflowY: "auto",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h3 style={{ margin: 0 }}>{mentorHistoryApp.user?.name} — Verification History</h3>
              <button type="button" className="btn-secondary" onClick={() => setMentorHistoryApp(null)}>
                Close
              </button>
            </div>
            {(mentorHistoryApp.verificationHistory || []).length === 0 ? (
              <p style={{ color: "#94a3b8" }}>No verification actions logged yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                {[...mentorHistoryApp.verificationHistory].reverse().map((h, i) => (
                  <div
                    key={i}
                    style={{
                      padding: "0.65rem 0.85rem",
                      borderRadius: 8,
                      background: "rgba(255,255,255,0.04)",
                      fontSize: "0.84rem",
                    }}
                  >
                    <strong>{h.status || h.action}</strong> by {h.actorName} · {fmtDate(h.timestamp)}
                    {h.note && <div style={{ color: "#94a3b8", marginTop: 2 }}>{h.note}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <CertificatePreviewModal
        open={Boolean(previewCert)}
        certificate={previewCert}
        onClose={() => setPreviewCert(null)}
      />
    </div>
  );
};

export default AdminCertificates;
