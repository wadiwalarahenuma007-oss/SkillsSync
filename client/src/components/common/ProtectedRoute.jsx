import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { ForbiddenPage } from "../../pages/errors/ErrorPages";

const ProtectedRoute = ({ allowedRoles }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--page-bg, #0a0a0f)",
          color: "var(--text-primary, #ffffff)",
        }}
      >
        Loading...
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  const activeRole = localStorage.getItem("activeRole"); // "student" | "mentor" | "company" | null

  // ── Admin ──────────────────────────────────────────────────────
  if (allowedRoles?.includes("admin")) {
    return user.role === "admin" ? <Outlet /> : <ForbiddenPage />;
  }

  // ── Company / Recruiter routes ─────────────────────────────────
  if (allowedRoles?.includes("company")) {
    const canAccessCompany =
      user.role === "company" ||
      (user.isCompany === true && (!activeRole || activeRole === "company"));
    return canAccessCompany ? <Outlet /> : <ForbiddenPage />;
  }

  // ── Mentor routes ──────────────────────────────────────────────
  if (allowedRoles?.includes("mentor")) {
    const canAccessMentor =
      user.isMentor === true &&
      user.mentorApplicationStatus === "approved" &&
      (activeRole === "mentor" || (!activeRole && user.role === "mentor"));
    return canAccessMentor ? <Outlet /> : <ForbiddenPage />;
  }

  // ── Student routes ─────────────────────────────────────────────
  if (allowedRoles?.includes("student")) {
    const isPureStudent = user.role === "student" && !user.isMentor && !user.isCompany;
    const isDualRoleChoseStudent =
      (user.isMentor === true || user.isCompany === true) &&
      (activeRole === "student" || (!activeRole && user.role === "student" && !user.isMentor));
    return isPureStudent || isDualRoleChoseStudent ? <Outlet /> : <ForbiddenPage />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
