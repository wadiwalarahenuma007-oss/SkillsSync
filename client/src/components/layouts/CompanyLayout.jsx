import { useState } from "react";
import { Outlet } from "react-router-dom";
import { RiMenuLine } from "react-icons/ri";
import CompanySidebar from "../common/CompanySidebar";
import NotificationBell from "../common/NotificationBell";
import AiAssistantWidget from "../common/AiAssistantWidget";
import "./Studentlayout.css";

const CompanyLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="student-layout">
      <CompanySidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <header className="mobile-header">
        <button
          onClick={() => setSidebarOpen(true)}
          className="mobile-menu-button"
          aria-label="Open menu"
        >
          <RiMenuLine size={26} />
        </button>
        <span className="mobile-logo">SkillSync Recruiter</span>
        <div style={{ marginLeft: "auto" }}>
          <NotificationBell />
        </div>
      </header>

      <main className="main-content">
        <div className="ss-desktop-utility-bar">
          <NotificationBell />
        </div>
        <div className="student-page-container">
          <Outlet />
        </div>
      </main>

      <AiAssistantWidget workspace="company" />
    </div>
  );
};

export default CompanyLayout;
