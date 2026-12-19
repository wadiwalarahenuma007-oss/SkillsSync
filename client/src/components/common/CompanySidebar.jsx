import { useState } from "react";
import { NavLink, Link, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  RiDashboardLine,
  RiAddCircleLine,
  RiBriefcaseLine,
  RiFileUserLine,
  RiStarLine,
  RiUserSearchLine,
  RiCalendarCheckLine,
  RiBuildingLine,
  RiBellLine,
  RiMoonLine,
  RiSunLine,
  RiLogoutBoxLine,
  RiCloseLine,
  RiExchangeLine,
} from "react-icons/ri";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import { apiUrl, resolveAssetUrl } from "../../utils/api";
import LogoDark from "../../assets/Logo-dark.png";
import LogoLight from "../../assets/Logo-light.png";
import LogoutModal from "./LogoutModal";
import SwitchRoleModal from "./SwitchRoleModal";
import "./StudentSidebar.css";

const companyLinks = [
  { to: "/company", end: true, icon: <RiDashboardLine />, label: "Dashboard" },
  { to: "/company/post-job", icon: <RiAddCircleLine />, label: "Post Job" },
  { to: "/company/jobs", icon: <RiBriefcaseLine />, label: "Manage Jobs" },
  { to: "/company/applications", icon: <RiFileUserLine />, label: "Applications" },
  { to: "/company/shortlisted", icon: <RiStarLine />, label: "Shortlisted" },
  { to: "/company/candidates", icon: <RiUserSearchLine />, label: "Find Candidates" },
  { to: "/company/interviews", icon: <RiCalendarCheckLine />, label: "Interviews" },
  { to: "/company/profile", icon: <RiBuildingLine />, label: "Company Profile" },
  { to: "/company/notifications", icon: <RiBellLine />, label: "Notifications", badge: true },
];

const CompanySidebar = ({ isOpen, onClose }) => {
  const { isDark, toggleTheme } = useTheme();
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  const [showLogout, setShowLogout] = useState(false);
  const [showSwitch, setShowSwitch] = useState(false);
  const [showMentorSwitch, setShowMentorSwitch] = useState(false);
  const { unreadCount } = useNotifications();

  const confirmLogout = async () => {
    try {
      await axios.post(apiUrl("/api/auth/logout"), {}, { withCredentials: true });
    } catch {
      // ignore error and clear client state
    } finally {
      localStorage.removeItem("activeRole");
      logout();
      navigate("/");
    }
  };

  const canSwitchToStudent = user?.role === "student" || user?.isMentor === true;
  const canSwitchToMentor = user?.isMentor === true && user?.mentorApplicationStatus === "approved";

  const confirmSwitchToStudent = () => {
    setShowSwitch(false);
    localStorage.setItem("activeRole", "student");
    navigate("/dashboard");
  };

  const confirmSwitchToMentor = () => {
    setShowMentorSwitch(false);
    localStorage.setItem("activeRole", "mentor");
    navigate("/mentor");
  };

  if (loading) return null;

  const avatarUrl = user?.profilePicture ? resolveAssetUrl(user.profilePicture) : null;
  const displayName = user?.companyName || user?.name || "Recruiter";

  return (
    <>
      <LogoutModal
        isOpen={showLogout}
        onCancel={() => setShowLogout(false)}
        onConfirm={confirmLogout}
        userName={displayName}
      />

      {canSwitchToStudent && (
        <SwitchRoleModal
          isOpen={showSwitch}
          currentRole="company"
          targetRole="Student"
          onCancel={() => setShowSwitch(false)}
          onConfirm={confirmSwitchToStudent}
        />
      )}

      {canSwitchToMentor && (
        <SwitchRoleModal
          isOpen={showMentorSwitch}
          currentRole="company"
          targetRole="Mentor"
          onCancel={() => setShowMentorSwitch(false)}
          onConfirm={confirmSwitchToMentor}
        />
      )}

      {isOpen && (
        <div
          onClick={onClose}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 39,
          }}
          className="md-overlay"
        />
      )}

      <aside
        className={`sidebar ${isOpen ? "open" : ""}`}
        style={{
          height: "100vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          position: "fixed",
          left: 0,
          top: 0,
        }}
      >
        <div className="sidebar-header" style={{ padding: "1.25rem 1.25rem 0.75rem" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ paddingLeft: 30, width: 100, height: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Link to="/" className="flex items-center shrink-0">
                <img
                  src={isDark ? LogoLight : LogoDark}
                  alt="SkillSync"
                  className="block w-auto h-24 sm:h-36"
                />
              </Link>
            </div>
            <button onClick={onClose} className="btn-ghost sidebar-close-btn" style={{ padding: "0.25rem" }}>
              <RiCloseLine size={20} />
            </button>
          </div>

          <div style={{ marginTop: "1rem", display: "flex", alignItems: "center", gap: "0.75rem" }}>
            {avatarUrl ? (
              <img src={avatarUrl} alt={displayName} className="avatar" style={{ width: 40, height: 40 }} />
            ) : (
              <div className="avatar" style={{ width: 40, height: 40, fontSize: "1rem" }}>
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <p
                style={{
                  margin: 0,
                  fontWeight: 600,
                  fontSize: "0.875rem",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {displayName}
              </p>
              <div style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}>
                <span className="badge badge-cyan" style={{ fontSize: "0.7rem", padding: "0.1rem 0.5rem" }}>
                  company
                </span>
              </div>
            </div>
          </div>
        </div>

        <nav style={{ flex: 1, padding: "0.75rem", overflowY: "auto" }}>
          {companyLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
              onClick={onClose}
              style={{ marginBottom: "0.15rem" }}
            >
              <span style={{ fontSize: "1.1rem" }}>{link.icon}</span>
              <span style={{ flex: 1 }}>{link.label}</span>
              {link.badge && unreadCount > 0 && (
                <span
                  style={{
                    minWidth: 18,
                    height: 18,
                    borderRadius: "9999px",
                    background: "#7c3aed",
                    color: "#fff",
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "0 4px",
                  }}
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom" style={{ padding: "0.75rem" }}>
          {canSwitchToStudent && (
            <button
              className="nav-link"
              style={{ width: "100%", marginBottom: "0.25rem", color: "#a78bfa" }}
              onClick={() => {
                onClose();
                setShowSwitch(true);
              }}
            >
              <span style={{ fontSize: "1.1rem" }}><RiExchangeLine /></span>
              <span style={{ flex: 1 }}>Switch to Student</span>
            </button>
          )}
          {canSwitchToMentor && (
            <button
              className="nav-link"
              style={{ width: "100%", marginBottom: "0.25rem", color: "#22d3ee" }}
              onClick={() => {
                onClose();
                setShowMentorSwitch(true);
              }}
            >
              <span style={{ fontSize: "1.1rem" }}><RiExchangeLine /></span>
              <span style={{ flex: 1 }}>Switch to Mentor</span>
            </button>
          )}

          <button
            onClick={toggleTheme}
            className="nav-link"
            style={{ width: "100%", marginBottom: "0.25rem" }}
          >
            {isDark ? <RiSunLine size={18} /> : <RiMoonLine size={18} />}
            {isDark ? "Light Mode" : "Dark Mode"}
          </button>

          <button
            onClick={() => setShowLogout(true)}
            className="nav-link"
            style={{ width: "100%", color: "#f87171" }}
          >
            <RiLogoutBoxLine size={18} />
            Logout
          </button>
        </div>
      </aside>
    </>
  );
};

export default CompanySidebar;
