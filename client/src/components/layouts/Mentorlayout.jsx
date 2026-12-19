import { useState } from "react";
import { Outlet } from "react-router-dom";
import { RiMenuLine } from "react-icons/ri";
import MentorSidebar from "../common/MentorSidebar";
import NotificationBell from "../common/NotificationBell";
import AiAssistantWidget from "../common/AiAssistantWidget";
import "./MentorLayout.css";

const MentorLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="mentor-layout">
      <MentorSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <header className="mentor-mobile-header">
        <button
          className="mobile-menu-btn"
          onClick={() => setSidebarOpen(true)}
        >
          <RiMenuLine size={26} />
        </button>

        <span className="mobile-logo">SkillSync</span>

        <div style={{ marginLeft: "auto" }}>
          <NotificationBell />
        </div>
      </header>

      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="mentor-main-content">
        <div className="ss-desktop-utility-bar">
          <NotificationBell />
        </div>
        <div className="mentor-page-container">
          <Outlet />
        </div>
      </main>

      <AiAssistantWidget workspace="mentor" />
    </div>
  );
};

export default MentorLayout;
