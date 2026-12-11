import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import SkillSyncLogo from "../../assets/Logo.png";

const formatIssueDate = (isoOrDate) => {
  if (!isoOrDate) return "";
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getCourseBadgeSymbol = (courseName = "", category = "") => {
  const txt = `${courseName} ${category}`.toLowerCase();
  if (txt.includes("design") || txt.includes("ui") || txt.includes("ux") || txt.includes("figma")) {
    return "✦";
  }
  if (txt.includes("data") || txt.includes("python") || txt.includes("machine") || txt.includes("ai")) {
    return "◈";
  }
  if (txt.includes("market") || txt.includes("business") || txt.includes("lead")) {
    return "▲";
  }
  return "</>";
};

const getVerifyDisplayText = (verificationUrl = "") => {
  try {
    const u = new URL(verificationUrl);
    return `${u.host}/verify`;
  } catch {
    return "skillsync.in/verify";
  }
};

/**
 * Exact visual implementation of the uploaded SkillSync Certificate of Completion reference.
 * Fixed 1000x680 coordinate canvas using pure hex/rgba styles for crisp PDF/PNG/JPEG exports.
 * Replaces only the logo mark with the project's actual Logo.png asset.
 */
const CertificateTemplate = React.forwardRef(({ certificate }, ref) => {
  const [qrDataUrl, setQrDataUrl] = useState("");

  const certId = certificate?.certificateId || "SS-2026-000001";
  const studentName = certificate?.studentName || "Student Name";
  const courseName = certificate?.courseName || "Course Name";
  const instructorName = certificate?.instructorName || "SkillSync Instructor";
  const instructorDesignation = certificate?.instructorDesignation || "Course Instructor";
  const issueDateFormatted = formatIssueDate(certificate?.issueDate || new Date());

  const qrTargetUrl =
    certificate?.qrPayload ||
    certificate?.verificationUrl ||
    `${typeof window !== "undefined" ? window.location.origin : "https://skillsync.in"}/verify/${certId}`;

  const verifyLabelUrl = getVerifyDisplayText(qrTargetUrl);
  const courseGlyph = getCourseBadgeSymbol(courseName, certificate?.courseCategory);
  const sigFirstName = instructorName.split(" ")[0] || instructorName;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrTargetUrl, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#111827",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [qrTargetUrl]);

  const studentFontSize =
    studentName.length > 30 ? 25 : studentName.length > 22 ? 28 : 32;

  return (
    <div
      ref={ref}
      style={{
        width: 1000,
        height: 680,
        position: "relative",
        overflow: "hidden",
        backgroundColor: "#ffffff",
        borderRadius: 20,
        border: "1.5px solid #e4dcf8",
        boxSizing: "border-box",
        fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif",
        color: "#171b3c",
        userSelect: "none",
      }}
    >
      {/* Background Decorative Corner Waves & Subtle Side Laurels */}
      <svg
        viewBox="0 0 1000 680"
        width="1000"
        height="680"
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          zIndex: 1,
        }}
      >
        <defs>
          <linearGradient id="ssWaveTop1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.92" />
            <stop offset="65%" stopColor="#a855f7" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#ddd6fe" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="ssWaveTop2" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ede9fe" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id="ssWaveBot1" x1="100%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.92" />
            <stop offset="65%" stopColor="#a855f7" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#ddd6fe" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="ssWaveBot2" x1="100%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ede9fe" stopOpacity="0.18" />
          </linearGradient>
        </defs>

        {/* Top-left organic corner waves */}
        <path
          d="M0,0 L265,0 C205,40 165,70 115,105 C62,142 35,172 0,205 Z"
          fill="url(#ssWaveTop2)"
        />
        <path
          d="M0,0 L215,0 C165,42 128,62 84,82 C42,100 18,125 0,152 Z"
          fill="url(#ssWaveTop1)"
        />

        {/* Bottom-right organic corner waves */}
        <path
          d="M1000,680 L710,680 C772,642 820,618 875,585 C932,550 968,510 1000,455 Z"
          fill="url(#ssWaveBot2)"
        />
        <path
          d="M1000,680 L765,680 C820,652 868,632 916,596 C958,564 982,532 1000,492 Z"
          fill="url(#ssWaveBot1)"
        />

        {/* Subtle inner rounded border */}
        <rect
          x="14"
          y="14"
          width="972"
          height="652"
          rx="14"
          fill="none"
          stroke="rgba(139, 92, 246, 0.16)"
          strokeWidth="1.2"
        />

        {/* Faint Left Background Laurel Branch */}
        <g transform="translate(46, 200)" fill="#a78bfa" opacity="0.16">
          <path d="M58,280 C24,210 16,120 42,24" fill="none" stroke="#a78bfa" strokeWidth="3" strokeLinecap="round" />
          {[
            [36, 40, -28], [28, 72, -32], [22, 108, -35], [20, 146, -34], [24, 184, -30], [32, 222, -26], [44, 256, -22],
            [52, 52, 34], [44, 86, 36], [38, 122, 35], [36, 158, 32], [40, 194, 28], [48, 230, 24],
          ].map(([lx, ly, rot], idx) => (
            <ellipse key={idx} cx={lx} cy={ly} rx="14" ry="7" transform={`rotate(${rot} ${lx} ${ly})`} />
          ))}
        </g>

        {/* Faint Right Background Laurel Branch */}
        <g transform="translate(954, 200) scale(-1, 1)" fill="#a78bfa" opacity="0.16">
          <path d="M58,280 C24,210 16,120 42,24" fill="none" stroke="#a78bfa" strokeWidth="3" strokeLinecap="round" />
          {[
            [36, 40, -28], [28, 72, -32], [22, 108, -35], [20, 146, -34], [24, 184, -30], [32, 222, -26], [44, 256, -22],
            [52, 52, 34], [44, 86, 36], [38, 122, 35], [36, 158, 32], [40, 194, 28], [48, 230, 24],
          ].map(([lx, ly, rot], idx) => (
            <ellipse key={idx} cx={lx} cy={ly} rx="14" ry="7" transform={`rotate(${rot} ${lx} ${ly})`} />
          ))}
        </g>
      </svg>

      {/* Top-Right Gold Medal / Seal Badge */}
      <div
        style={{
          position: "absolute",
          top: 34,
          right: 46,
          zIndex: 3,
          width: 112,
          height: 152,
        }}
      >
        <svg viewBox="0 0 112 152" width="112" height="152">
          <defs>
            <linearGradient id="ssGoldRim" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
            <linearGradient id="ssNavyMedal" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#262554" />
              <stop offset="100%" stopColor="#161538" />
            </linearGradient>
          </defs>

          {/* Purple ribbons */}
          <polygon points="34,88 54,88 46,146 31,134 18,144" fill="#7c3aed" />
          <polygon points="58,88 78,88 94,144 81,134 66,146" fill="#6d28d9" />

          {/* Scalloped gold starburst */}
          <g transform="translate(56, 56)">
            {Array.from({ length: 16 }).map((_, i) => (
              <circle
                key={i}
                cx={Math.cos((i * Math.PI) / 8) * 44}
                cy={Math.sin((i * Math.PI) / 8) * 44}
                r="9.5"
                fill="url(#ssGoldRim)"
              />
            ))}
            <circle cx="0" cy="0" r="44" fill="url(#ssGoldRim)" />
            <circle cx="0" cy="0" r="36" fill="url(#ssNavyMedal)" stroke="#fde68a" strokeWidth="2" />
            <circle cx="0" cy="0" r="31" fill="none" stroke="rgba(251, 191, 36, 0.35)" strokeWidth="1" />

            {/* Inner gold wreath arcs */}
            <path d="M-21,8 C-23,-6 -16,-19 -6,-23" fill="none" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M21,8 C23,-6 16,-19 6,-23" fill="none" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
            {[-18, -10, -2, 6].map((y, idx) => (
              <React.Fragment key={idx}>
                <ellipse cx={-21 + idx * 2} cy={y} rx="3.2" ry="1.8" transform={`rotate(-30 ${-21 + idx * 2} ${y})`} fill="#fcd34d" />
                <ellipse cx={21 - idx * 2} cy={y} rx="3.2" ry="1.8" transform={`rotate(30 ${21 - idx * 2} ${y})`} fill="#fcd34d" />
              </React.Fragment>
            ))}

            {/* Gold Graduation Cap */}
            <polygon points="0,-13 18,-5 0,3 -18,-5" fill="#fbbf24" />
            <path d="M-10,-1 L-10,7 C-10,11 10,11 10,7 L10,-1 L0,4 Z" fill="#f59e0b" />
            <line x1="15" y1="-4" x2="15" y2="9" stroke="#fde68a" strokeWidth="1.8" />
            <circle cx="15" cy="10" r="2" fill="#fde68a" />
          </g>
        </svg>
      </div>

      {/* Main Content Foreground */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          height: "100%",
          padding: "28px 64px 26px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {/* TOP BRANDING */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img
              src={SkillSyncLogo}
              alt="SkillSync Logo"
              style={{
                width: 44,
                height: 44,
                objectFit: "contain",
              }}
            />
            <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.5px", lineHeight: 1 }}>
              <span style={{ color: "#171b3c" }}>Skill</span>
              <span style={{ color: "#8b2cf5" }}>Sync</span>
            </div>
          </div>
          <div
            style={{
              marginTop: 4,
              fontSize: 13.5,
              fontWeight: 500,
              color: "#64748b",
              letterSpacing: "0.4px",
            }}
          >
            Learn • Build • Grow
          </div>

          {/* TITLE WITH FLANKING LAURELS */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 18,
              marginTop: 18,
            }}
          >
            {/* Left small purple laurel */}
            <svg viewBox="0 0 40 70" width="34" height="58">
              <path d="M26,64 C12,48 10,24 22,6" fill="none" stroke="#a855f7" strokeWidth="1.8" strokeLinecap="round" />
              {[
                [17, 12, -32], [13, 22, -35], [11, 33, -34], [12, 44, -28], [16, 54, -22],
                [24, 16, 35], [21, 27, 35], [19, 38, 32], [20, 49, 25],
              ].map(([x, y, r], i) => (
                <ellipse key={i} cx={x} cy={y} rx="5.5" ry="2.6" transform={`rotate(${r} ${x} ${y})`} fill="#a855f7" opacity="0.85" />
              ))}
            </svg>

            <h1
              style={{
                margin: 0,
                fontSize: 40,
                fontWeight: 800,
                letterSpacing: "-0.6px",
                lineHeight: 1.1,
              }}
            >
              <span style={{ color: "#171b3c" }}>Certificate of </span>
              <span style={{ color: "#8b2cf5" }}>Completion</span>
            </h1>

            {/* Right small purple laurel */}
            <svg viewBox="0 0 40 70" width="34" height="58" style={{ transform: "scaleX(-1)" }}>
              <path d="M26,64 C12,48 10,24 22,6" fill="none" stroke="#a855f7" strokeWidth="1.8" strokeLinecap="round" />
              {[
                [17, 12, -32], [13, 22, -35], [11, 33, -34], [12, 44, -28], [16, 54, -22],
                [24, 16, 35], [21, 27, 35], [19, 38, 32], [20, 49, 25],
              ].map(([x, y, r], i) => (
                <ellipse key={i} cx={x} cy={y} rx="5.5" ry="2.6" transform={`rotate(${r} ${x} ${y})`} fill="#a855f7" opacity="0.85" />
              ))}
            </svg>
          </div>
        </div>

        {/* MAIN SECTION */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            width: "100%",
            marginTop: 2,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 500, color: "#374151", marginBottom: 10 }}>
            This certifies that
          </div>

          {/* Student Name Pill */}
          <div
            style={{
              backgroundColor: "#ede9fe",
              borderRadius: 9999,
              padding: "11px 56px",
              minWidth: 460,
              maxWidth: 740,
              textAlign: "center",
              boxSizing: "border-box",
            }}
          >
            <span
              style={{
                fontSize: studentFontSize,
                fontWeight: 800,
                color: "#171b3c",
                letterSpacing: "-0.3px",
              }}
            >
              {studentName}
            </span>
          </div>

          <div
            style={{
              fontSize: 16,
              fontWeight: 500,
              color: "#374151",
              marginTop: 12,
              marginBottom: 10,
            }}
          >
            has successfully completed the course
          </div>

          {/* Course Pill */}
          <div
            style={{
              backgroundColor: "#f1eefc",
              borderRadius: 9999,
              padding: "8px 34px 8px 14px",
              display: "inline-flex",
              alignItems: "center",
              gap: 14,
              maxWidth: 720,
            }}
          >
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: "linear-gradient(135deg, #8b5cf6, #7c3aed)",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 15,
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              {courseGlyph}
            </div>
            <div style={{ width: 1, height: 24, backgroundColor: "#cbd5e1" }} />
            <span
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: "#171b3c",
                letterSpacing: "-0.2px",
              }}
            >
              {courseName}
            </span>
          </div>

          <div
            style={{
              fontSize: 14,
              fontWeight: 500,
              color: "#4b5563",
              marginTop: 12,
              textAlign: "center",
            }}
          >
            and has demonstrated the required skills and knowledge to complete this course.
          </div>
        </div>

        {/* DETAILS SECTION */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 92,
            marginTop: 4,
          }}
        >
          {/* Completed On */}
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                border: "1.5px solid #c4b5fd",
                backgroundColor: "#faf8ff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#7c3aed" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 500 }}>Completed on</div>
              <div style={{ fontSize: 16, color: "#171b3c", fontWeight: 700 }}>{issueDateFormatted}</div>
            </div>
          </div>

          {/* Certificate ID */}
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                border: "1.5px solid #c4b5fd",
                backgroundColor: "#faf8ff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#7c3aed" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <circle cx="8" cy="12" r="2.2" />
                <line x1="13" y1="10" x2="19" y2="10" />
                <line x1="13" y1="14" x2="17" y2="14" />
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 500 }}>Certificate ID</div>
              <div style={{ fontSize: 16, color: "#171b3c", fontWeight: 700 }}>{certId}</div>
            </div>
          </div>
        </div>

        {/* BOTTOM SECTION: Instructor Signature | SkillSync Logo | QR Verification */}
        <div
          style={{
            width: "100%",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            paddingTop: 6,
            paddingLeft: 10,
            paddingRight: 20,
            boxSizing: "border-box",
          }}
        >
          {/* Left: Instructor Signature Fallback */}
          <div
            style={{
              width: 220,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontFamily: "'Brush Script MT', 'Segoe Script', 'Snell Roundhand', Georgia, serif",
                fontStyle: "italic",
                fontSize: 28,
                lineHeight: 1.1,
                color: "#1e293b",
                marginBottom: 4,
                letterSpacing: "0.5px",
              }}
            >
              {sigFirstName}
            </div>
            <div
              style={{
                width: 170,
                height: 1.5,
                backgroundColor: "#cbd5e1",
                marginBottom: 6,
              }}
            />
            <div style={{ fontSize: 14, fontWeight: 700, color: "#171b3c" }}>
              {instructorName}
            </div>
            <div style={{ fontSize: 12, color: "#64748b", fontWeight: 500 }}>
              {instructorDesignation}
            </div>
          </div>

          <div style={{ width: 1, height: 52, backgroundColor: "#e2e8f0", marginBottom: 8 }} />

          {/* Center: Actual SkillSync Logo */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginBottom: 14,
            }}
          >
            <img
              src={SkillSyncLogo}
              alt="SkillSync"
              style={{ width: 34, height: 34, objectFit: "contain" }}
            />
            <div style={{ fontSize: 23, fontWeight: 800, letterSpacing: "-0.4px" }}>
              <span style={{ color: "#171b3c" }}>Skill</span>
              <span style={{ color: "#8b2cf5" }}>Sync</span>
            </div>
          </div>

          <div style={{ width: 1, height: 52, backgroundColor: "#e2e8f0", marginBottom: 8 }} />

          {/* Right: QR Code + Verify Certificate */}
          <div
            style={{
              width: 260,
              display: "flex",
              alignItems: "center",
              gap: 14,
              justifyContent: "flex-start",
            }}
          >
            {/* Corner-bracketed QR container */}
            <div
              style={{
                position: "relative",
                width: 78,
                height: 78,
                padding: 6,
                boxSizing: "border-box",
                backgroundColor: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {/* 4 purple corner brackets */}
              <span style={{ position: "absolute", top: 0, left: 0, width: 14, height: 14, borderTop: "2.5px solid #8b2cf5", borderLeft: "2.5px solid #8b2cf5", borderTopLeftRadius: 6 }} />
              <span style={{ position: "absolute", top: 0, right: 0, width: 14, height: 14, borderTop: "2.5px solid #8b2cf5", borderRight: "2.5px solid #8b2cf5", borderTopRightRadius: 6 }} />
              <span style={{ position: "absolute", bottom: 0, left: 0, width: 14, height: 14, borderBottom: "2.5px solid #8b2cf5", borderLeft: "2.5px solid #8b2cf5", borderBottomLeftRadius: 6 }} />
              <span style={{ position: "absolute", bottom: 0, right: 0, width: 14, height: 14, borderBottom: "2.5px solid #8b2cf5", borderRight: "2.5px solid #8b2cf5", borderBottomRightRadius: 6 }} />

              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR ${certId}`}
                  style={{ width: 64, height: 64, display: "block" }}
                />
              ) : (
                <div style={{ width: 64, height: 64, backgroundColor: "#f1f5f9" }} />
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: "#171b3c" }}>
                Verify Certificate
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#8b2cf5",
                }}
              >
                <span>{verifyLabelUrl}</span>
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#8b2cf5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

CertificateTemplate.displayName = "CertificateTemplate";
export default CertificateTemplate;
