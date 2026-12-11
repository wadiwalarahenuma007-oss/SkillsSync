import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  RiAwardLine,
  RiLockLine,
  RiEyeLine,
  RiDownload2Line,
  RiShieldCheckLine,
  RiAlertLine,
  RiLoader4Line,
  RiExternalLinkLine,
  RiCalendarLine,
  RiBookOpenLine,
} from "react-icons/ri";
import CertificatePreviewModal from "../../components/certificates/CertificatePreviewModal";
import { apiUrl } from "../../utils/api";

const fmtDate = (iso) => {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const Certificates = () => {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [previewCert, setPreviewCert] = useState(null);

  const fetchCertificates = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(apiUrl("/api/certificates/my-progress"), {
        withCredentials: true,
      });
      setCourses(res.data.courses || []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load certificates.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    axios
      .get(apiUrl("/api/certificates/my-progress"), { withCredentials: true })
      .then((res) => {
        if (active) setCourses(res.data.courses || []);
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || "Failed to load certificates.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const unlockedCourses = courses.filter((c) => c.unlocked && c.certificate);
  const lockedCourses = courses.filter((c) => !c.unlocked);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
      {/* Hero Banner */}
      <div
        className="glass-card"
        style={{
          padding: "1.75rem",
          background:
            "linear-gradient(135deg, rgba(124,58,237,0.2), rgba(6,182,212,0.1))",
          border: "1px solid rgba(139,92,246,0.3)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: 16,
              background: "linear-gradient(135deg, #7c3aed, #06b6d4)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.6rem",
              flexShrink: 0,
            }}
          >
            <RiAwardLine />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: "1.65rem", fontWeight: 800 }}>
              My <span className="gradient-text">Certificates</span>
            </h1>
            <p style={{ margin: "0.25rem 0 0", color: "var(--text-secondary)", fontSize: "0.9rem" }}>
              Certificates unlock automatically when your verified course progress reaches 80% or above.
            </p>
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <span className="badge badge-green" style={{ padding: "0.45rem 0.9rem", fontSize: "0.82rem" }}>
            {unlockedCourses.length} Earned
          </span>
          <span className="badge badge-primary" style={{ padding: "0.45rem 0.9rem", fontSize: "0.82rem" }}>
            {lockedCourses.length} In Progress
          </span>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem", color: "#94a3b8" }}>
          <RiLoader4Line size={32} style={{ animation: "spin 1s linear infinite" }} />
          <p style={{ marginTop: "0.75rem" }}>Loading your certificates...</p>
        </div>
      ) : error ? (
        <div className="card" style={{ textAlign: "center", padding: "2.5rem", color: "#f87171" }}>
          <p>{error}</p>
          <button type="button" className="btn-secondary" onClick={fetchCertificates}>
            Try Again
          </button>
        </div>
      ) : courses.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem" }}>
          <RiAwardLine size={46} color="#8b5cf6" style={{ margin: "0 auto 0.75rem" }} />
          <h3 style={{ margin: "0 0 0.4rem" }}>No Courses Started Yet</h3>
          <p style={{ color: "var(--text-secondary)", marginBottom: "1.25rem" }}>
            Connect with a mentor or complete skill assessments to start earning SkillSync certificates.
          </p>
          <Link to="/find-mentors" className="btn-primary">
            Find Mentors
          </Link>
        </div>
      ) : (
        <>
          {/* Earned Certificates */}
          <div>
            <h2 style={{ fontSize: "1.15rem", fontWeight: 700, margin: "0 0 1rem" }}>
              Earned Certificates ({unlockedCourses.length})
            </h2>

            {unlockedCourses.length === 0 ? (
              <div className="card" style={{ padding: "1.5rem", color: "var(--text-secondary)" }}>
                You haven't unlocked a certificate yet. Reach 80% progress in any course below to unlock yours!
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))",
                  gap: "1.25rem",
                }}
              >
                {unlockedCourses.map((course) => {
                  const cert = course.certificate;
                  const isRevoked = cert.verificationStatus === "revoked";
                  return (
                    <div
                      key={cert.certificateId}
                      className="card"
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        gap: "1rem",
                        borderColor: isRevoked
                          ? "rgba(239,68,68,0.4)"
                          : "rgba(139,92,246,0.35)",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                          <span className="badge badge-primary">
                            <RiBookOpenLine /> {course.progressPercentage}% Completed
                          </span>
                          {isRevoked ? (
                            <span className="badge badge-red">
                              <RiAlertLine /> Revoked
                            </span>
                          ) : (
                            <span className="badge badge-green">
                              <RiShieldCheckLine /> Valid
                            </span>
                          )}
                        </div>

                        <h3 style={{ margin: "0.85rem 0 0.35rem", fontSize: "1.15rem", fontWeight: 700 }}>
                          {cert.courseName}
                        </h3>
                        <p style={{ margin: 0, fontSize: "0.83rem", color: "var(--text-secondary)" }}>
                          Instructor: <strong>{cert.instructorName}</strong>
                        </p>

                        <div
                          style={{
                            marginTop: "0.9rem",
                            padding: "0.75rem",
                            borderRadius: 10,
                            background: "rgba(139,92,246,0.06)",
                            border: "1px solid var(--border-color)",
                            fontSize: "0.82rem",
                            display: "flex",
                            flexDirection: "column",
                            gap: "0.3rem",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span style={{ color: "var(--text-secondary)" }}>Certificate ID</span>
                            <strong>{cert.certificateId}</strong>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span style={{ color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                              <RiCalendarLine /> Issued On
                            </span>
                            <strong>{fmtDate(cert.issueDate)}</strong>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ flex: 1, justifyContent: "center", padding: "0.55rem 0.9rem", fontSize: "0.84rem" }}
                          onClick={() => setPreviewCert(cert)}
                        >
                          <RiEyeLine /> View Certificate
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: "0.55rem 0.9rem", fontSize: "0.84rem" }}
                          onClick={() => setPreviewCert(cert)}
                          title="Choose PDF, PNG, or JPEG format"
                        >
                          <RiDownload2Line /> Download
                        </button>
                        <Link
                          to={`/verify/${cert.certificateId}`}
                          target="_blank"
                          className="btn-ghost"
                          style={{ padding: "0.55rem 0.7rem" }}
                          title="Open Public Verification"
                        >
                          <RiExternalLinkLine />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Locked / In-Progress Courses */}
          {lockedCourses.length > 0 && (
            <div>
              <h2 style={{ fontSize: "1.15rem", fontWeight: 700, margin: "0 0 1rem" }}>
                Locked Certificates — In Progress ({lockedCourses.length})
              </h2>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))",
                  gap: "1.25rem",
                }}
              >
                {lockedCourses.map((course) => (
                  <div
                    key={course.courseKey}
                    className="card"
                    style={{
                      opacity: 0.92,
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.85rem",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span className="badge badge-gray">
                        <RiLockLine /> Locked
                      </span>
                      <span style={{ fontWeight: 700, color: "#a78bfa", fontSize: "0.9rem" }}>
                        {course.progressPercentage}% / 80%
                      </span>
                    </div>

                    <div>
                      <h3 style={{ margin: "0 0 0.25rem", fontSize: "1.08rem", fontWeight: 700 }}>
                        {course.courseName}
                      </h3>
                      <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        Complete 80% of this course to unlock your certificate.{" "}
                        <strong>{course.remainingPercentage}% remaining</strong>.
                      </p>
                    </div>

                    <div className="progress-bar">
                      <div
                        className="progress-fill"
                        style={{ width: `${course.progressPercentage}%` }}
                      />
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                      <span>{course.completedSessions} completed session(s)</span>
                      <span>{course.passedTests} test(s) passed</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <CertificatePreviewModal
        open={Boolean(previewCert)}
        certificate={previewCert}
        onClose={() => setPreviewCert(null)}
      />
    </div>
  );
};

export default Certificates;
