import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  RiCompass3Line,
  RiShieldKeyholeLine,
  RiErrorWarningLine,
  RiWifiOffLine,
  RiToolsLine,
  RiHome4Line,
  RiArrowLeftLine,
  RiRefreshLine,
} from "react-icons/ri";
import logo from "../../assets/Logo.png";
import { useAuth } from "../../context/AuthContext";
import { getDefaultDashboardPath } from "../../utils/authHelpers";
import { apiUrl } from "../../utils/api";
import "./ErrorPages.css";

function SkillSyncErrorView({
  code,
  title,
  message,
  icon,
  tone = "primary",
  showRetry = false,
  onRetry,
  showBack = true,
  primaryLabel,
  primaryTo,
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [retrying, setRetrying] = useState(false);

  const fallbackHome = user ? getDefaultDashboardPath(user) : "/";
  const resolvedHome = primaryTo || fallbackHome;
  const resolvedHomeLabel = primaryLabel || (user ? "Go to Dashboard" : "Go Home");

  const handleRetryClick = async () => {
    if (typeof onRetry === "function") {
      setRetrying(true);
      try {
        await onRetry();
      } finally {
        setRetrying(false);
      }
      return;
    }
    window.location.reload();
  };

  return (
    <main className="ss-error-shell" role="main">
      <div className="ss-error-glow" aria-hidden="true" />
      <section className="ss-error-card" aria-labelledby="ss-error-heading">
        <Link to="/" className="ss-error-brand">
          <img src={logo} alt="SkillSync logo" />
          <span>
            <i>Skill</i>
            <span className="text-transparent bg-linear-to-r from-blue-600 to-purple-600 bg-clip-text">
              <i>Sync</i>
            </span>
          </span>
        </Link>

        <div className={`ss-error-icon-wrap tone-${tone}`} aria-hidden="true">
          {icon}
        </div>

        <span className="ss-error-code">{code}</span>
        <h1 id="ss-error-heading" className="ss-error-title">
          {title}
        </h1>
        <p className="ss-error-message">{message}</p>

        <div className="ss-error-actions">
          {showRetry && (
            <button
              type="button"
              className="ss-error-btn primary"
              onClick={handleRetryClick}
              disabled={retrying}
            >
              <RiRefreshLine />
              {retrying ? "Checking..." : "Try Again"}
            </button>
          )}

          <Link
            to={resolvedHome}
            className={`ss-error-btn ${showRetry ? "secondary" : "primary"}`}
          >
            <RiHome4Line />
            {resolvedHomeLabel}
          </Link>

          {showBack && (
            <button
              type="button"
              className="ss-error-btn secondary"
              onClick={() => navigate(-1)}
            >
              <RiArrowLeftLine />
              Go Back
            </button>
          )}
        </div>
      </section>
    </main>
  );
}

export function NotFoundPage() {
  return (
    <SkillSyncErrorView
      code="404 • Page Not Found"
      title="We couldn't find that page"
      message="The SkillSync link you followed may have moved, expired, or never existed. Check the web address or head back to your workspace."
      icon={<RiCompass3Line />}
      tone="primary"
      showBack
    />
  );
}

export function ForbiddenPage() {
  return (
    <SkillSyncErrorView
      code="403 • Access Denied"
      title="You don't have permission to view this page"
      message="This SkillSync workspace area is restricted to a different account role or requires explicit authorization."
      icon={<RiShieldKeyholeLine />}
      tone="danger"
      showBack
    />
  );
}

export function ServerErrorPage({ onRetry }) {
  return (
    <SkillSyncErrorView
      code="500 • Internal Server Error"
      title="Something went wrong on our side"
      message="SkillSync ran into an unexpected error while loading this screen. No personal data was exposed—please try again or return home."
      icon={<RiErrorWarningLine />}
      tone="danger"
      showRetry
      onRetry={onRetry}
      showBack
    />
  );
}

export function NetworkErrorPage() {
  const navigate = useNavigate();

  const handleCheckConnection = async () => {
    try {
      await axios.get(apiUrl("/api/public/stats"), { timeout: 6000 });
      navigate(-1);
    } catch {
      // Remain on NetworkErrorPage if still unreachable
    }
  };

  return (
    <SkillSyncErrorView
      code="Network Error • Connection Problem"
      title="Unable to reach SkillSync servers"
      message="Your internet connection appears interrupted or our API is temporarily unreachable. Verify your connection and try again."
      icon={<RiWifiOffLine />}
      tone="warning"
      showRetry
      onRetry={handleCheckConnection}
      showBack
    />
  );
}

export function MaintenancePage() {
  const navigate = useNavigate();

  const handleCheckStatus = async () => {
    try {
      const res = await axios.get(apiUrl("/api/public/stats"), { timeout: 6000 });
      if (res.status < 500) {
        navigate("/");
      }
    } catch {
      // Remain on MaintenancePage while 503 / unavailable
    }
  };

  return (
    <SkillSyncErrorView
      code="Maintenance • Temporarily Unavailable"
      title="SkillSync is undergoing scheduled maintenance"
      message="We are applying updates to keep your learning and placement tools running smoothly. Please check back in a few moments."
      icon={<RiToolsLine />}
      tone="info"
      showRetry
      onRetry={handleCheckStatus}
      showBack
    />
  );
}

export default SkillSyncErrorView;
