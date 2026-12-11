import { useEffect, useState } from "react";
import axios from "axios";
import {
  RiShieldCheckLine,
  RiTimeLine,
  RiCheckLine,
  RiCloseLine,
  RiLoader4Line,
  RiQrCodeLine,
  RiExternalLinkLine,
  RiFileTextLine,
  RiInformationLine,
  RiEyeLine,
  RiHistoryLine,
  RiSearchEyeLine,
  RiAwardLine,
  RiBriefcaseLine,
} from "react-icons/ri";
import "../../styles/Admin/AdminMentors.css";
import { apiUrl } from "../../utils/api";
import {
  scanUploadedCertificateFile,
  isSafeHttpUrl,
  extractSkillSyncCertId,
} from "../../utils/qrFileScanner";

const TABS = [
  { key: "pending", label: "Pending" },
  { key: "under_review", label: "Under Review" },
  { key: "more_info_required", label: "More Info" },
  { key: "approved", label: "Verified" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

const STATUS_BADGE = {
  pending: { label: "Pending", cls: "badge-yellow" },
  under_review: { label: "Under Review", cls: "badge-cyan" },
  approved: { label: "Verified", cls: "badge-green" },
  rejected: { label: "Rejected", cls: "badge-red" },
  more_info_required: { label: "More Info Required", cls: "badge-primary" },
};

const fmtDate = (iso) => {
  if (!iso) return "N/A";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const Toast = ({ open, message, type, onClose }) => {
  useEffect(() => {
    if (open) {
      const t = setTimeout(onClose, 3500);
      return () => clearTimeout(t);
    }
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      style={{
        position: "fixed",
        bottom: 24,
        right: 24,
        zIndex: 10000,
        background: type === "success" ? "#166534" : "#991b1b",
        border: `1px solid ${type === "success" ? "#22c55e" : "#ef4444"}`,
        borderRadius: 12,
        padding: "0.875rem 1.25rem",
        color: "#fff",
        fontSize: "0.9rem",
        fontWeight: 600,
        boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
        display: "flex",
        alignItems: "center",
        gap: "0.5rem",
      }}
    >
      {message}
    </div>
  );
};

const AdminMentors = () => {
  const [applications, setApplications] = useState([]);
  const [activeTab, setActiveTab] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ open: false, message: "", type: "success" });

  // Selected application detail / verification modal
  const [selectedApp, setSelectedApp] = useState(null);
  const [scanningId, setScanningId] = useState(null);
  const [qrStateByApp, setQrStateByApp] = useState({});
  const [filePreview, setFilePreview] = useState(null); // { url, mime, name }

  // Action modal (Reject / Request More Info)
  const [promptModal, setPromptModal] = useState({
    open: false,
    appId: null,
    status: "",
    title: "",
    label: "",
    value: "",
  });

  // Assessment & notes draft inside detail modal
  const [notesDraft, setNotesDraft] = useState("");
  const [assessmentDraft, setAssessmentDraft] = useState({
    status: "Not Assessed",
    score: "",
    notes: "",
  });
  const [manualDraft, setManualDraft] = useState({ verified: false, notes: "" });
  const [savingReview, setSavingReview] = useState(false);

  const showToast = (message, type = "success") => setToast({ open: true, message, type });

  const openVerificationPanel = (app) => {
    setSelectedApp(app);
    setNotesDraft(app.internalNotes || "");
    setAssessmentDraft({
      status: app.practicalAssessment?.status || "Not Assessed",
      score:
        app.practicalAssessment?.score !== null && app.practicalAssessment?.score !== undefined
          ? String(app.practicalAssessment.score)
          : "",
      notes: app.practicalAssessment?.notes || "",
    });
    setManualDraft({
      verified: Boolean(app.manualVerification?.verified),
      notes: app.manualVerification?.notes || "",
    });
  };

  const fetchApplications = async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(apiUrl("/api/admin/mentor-applications"), {
        withCredentials: true,
      });
      const list = data.applications || [];
      setApplications(list);
      if (selectedApp) {
        const refreshed = list.find((a) => a._id === selectedApp._id);
        if (refreshed) openVerificationPanel(refreshed);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    axios
      .get(apiUrl("/api/admin/mentor-applications"), { withCredentials: true })
      .then(({ data }) => {
        if (active) setApplications(data.applications || []);
      })
      .catch((error) => console.error(error))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const countFor = (key) =>
    key === "all"
      ? applications.length
      : applications.filter((a) => a.status === key).length;

  const visibleApps =
    activeTab === "all"
      ? applications
      : applications.filter((a) => a.status === activeTab);

  const fetchProtectedFileBlob = async (appId, kind, filePath) => {
    const filename = filePath.split("/").pop();
    const res = await fetch(
      apiUrl(`/api/admin/mentor-applications/${appId}/file/${kind}/${encodeURIComponent(filename)}`),
      { credentials: "include" }
    );
    if (!res.ok) throw new Error("Failed to fetch uploaded file");
    const blob = await res.blob();
    return { blob, filename };
  };

  const handleOpenFilePreview = async (app, kind, filePath, originalName, mimeHint) => {
    try {
      const { blob } = await fetchProtectedFileBlob(app._id, kind, filePath);
      const url = URL.createObjectURL(blob);
      setFilePreview({
        url,
        mime: blob.type || mimeHint || "",
        name: originalName || "Uploaded Document",
      });
    } catch (err) {
      showToast(err.message || "Unable to load uploaded file", "error");
    }
  };

  /* ── Client-side QR Scan (Images & Multi-Page PDFs, zero camera access) ── */
  const handleScanQr = async (app) => {
    const filePath = app.certificateDetails?.filePath;
    if (!filePath) {
      showToast("No certificate file uploaded for QR scanning.", "error");
      return;
    }

    setScanningId(app._id);
    try {
      const { blob } = await fetchProtectedFileBlob(app._id, "certificate", filePath);
      const scanRes = await scanUploadedCertificateFile(
        blob,
        app.certificateDetails?.mimeType || ""
      );

      const decodedStrings = scanRes.results.map((r) => r.data);
      const backendRes = await axios.put(
        apiUrl(`/api/admin/mentor-applications/${app._id}/qr-scan`),
        { decodedResults: decodedStrings },
        { withCredentials: true }
      );

      setQrStateByApp((prev) => ({
        ...prev,
        [app._id]: {
          pagesScanned: scanRes.pagesScanned,
          results: scanRes.results,
          summary: backendRes.data.qrScanSummary,
          skillSyncLookup: backendRes.data.skillSyncLookup,
        },
      }));

      if (scanRes.results.length === 0) {
        showToast("No QR code found in the uploaded certificate.", "error");
      } else {
        showToast(`Detected ${scanRes.results.length} QR code(s) across ${scanRes.pagesScanned} page(s).`, "success");
      }
      fetchApplications();
    } catch (err) {
      console.error("QR scan error:", err);
      showToast(err.response?.data?.message || err.message || "QR scan failed", "error");
    } finally {
      setScanningId(null);
    }
  };

  /* ── Manual SkillSync ID lookup when no QR or typed ID exists ── */
  const handleCheckSubmittedSkillSyncId = async (app) => {
    const certId = extractSkillSyncCertId(app.certificateDetails?.certificateId || "");
    if (!certId) {
      showToast("Submitted Certificate ID is not in SkillSync SS-YYYY-NNNNNN format.", "error");
      return;
    }
    try {
      const { data } = await axios.get(
        apiUrl(`/api/admin/certificates/verify-lookup/${encodeURIComponent(certId)}`),
        { withCredentials: true }
      );
      setQrStateByApp((prev) => ({
        ...prev,
        [app._id]: {
          ...(prev[app._id] || {}),
          skillSyncLookup: data,
        },
      }));
      showToast(data.message, data.status === "valid" ? "success" : "error");
    } catch (err) {
      showToast(err.response?.data?.message || "Lookup failed", "error");
    }
  };

  /* ── Save Assessment / Manual Verification / Internal Notes ── */
  const handleSaveAssessment = async () => {
    if (!selectedApp) return;
    setSavingReview(true);
    try {
      const { data } = await axios.put(
        apiUrl(`/api/admin/mentor-applications/${selectedApp._id}/assessment`),
        {
          internalNotes: notesDraft,
          practicalAssessment:
            selectedApp.verificationMethod === "portfolio" ? assessmentDraft : undefined,
          manualVerification:
            selectedApp.verificationMethod === "certificate" ? manualDraft : undefined,
        },
        { withCredentials: true }
      );
      showToast(data.message || "Assessment saved", "success");
      await fetchApplications();
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to save assessment", "error");
    } finally {
      setSavingReview(false);
    }
  };

  /* ── Update Application Status ── */
  const updateStatus = async (appId, status, extra = {}) => {
    try {
      const payload = { status, ...extra };
      if (selectedApp && selectedApp._id === appId) {
        payload.internalNotes = notesDraft;
      }
      const { data } = await axios.put(
        apiUrl(`/api/admin/mentor-applications/${appId}/status`),
        payload,
        { withCredentials: true }
      );
      showToast(data.message || "Status updated", "success");
      await fetchApplications();
    } catch (err) {
      showToast(err.response?.data?.message || "Status update failed", "error");
    }
  };

  const handleRevoke = async (app) => {
    if (!app.user?._id) return;
    try {
      const { data } = await axios.put(
        apiUrl(`/api/admin/mentors/${app.user._id}/revoke`),
        {},
        { withCredentials: true }
      );
      showToast(data.message || "Mentor revoked", "success");
      await fetchApplications();
    } catch (err) {
      showToast(err.response?.data?.message || "Revoke failed", "error");
    }
  };

  const submitPromptModal = async (e) => {
    e.preventDefault();
    const { appId, status, value } = promptModal;
    if (!value.trim()) {
      showToast("Please enter a message/reason before submitting.", "error");
      return;
    }
    const payload = status === "rejected" ? { reason: value.trim() } : { message: value.trim() };
    setPromptModal({ open: false, appId: null, status: "", title: "", label: "", value: "" });
    await updateStatus(appId, status, payload);
  };

  return (
    <div className="admin-mentors-page">
      {/* Header */}
      <div className="admin-mentors-header">
        <div className="mentor-title-icon">
          <RiShieldCheckLine />
        </div>
        <div>
          <h1>Mentor Verification & Applications</h1>
          <p>
            {countFor("pending")} pending · {countFor("under_review")} under review ·{" "}
            {countFor("approved")} verified
          </p>
        </div>
      </div>

      {/* Status Tabs */}
      <div className="mentor-tabs" style={{ flexWrap: "wrap" }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={activeTab === t.key ? "mentor-tab active" : "mentor-tab"}
            onClick={() => setActiveTab(t.key)}
          >
            {t.label} ({countFor(t.key)})
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "3rem", color: "#94a3b8", gap: "0.75rem" }}>
          <RiLoader4Line size={24} style={{ animation: "spin 1s linear infinite" }} />
          Loading mentor applications...
        </div>
      ) : visibleApps.length === 0 ? (
        <div className="mentor-empty">
          <RiShieldCheckLine />
          <h3>No applications in this category</h3>
          <p>Select another tab above to view mentor submissions.</p>
        </div>
      ) : (
        <div className="mentor-grid">
          {visibleApps.map((app) => {
            const st = STATUS_BADGE[app.status] || STATUS_BADGE.pending;
            const isCert = app.verificationMethod !== "portfolio";
            const scanInfo = qrStateByApp[app._id];
            const certFile = app.certificateDetails?.filePath;

            return (
              <div className="mentor-card" key={app._id}>
                {/* Top */}
                <div className="mentor-card-top">
                  <div className="mentor-avatar">
                    {app.user?.name?.charAt(0)?.toUpperCase() || "M"}
                  </div>
                  <div className="mentor-basic-info">
                    <h3>{app.user?.name || "Applicant"}</h3>
                    <p>{app.user?.email}</p>
                  </div>
                  <span className={`badge ${st.cls}`}>{st.label}</span>
                </div>

                {/* Verification Method Chip */}
                <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span className="badge badge-primary">
                    {isCert ? <RiAwardLine /> : <RiBriefcaseLine />}
                    {isCert ? "Professional Certificate" : "Self-Taught / Portfolio"}
                  </span>
                  {app.qrScanSummary?.scannedAt && (
                    <span className="badge badge-cyan">
                      <RiQrCodeLine /> QR Scanned ({app.qrScanSummary.qrCount})
                    </span>
                  )}
                </div>

                {/* Skills */}
                <div className="mentor-skills">
                  {(app.skills || []).map((skill, idx) => (
                    <span key={idx}>{skill}</span>
                  ))}
                </div>

                {/* Evidence Summary */}
                <div className="mentor-meta-grid">
                  {isCert ? (
                    <>
                      <div className="mentor-meta-item">
                        <span>Certificate</span>
                        <strong>{app.certificateDetails?.certificateName || "Not provided"}</strong>
                      </div>
                      <div className="mentor-meta-item">
                        <span>Issuer / ID</span>
                        <strong>
                          {app.certificateDetails?.issuingOrganization || "—"}
                          {app.certificateDetails?.certificateId
                            ? ` (${app.certificateDetails.certificateId})`
                            : ""}
                        </strong>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="mentor-meta-item">
                        <span>Portfolio / GitHub</span>
                        <strong>
                          {app.portfolioDetails?.githubUrl ||
                            app.portfolioDetails?.portfolioUrl ||
                            "Provided"}
                        </strong>
                      </div>
                      <div className="mentor-meta-item">
                        <span>Assessment</span>
                        <strong>{app.practicalAssessment?.status || "Not Assessed"}</strong>
                      </div>
                    </>
                  )}
                </div>

                {/* Quick Scan QR & Preview Controls on Card */}
                {isCert && certFile && (
                  <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.75rem", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ flex: 1, justifyContent: "center", padding: "0.45rem 0.75rem", fontSize: "0.8rem" }}
                      onClick={() =>
                        handleOpenFilePreview(
                          app,
                          "certificate",
                          certFile,
                          app.certificateDetails?.originalFileName,
                          app.certificateDetails?.mimeType
                        )
                      }
                    >
                      <RiEyeLine /> View Certificate
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ flex: 1, justifyContent: "center", padding: "0.45rem 0.75rem", fontSize: "0.8rem" }}
                      disabled={scanningId === app._id}
                      onClick={() => handleScanQr(app)}
                    >
                      {scanningId === app._id ? (
                        <>
                          <RiLoader4Line style={{ animation: "spin 1s linear infinite" }} /> Scanning...
                        </>
                      ) : (
                        <>
                          <RiQrCodeLine /> Scan QR
                        </>
                      )}
                    </button>
                  </div>
                )}

                {scanInfo && (
                  <div
                    style={{
                      marginBottom: "0.75rem",
                      padding: "0.65rem 0.8rem",
                      borderRadius: 10,
                      background: "rgba(139, 92, 246, 0.1)",
                      border: "1px solid rgba(139, 92, 246, 0.28)",
                      fontSize: "0.8rem",
                    }}
                  >
                    <strong>
                      {scanInfo.results?.length > 0
                        ? `${scanInfo.results.length} QR code(s) found:`
                        : "No QR code found in uploaded file."}
                    </strong>
                    {scanInfo.results?.map((r, i) => (
                      <div key={i} style={{ marginTop: 4, wordBreak: "break-all", color: "#cbd5e1" }}>
                        Page {r.page}: {r.data}
                      </div>
                    ))}
                    {scanInfo.skillSyncLookup && (
                      <div
                        style={{
                          marginTop: 6,
                          fontWeight: 700,
                          color:
                            scanInfo.skillSyncLookup.status === "valid" ? "#34d399" : "#f87171",
                        }}
                      >
                        SkillSync DB: {scanInfo.skillSyncLookup.message}
                      </div>
                    )}
                  </div>
                )}

                <div className="mentor-actions" style={{ flexWrap: "wrap" }}>
                  <button
                    type="button"
                    style={{
                      background: "rgba(139, 92, 246, 0.16)",
                      border: "1px solid rgba(139, 92, 246, 0.4)",
                      color: "#c4b5fd",
                    }}
                    onClick={() => openVerificationPanel(app)}
                  >
                    <RiSearchEyeLine /> Review & Verify
                  </button>

                  {app.status !== "approved" ? (
                    <button
                      type="button"
                      className="approve-mentor-btn"
                      onClick={() => updateStatus(app._id, "approved")}
                    >
                      <RiCheckLine /> Approve
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="revoke-mentor-btn"
                      onClick={() => handleRevoke(app)}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detailed Verification Modal */}
      {selectedApp && (
        <div
          onClick={() => setSelectedApp(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9998,
            background: "rgba(0,0,0,0.78)",
            backdropFilter: "blur(5px)",
            overflowY: "auto",
            padding: "1.5rem 1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 920,
              margin: "0 auto",
              background: "#0f172a",
              border: "1px solid rgba(139,92,246,0.3)",
              borderRadius: 20,
              padding: "1.75rem",
              color: "#f8fafc",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", marginBottom: "1.25rem" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "1.35rem" }}>
                  {selectedApp.user?.name} — Verification Workspace
                </h2>
                <p style={{ margin: "0.25rem 0 0", color: "#94a3b8", fontSize: "0.88rem" }}>
                  {selectedApp.user?.email} · Method:{" "}
                  <strong>
                    {selectedApp.verificationMethod === "portfolio"
                      ? "Self-Taught / Portfolio"
                      : "Professional Certificate"}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  border: "1px solid rgba(255,255,255,0.12)",
                  background: "rgba(255,255,255,0.06)",
                  color: "#cbd5e1",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <RiCloseLine size={20} />
              </button>
            </div>

            {/* Option A: Certificate Verification Panel */}
            {selectedApp.verificationMethod !== "portfolio" ? (
              <div
                style={{
                  padding: "1.25rem",
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(139,92,246,0.2)",
                  marginBottom: "1.25rem",
                }}
              >
                <h3 style={{ margin: "0 0 0.85rem", fontSize: "1.05rem" }}>
                  Submitted Certificate & QR Verification
                </h3>

                <div className="mentor-meta-grid" style={{ marginTop: 0 }}>
                  <div className="mentor-meta-item">
                    <span>Certificate Name</span>
                    <strong>{selectedApp.certificateDetails?.certificateName || "N/A"}</strong>
                  </div>
                  <div className="mentor-meta-item">
                    <span>Certificate ID</span>
                    <strong>{selectedApp.certificateDetails?.certificateId || "N/A"}</strong>
                  </div>
                  <div className="mentor-meta-item">
                    <span>Issuing Organization</span>
                    <strong>{selectedApp.certificateDetails?.issuingOrganization || "N/A"}</strong>
                  </div>
                  <div className="mentor-meta-item">
                    <span>Issue Date / Category</span>
                    <strong>
                      {fmtDate(selectedApp.certificateDetails?.issueDate)} ·{" "}
                      {selectedApp.certificateDetails?.skillCategory || "General"}
                    </strong>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "0.75rem" }}>
                  {selectedApp.certificateDetails?.filePath && (
                    <>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() =>
                          handleOpenFilePreview(
                            selectedApp,
                            "certificate",
                            selectedApp.certificateDetails.filePath,
                            selectedApp.certificateDetails.originalFileName,
                            selectedApp.certificateDetails.mimeType
                          )
                        }
                      >
                        <RiEyeLine /> View Uploaded Certificate
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={scanningId === selectedApp._id}
                        onClick={() => handleScanQr(selectedApp)}
                      >
                        {scanningId === selectedApp._id ? (
                          <>
                            <RiLoader4Line style={{ animation: "spin 1s linear infinite" }} /> Scanning File...
                          </>
                        ) : (
                          <>
                            <RiQrCodeLine /> Scan QR (No Camera)
                          </>
                        )}
                      </button>
                    </>
                  )}

                  {selectedApp.certificateDetails?.certificateId && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleCheckSubmittedSkillSyncId(selectedApp)}
                    >
                      <RiSearchEyeLine /> Check SkillSync DB
                    </button>
                  )}

                  {selectedApp.certificateDetails?.verificationUrl &&
                    isSafeHttpUrl(selectedApp.certificateDetails.verificationUrl) && (
                      <a
                        href={selectedApp.certificateDetails.verificationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary"
                      >
                        <RiExternalLinkLine /> Open Submitted Verification URL
                      </a>
                    )}
                </div>

                {/* QR Results & SkillSync / External Verification */}
                {(qrStateByApp[selectedApp._id] || selectedApp.qrScanSummary?.scannedAt) && (
                  <div
                    style={{
                      marginTop: "1rem",
                      padding: "1rem",
                      borderRadius: 12,
                      background: "rgba(15, 23, 42, 0.9)",
                      border: "1px solid rgba(139, 92, 246, 0.3)",
                    }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: "0.5rem" }}>
                      QR Scan Results{" "}
                      {qrStateByApp[selectedApp._id]?.pagesScanned
                        ? `(${qrStateByApp[selectedApp._id].pagesScanned} page(s) scanned)`
                        : ""}
                    </div>

                    {(() => {
                      const liveResults = qrStateByApp[selectedApp._id]?.results;
                      const storedResults = selectedApp.qrScanSummary?.decodedResults || [];
                      const list = liveResults
                        ? liveResults
                        : storedResults.map((d, idx) => ({ page: idx + 1, data: d }));

                      if (list.length === 0) {
                        return (
                          <div style={{ color: "#fbbf24", fontSize: "0.88rem" }}>
                            No QR code found in the uploaded certificate. You may perform manual verification below using the certificate ID and issuing organization.
                          </div>
                        );
                      }

                      return list.map((item, idx) => {
                        const safe = isSafeHttpUrl(item.data);
                        const ssId = extractSkillSyncCertId(item.data);
                        return (
                          <div
                            key={idx}
                            style={{
                              padding: "0.65rem 0.8rem",
                              borderRadius: 8,
                              background: "rgba(255,255,255,0.04)",
                              marginBottom: "0.5rem",
                              fontSize: "0.85rem",
                            }}
                          >
                            <div style={{ wordBreak: "break-all" }}>
                              <strong>QR #{idx + 1} (Page {item.page}):</strong> {item.data}
                            </div>
                            {safe && !ssId && (
                              <div style={{ marginTop: "0.45rem", display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                                <a
                                  href={item.data}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn-secondary"
                                  style={{ padding: "0.35rem 0.75rem", fontSize: "0.78rem" }}
                                >
                                  <RiExternalLinkLine /> Open External Verification Link
                                </a>
                                <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                                  Compare issuer page details manually before approving.
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      });
                    })()}

                    {qrStateByApp[selectedApp._id]?.skillSyncLookup && (
                      <div
                        style={{
                          marginTop: "0.75rem",
                          padding: "0.85rem",
                          borderRadius: 10,
                          background:
                            qrStateByApp[selectedApp._id].skillSyncLookup.status === "valid"
                              ? "rgba(16,185,129,0.12)"
                              : "rgba(239,68,68,0.12)",
                          border:
                            qrStateByApp[selectedApp._id].skillSyncLookup.status === "valid"
                              ? "1px solid rgba(16,185,129,0.35)"
                              : "1px solid rgba(239,68,68,0.35)",
                        }}
                      >
                        <div style={{ fontWeight: 700, marginBottom: "0.35rem" }}>
                          SkillSync Database Check: {qrStateByApp[selectedApp._id].skillSyncLookup.status?.toUpperCase()}
                        </div>
                        <div style={{ fontSize: "0.85rem", color: "#e2e8f0" }}>
                          {qrStateByApp[selectedApp._id].skillSyncLookup.message}
                        </div>
                        {qrStateByApp[selectedApp._id].skillSyncLookup.certificate && (
                          <div style={{ marginTop: "0.45rem", fontSize: "0.8rem", color: "#cbd5e1" }}>
                            Holder: <strong>{qrStateByApp[selectedApp._id].skillSyncLookup.certificate.studentName}</strong>{" "}
                            · Course: <strong>{qrStateByApp[selectedApp._id].skillSyncLookup.certificate.courseName}</strong>{" "}
                            · Issued: <strong>{fmtDate(qrStateByApp[selectedApp._id].skillSyncLookup.certificate.issueDate)}</strong>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Manual Certificate Verification */}
                <div style={{ marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.9rem", fontWeight: 600, marginBottom: "0.5rem" }}>
                    <input
                      type="checkbox"
                      checked={manualDraft.verified}
                      onChange={(e) => setManualDraft((p) => ({ ...p, verified: e.target.checked }))}
                    />
                    Mark Manual / External Certificate Verification Complete
                  </label>
                  <input
                    type="text"
                    className="input"
                    placeholder="Manual verification notes (e.g. matched on issuer portal)..."
                    value={manualDraft.notes}
                    onChange={(e) => setManualDraft((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>
              </div>
            ) : (
              /* Option B: Self-Taught / Portfolio Verification Panel */
              <div
                style={{
                  padding: "1.25rem",
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(6,182,212,0.25)",
                  marginBottom: "1.25rem",
                }}
              >
                <h3 style={{ margin: "0 0 0.85rem", fontSize: "1.05rem" }}>
                  Self-Taught Portfolio & Practical Assessment
                </h3>

                <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", marginBottom: "0.85rem" }}>
                  {[
                    { label: "GitHub Profile", url: selectedApp.portfolioDetails?.githubUrl },
                    { label: "Portfolio Website", url: selectedApp.portfolioDetails?.portfolioUrl || selectedApp.portfolio },
                    { label: "Behance / Other", url: selectedApp.portfolioDetails?.behanceOrOtherLinks },
                    { label: "Demo Video", url: selectedApp.portfolioDetails?.demoVideoUrl },
                    { label: "LinkedIn", url: selectedApp.linkedin },
                  ]
                    .filter((l) => l.url && isSafeHttpUrl(l.url))
                    .map((l) => (
                      <a
                        key={l.label}
                        href={l.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary"
                        style={{ padding: "0.45rem 0.85rem", fontSize: "0.82rem" }}
                      >
                        <RiExternalLinkLine /> {l.label}
                      </a>
                    ))}
                </div>

                {(selectedApp.portfolioDetails?.liveProjectLinks || []).length > 0 && (
                  <div style={{ marginBottom: "0.85rem" }}>
                    <div style={{ fontSize: "0.8rem", color: "#94a3b8", marginBottom: "0.35rem" }}>Live Project Links:</div>
                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                      {selectedApp.portfolioDetails.liveProjectLinks
                        .filter(isSafeHttpUrl)
                        .map((url, idx) => (
                          <a
                            key={idx}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: "#22d3ee", fontSize: "0.84rem" }}
                          >
                            {url}
                          </a>
                        ))}
                    </div>
                  </div>
                )}

                {selectedApp.portfolioDetails?.projectDescriptions && (
                  <div style={{ marginBottom: "0.85rem", fontSize: "0.88rem", color: "#cbd5e1" }}>
                    <strong>Project Descriptions:</strong>
                    <p style={{ margin: "0.3rem 0 0", whiteSpace: "pre-wrap" }}>
                      {selectedApp.portfolioDetails.projectDescriptions}
                    </p>
                  </div>
                )}

                {selectedApp.portfolioDetails?.relevantExperience && (
                  <div style={{ marginBottom: "0.85rem", fontSize: "0.88rem", color: "#cbd5e1" }}>
                    <strong>Relevant Experience:</strong>
                    <p style={{ margin: "0.3rem 0 0" }}>{selectedApp.portfolioDetails.relevantExperience}</p>
                  </div>
                )}

                {(selectedApp.portfolioDetails?.workSamples || []).length > 0 && (
                  <div style={{ marginBottom: "0.85rem" }}>
                    <div style={{ fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.4rem" }}>
                      Uploaded Work Samples:
                    </div>
                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                      {selectedApp.portfolioDetails.workSamples.map((ws, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="btn-secondary"
                          style={{ padding: "0.4rem 0.75rem", fontSize: "0.8rem" }}
                          onClick={() =>
                            handleOpenFilePreview(
                              selectedApp,
                              "sample",
                              ws.filePath,
                              ws.originalFileName,
                              ws.mimeType
                            )
                          }
                        >
                          <RiFileTextLine /> {ws.originalFileName || `Sample #${idx + 1}`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Practical Assessment Controls */}
                <div style={{ marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                  <div className="mentor-meta-grid" style={{ marginTop: 0 }}>
                    <div>
                      <label className="label">Practical Assessment Result</label>
                      <select
                        className="input"
                        value={assessmentDraft.status}
                        onChange={(e) => setAssessmentDraft((p) => ({ ...p, status: e.target.value }))}
                      >
                        <option value="Not Assessed">Not Assessed</option>
                        <option value="Pass">Pass</option>
                        <option value="Needs Improvement">Needs Improvement</option>
                        <option value="Fail">Fail</option>
                      </select>
                    </div>
                    <div>
                      <label className="label">Assessment Score (0-100)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        className="input"
                        value={assessmentDraft.score}
                        onChange={(e) => setAssessmentDraft((p) => ({ ...p, score: e.target.value }))}
                        placeholder="e.g. 88"
                      />
                    </div>
                  </div>
                  <div style={{ marginTop: "0.5rem" }}>
                    <label className="label">Practical Assessment Notes</label>
                    <textarea
                      rows="2"
                      className="input"
                      value={assessmentDraft.notes}
                      onChange={(e) => setAssessmentDraft((p) => ({ ...p, notes: e.target.value }))}
                      placeholder="Code quality, live demo evaluation, problem-solving notes..."
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Internal Notes & Save */}
            <div style={{ marginBottom: "1.25rem" }}>
              <label className="label">Internal Admin Verification Notes</label>
              <textarea
                rows="2"
                className="input"
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Internal notes visible only to admins..."
              />
              <div style={{ marginTop: "0.65rem", display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={savingReview}
                  onClick={handleSaveAssessment}
                >
                  {savingReview ? "Saving..." : "Save Notes & Assessment"}
                </button>
              </div>
            </div>

            {/* Admin Decision Actions */}
            <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", marginBottom: "1.25rem" }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => updateStatus(selectedApp._id, "under_review")}
              >
                <RiTimeLine /> Mark Under Review
              </button>

              <button
                type="button"
                className="btn-success"
                onClick={() => updateStatus(selectedApp._id, "approved")}
              >
                <RiCheckLine /> Approve (Verify Mentor)
              </button>

              <button
                type="button"
                className="btn-secondary"
                style={{ borderColor: "rgba(168,85,247,0.5)", color: "#d8b4fe" }}
                onClick={() =>
                  setPromptModal({
                    open: true,
                    appId: selectedApp._id,
                    status: "more_info_required",
                    title: "Request Additional Information",
                    label: "What additional details or documents does the applicant need to provide?",
                    value: "",
                  })
                }
              >
                <RiInformationLine /> Request More Info
              </button>

              <button
                type="button"
                className="btn-danger"
                onClick={() =>
                  setPromptModal({
                    open: true,
                    appId: selectedApp._id,
                    status: "rejected",
                    title: "Reject Application",
                    label: "Enter rejection reason (sent to applicant):",
                    value: "",
                  })
                }
              >
                <RiCloseLine /> Reject
              </button>
            </div>

            {/* Verification History & Previous Submissions */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1rem" }}>
              <div style={{ padding: "1rem", borderRadius: 12, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontWeight: 700, marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: 6 }}>
                  <RiHistoryLine /> Verification History ({(selectedApp.verificationHistory || []).length})
                </div>
                {(selectedApp.verificationHistory || []).length === 0 ? (
                  <p style={{ fontSize: "0.82rem", color: "#64748b", margin: 0 }}>No history yet.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", maxHeight: 180, overflowY: "auto" }}>
                    {[...selectedApp.verificationHistory].reverse().map((h, i) => (
                      <div key={i} style={{ fontSize: "0.8rem", borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: 4 }}>
                        <div style={{ fontWeight: 600 }}>{h.status || h.action} · {h.actorName}</div>
                        <div style={{ color: "#94a3b8" }}>{h.note}</div>
                        <div style={{ color: "#64748b", fontSize: "0.72rem" }}>{fmtDate(h.timestamp)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ padding: "1rem", borderRadius: 12, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontWeight: 700, marginBottom: "0.5rem" }}>
                  Previous Submissions ({(selectedApp.submissionHistory || []).length})
                </div>
                {(selectedApp.submissionHistory || []).length === 0 ? (
                  <p style={{ fontSize: "0.82rem", color: "#64748b", margin: 0 }}>No prior resubmissions.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", maxHeight: 180, overflowY: "auto" }}>
                    {selectedApp.submissionHistory.map((sub, i) => (
                      <div key={i} style={{ fontSize: "0.8rem", borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: 4 }}>
                        <div><strong>Attempt #{i + 1}</strong> · {sub.verificationMethod} · {sub.status}</div>
                        <div style={{ color: "#94a3b8" }}>Submitted: {fmtDate(sub.submittedAt)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Uploaded File Preview Modal */}
      {filePreview && (
        <div
          onClick={() => {
            URL.revokeObjectURL(filePreview.url);
            setFilePreview(null);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10001,
            background: "rgba(0,0,0,0.85)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1.5rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 860,
              maxHeight: "90vh",
              background: "#0f172a",
              borderRadius: 16,
              padding: "1rem",
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>{filePreview.name}</strong>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  URL.revokeObjectURL(filePreview.url);
                  setFilePreview(null);
                }}
              >
                Close
              </button>
            </div>
            {filePreview.mime.includes("pdf") ? (
              <iframe
                src={filePreview.url}
                title={filePreview.name}
                style={{ width: "100%", height: "72vh", border: "none", borderRadius: 10, background: "#fff" }}
              />
            ) : (
              <img
                src={filePreview.url}
                alt={filePreview.name}
                style={{ maxWidth: "100%", maxHeight: "75vh", objectFit: "contain", margin: "0 auto" }}
              />
            )}
          </div>
        </div>
      )}

      {/* Reject / Request More Info Reason Modal */}
      {promptModal.open && (
        <div
          onClick={() => setPromptModal((p) => ({ ...p, open: false }))}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10002,
            background: "rgba(0,0,0,0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitPromptModal}
            style={{
              width: "100%",
              maxWidth: 440,
              background: "#0f172a",
              border: "1px solid rgba(139,92,246,0.3)",
              borderRadius: 16,
              padding: "1.5rem",
            }}
          >
            <h3 style={{ margin: "0 0 0.5rem" }}>{promptModal.title}</h3>
            <label className="label">{promptModal.label}</label>
            <textarea
              rows="4"
              className="input"
              value={promptModal.value}
              onChange={(e) => setPromptModal((p) => ({ ...p, value: e.target.value }))}
              required
            />
            <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setPromptModal((p) => ({ ...p, open: false }))}
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}

      <Toast
        open={toast.open}
        message={toast.message}
        type={toast.type}
        onClose={() => setToast((t) => ({ ...t, open: false }))}
      />
    </div>
  );
};

export default AdminMentors;
