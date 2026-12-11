import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import {
  RiShieldCheckLine,
  RiCloseCircleLine,
  RiAlertLine,
  RiSearchLine,
  RiAwardLine,
  RiCalendarLine,
  RiUserLine,
  RiBookOpenLine,
  RiLoader4Line,
  RiArrowLeftLine,
} from "react-icons/ri";
import SkillSyncLogo from "../../assets/Logo.png";
import { apiUrl } from "../../utils/api";

const fmtDate = (iso) => {
  if (!iso) return "N/A";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const VerifyCertificate = () => {
  const { certificateId: routeCertId } = useParams();
  const navigate = useNavigate();

  const [inputId, setInputId] = useState(routeCertId || "");
  const [loading, setLoading] = useState(Boolean(routeCertId));
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setInputId(routeCertId || "");
      if (!routeCertId) {
        setResult(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await axios.get(
          apiUrl(`/api/certificates/verify/${encodeURIComponent(routeCertId)}`)
        );
        if (!cancelled) {
          setResult(res.data);
        }
      } catch (err) {
        if (!cancelled) {
          setResult(
            err.response?.data || {
              status: "invalid",
              valid: false,
              message: "No valid certificate found for this Certificate ID.",
              certificate: null,
            }
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [routeCertId]);

  const handleLookup = (e) => {
    e.preventDefault();
    const cleaned = inputId.trim().toUpperCase();
    if (!cleaned) return;
    navigate(`/verify/${encodeURIComponent(cleaned)}`);
  };

  const status = result?.status || "invalid";
  const cert = result?.certificate || null;

  return (
    <div
      style={{
        minHeight: "100vh",
        padding: "2rem 1rem 4rem",
        background:
          "radial-gradient(circle at top left, rgba(124,58,237,0.18), transparent 45%), radial-gradient(circle at bottom right, rgba(6,182,212,0.12), transparent 45%), var(--page-bg)",
      }}
    >
      <div style={{ maxWidth: 820, margin: "0 auto" }}>
        {/* Header Branding */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "1rem",
            marginBottom: "2rem",
          }}
        >
          <Link
            to="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.65rem",
              textDecoration: "none",
            }}
          >
            <img src={SkillSyncLogo} alt="SkillSync" style={{ width: 42, height: 42, objectFit: "contain" }} />
            <div>
              <div style={{ fontSize: "1.45rem", fontWeight: 800, lineHeight: 1 }}>
                <span style={{ color: "var(--text-primary)" }}>Skill</span>
                <span style={{ color: "#8b5cf6" }}>Sync</span>
              </div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                Official Certificate Verification
              </div>
            </div>
          </Link>

          <Link to="/" className="btn-secondary" style={{ padding: "0.5rem 1rem", fontSize: "0.85rem" }}>
            <RiArrowLeftLine /> Back to SkillSync
          </Link>
        </div>

        {/* Lookup Bar */}
        <div className="glass-card" style={{ padding: "1.5rem", marginBottom: "1.75rem" }}>
          <h1 style={{ margin: "0 0 0.4rem", fontSize: "1.45rem", fontWeight: 800 }}>
            Verify a SkillSync Certificate
          </h1>
          <p style={{ margin: "0 0 1rem", color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            Enter a SkillSync Certificate ID (e.g., <code>SS-2026-000001</code>) to verify its authenticity in real time.
          </p>
          <form
            onSubmit={handleLookup}
            style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}
          >
            <div style={{ flex: 1, minWidth: 220, position: "relative" }}>
              <RiSearchLine
                style={{
                  position: "absolute",
                  left: 14,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#94a3b8",
                }}
              />
              <input
                type="text"
                className="input"
                value={inputId}
                onChange={(e) => setInputId(e.target.value)}
                placeholder="Enter Certificate ID (e.g. SS-2026-000001)"
                style={{ paddingLeft: "2.5rem" }}
              />
            </div>
            <button type="submit" className="btn-primary">
              <RiSearchLine /> Verify Now
            </button>
          </form>
        </div>

        {/* Verification Result */}
        {loading ? (
          <div className="card" style={{ textAlign: "center", padding: "3rem" }}>
            <RiLoader4Line size={36} style={{ animation: "spin 1s linear infinite", color: "#8b5cf6" }} />
            <p style={{ marginTop: "0.75rem", color: "var(--text-secondary)" }}>
              Verifying certificate record...
            </p>
          </div>
        ) : routeCertId && result ? (
          <div className="card" style={{ padding: "1.75rem" }}>
            {/* Status Banner */}
            {status === "valid" ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "1rem",
                  padding: "1.1rem 1.25rem",
                  borderRadius: 14,
                  background: "rgba(16, 185, 129, 0.12)",
                  border: "1px solid rgba(16, 185, 129, 0.35)",
                  marginBottom: "1.5rem",
                }}
              >
                <RiShieldCheckLine size={34} color="#34d399" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#34d399" }}>
                    Certificate Status: Valid
                  </div>
                  <div style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
                    {result.message}
                  </div>
                </div>
              </div>
            ) : status === "revoked" ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "1rem",
                  padding: "1.1rem 1.25rem",
                  borderRadius: 14,
                  background: "rgba(245, 158, 11, 0.12)",
                  border: "1px solid rgba(245, 158, 11, 0.4)",
                  marginBottom: "1.5rem",
                }}
              >
                <RiAlertLine size={34} color="#fbbf24" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#fbbf24" }}>
                    Certificate Status: Revoked
                  </div>
                  <div style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
                    This certificate was revoked on {fmtDate(cert?.revokedAt)} and is no longer valid.
                  </div>
                </div>
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "1rem",
                  padding: "1.1rem 1.25rem",
                  borderRadius: 14,
                  background: "rgba(239, 68, 68, 0.12)",
                  border: "1px solid rgba(239, 68, 68, 0.35)",
                  marginBottom: "1rem",
                }}
              >
                <RiCloseCircleLine size={34} color="#f87171" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#f87171" }}>
                    Certificate Status: Invalid
                  </div>
                  <div style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>
                    {result.message || "No matching certificate record exists in SkillSync."}
                  </div>
                </div>
              </div>
            )}

            {/* Certificate Metadata Grid (No private student fields) */}
            {cert && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "1rem",
                }}
              >
                <div
                  style={{
                    padding: "1rem",
                    borderRadius: 12,
                    border: "1px solid var(--border-color)",
                    background: "rgba(139, 92, 246, 0.05)",
                  }}
                >
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 6 }}>
                    <RiAwardLine /> Certificate ID
                  </div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 4 }}>
                    {cert.certificateId}
                  </div>
                </div>

                <div
                  style={{
                    padding: "1rem",
                    borderRadius: 12,
                    border: "1px solid var(--border-color)",
                    background: "rgba(139, 92, 246, 0.05)",
                  }}
                >
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 6 }}>
                    <RiUserLine /> Student Name
                  </div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 4 }}>
                    {cert.studentName}
                  </div>
                </div>

                <div
                  style={{
                    padding: "1rem",
                    borderRadius: 12,
                    border: "1px solid var(--border-color)",
                    background: "rgba(139, 92, 246, 0.05)",
                  }}
                >
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 6 }}>
                    <RiBookOpenLine /> Course Name
                  </div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 4 }}>
                    {cert.courseName}
                  </div>
                </div>

                <div
                  style={{
                    padding: "1rem",
                    borderRadius: 12,
                    border: "1px solid var(--border-color)",
                    background: "rgba(139, 92, 246, 0.05)",
                  }}
                >
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 6 }}>
                    <RiUserLine /> Instructor
                  </div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 4 }}>
                    {cert.instructorName}
                  </div>
                </div>

                <div
                  style={{
                    padding: "1rem",
                    borderRadius: 12,
                    border: "1px solid var(--border-color)",
                    background: "rgba(139, 92, 246, 0.05)",
                  }}
                >
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 6 }}>
                    <RiCalendarLine /> Issue Date
                  </div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 4 }}>
                    {fmtDate(cert.issueDate)}
                  </div>
                </div>

                <div
                  style={{
                    padding: "1rem",
                    borderRadius: 12,
                    border: "1px solid var(--border-color)",
                    background: "rgba(139, 92, 246, 0.05)",
                  }}
                >
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 6 }}>
                    <RiShieldCheckLine /> Issued By
                  </div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: 4 }}>
                    SkillSync Platform
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default VerifyCertificate;
