import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  RiCloseLine,
  RiDownload2Line,
  RiExternalLinkLine,
  RiLoader4Line,
  RiShieldCheckLine,
  RiAlertLine,
} from "react-icons/ri";
import CertificateTemplate from "./CertificateTemplate";
import { downloadCertificateAs } from "../../utils/certificateDownload";

const CertificatePreviewModal = ({ open, certificate, onClose }) => {
  const [format, setFormat] = useState("pdf");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const [scale, setScale] = useState(1);

  const stageRef = useRef(null);
  const exportRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const updateScale = () => {
      if (!stageRef.current) return;
      const availWidth = stageRef.current.clientWidth;
      if (availWidth > 0) {
        setScale(Math.min(1, availWidth / 1000));
      }
    };
    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, [open]);

  if (!open || !certificate) return null;

  const isRevoked = certificate.verificationStatus === "revoked";

  const handleDownload = async () => {
    setDownloadError("");
    setDownloading(true);
    try {
      await downloadCertificateAs(exportRef.current, certificate.certificateId, format);
    } catch (err) {
      console.error("Certificate download error:", err);
      setDownloadError(err.message || "Failed to export certificate.");
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(6, 6, 15, 0.82)",
        backdropFilter: "blur(6px)",
        overflowY: "auto",
        padding: "1.5rem 1rem",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 1080,
          background: "#0f172a",
          border: "1px solid rgba(139, 92, 246, 0.25)",
          borderRadius: 20,
          padding: "1.25rem 1.5rem 1.5rem",
          boxShadow: "0 25px 60px rgba(0, 0, 0, 0.65)",
          color: "#f8fafc",
        }}
      >
        {/* Modal Top Controls */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "0.75rem",
            marginBottom: "1rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>
              Certificate Preview — {certificate.certificateId}
            </h2>
            {isRevoked ? (
              <span className="badge badge-red">
                <RiAlertLine /> Revoked
              </span>
            ) : (
              <span className="badge badge-green">
                <RiShieldCheckLine /> Verified Valid
              </span>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
            <Link
              to={`/verify/${certificate.certificateId}`}
              target="_blank"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
                padding: "0.48rem 0.9rem",
                borderRadius: 10,
                border: "1px solid rgba(139,92,246,0.35)",
                color: "#c4b5fd",
                fontSize: "0.85rem",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <RiExternalLinkLine /> Public Verify Page
            </Link>

            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              aria-label="Download format"
              style={{
                background: "#1e293b",
                color: "#f8fafc",
                border: "1px solid rgba(148,163,184,0.3)",
                borderRadius: 10,
                padding: "0.48rem 0.75rem",
                fontSize: "0.85rem",
                fontWeight: 600,
              }}
            >
              <option value="pdf">PDF (Print Quality)</option>
              <option value="png">PNG (High-Res)</option>
              <option value="jpeg">JPEG (High Quality)</option>
            </select>

            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="btn-primary"
              style={{ padding: "0.5rem 1.1rem", fontSize: "0.85rem" }}
            >
              {downloading ? (
                <>
                  <RiLoader4Line style={{ animation: "spin 1s linear infinite" }} /> Exporting...
                </>
              ) : (
                <>
                  <RiDownload2Line /> Download {format.toUpperCase()}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate preview"
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(255,255,255,0.06)",
                color: "#cbd5e1",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <RiCloseLine size={20} />
            </button>
          </div>
        </div>

        {isRevoked && (
          <div
            style={{
              marginBottom: "0.9rem",
              padding: "0.65rem 1rem",
              borderRadius: 10,
              background: "rgba(239, 68, 68, 0.14)",
              border: "1px solid rgba(239, 68, 68, 0.35)",
              color: "#fca5a5",
              fontSize: "0.85rem",
            }}
          >
            This certificate has been revoked. Reason:{" "}
            <strong>{certificate.revocationReason || "Revoked by administrator"}</strong>
          </div>
        )}

        {downloadError && (
          <div
            style={{
              marginBottom: "0.9rem",
              padding: "0.65rem 1rem",
              borderRadius: 10,
              background: "rgba(239, 68, 68, 0.14)",
              border: "1px solid rgba(239, 68, 68, 0.35)",
              color: "#fca5a5",
              fontSize: "0.85rem",
            }}
          >
            {downloadError}
          </div>
        )}

        {/* Responsive Scaled Preview Stage */}
        <div
          ref={stageRef}
          style={{
            width: "100%",
            display: "flex",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: Math.round(1000 * scale),
              height: Math.round(680 * scale),
              position: "relative",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.45)",
              borderRadius: 16,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                transform: `scale(${scale})`,
                transformOrigin: "top left",
                width: 1000,
                height: 680,
              }}
            >
              <CertificateTemplate certificate={certificate} />
            </div>
          </div>
        </div>

        {/* Hidden Unscaled 1000x680 Node for Lossless High-Res Export */}
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: -10000,
            top: 0,
            width: 1000,
            height: 680,
            pointerEvents: "none",
            opacity: 1,
          }}
        >
          <CertificateTemplate ref={exportRef} certificate={certificate} />
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CertificatePreviewModal;
