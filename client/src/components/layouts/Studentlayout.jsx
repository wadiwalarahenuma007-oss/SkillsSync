import { useState } from "react";
import { Outlet } from "react-router-dom";
import StudentSidebar from "../common/StudentSidebar";
import NotificationBell from "../common/NotificationBell";
import AiAssistantWidget from "../common/AiAssistantWidget";
import { RiMenuLine } from "react-icons/ri";
import "./Studentlayout.css";


const StudentLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="student-layout">

      {/* Sidebar */}
      <StudentSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Mobile Header */}
      <header className="mobile-header">
        <button
          onClick={() => setSidebarOpen(true)}
          className="mobile-menu-button"
        >
          <RiMenuLine size={26} />
        </button>

        <span className="mobile-logo">
          SkillSync
        </span>

        <div style={{ marginLeft: "auto" }}>
          <NotificationBell />
        </div>
      </header>

      {/* Main Content */}
      <main className="main-content">
        <div className="ss-desktop-utility-bar">
          <NotificationBell />
        </div>
        <div className="student-page-container">
          <Outlet />
        </div>
      </main>

      <AiAssistantWidget workspace="student" />

    </div>
  );
};

export default StudentLayout;
