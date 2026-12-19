export const OAUTH_ERROR_MESSAGES = {
  cancelled: "Google sign-in was cancelled. You can try again or use your email and password.",
  not_configured: "Google Sign-In is not configured on this server yet. Please sign in with email and password.",
  admin_blocked: "Admin accounts must sign in with email and password for security.",
  account_disabled: "Your account has been deactivated. Please contact SkillSync support.",
  mentor_pending: "Your mentor application is still under review by admin.",
  mentor_rejected: "Your mentor application was rejected by admin.",
  unverified_email: "Your Google email address is not verified.",
  google_mismatch: "This email is already linked to a different Google account.",
  invalid_state: "Your sign-in request expired or could not be verified. Please try again.",
  oauth_failed: "Google authentication failed. Please try again.",
  github_cancelled: "GitHub sign-in was cancelled. You can try again or use your email and password.",
  github_not_configured: "GitHub Sign-In is not configured on this server yet. Please sign in with email and password.",
  github_unverified_email: "Your GitHub email address is not verified. Please verify your primary email on GitHub before signing in.",
  github_no_email: "GitHub did not provide an email address. Please ensure a verified email is added to your GitHub account.",
  github_mismatch: "This email is already linked to a different GitHub account.",
  github_conflict: "This GitHub account conflicts with an existing SkillSync account.",
  github_oauth_failed: "GitHub authentication failed. Please try again.",
};

export function resolveLoginAction(user) {
  if (!user) return "dashboard";
  if (user.role === "admin") return "admin";

  const canStudent = user.role === "student" || user.isMentor === true;
  const canMentor = user.isMentor === true && user.mentorApplicationStatus === "approved";
  const canCompany = user.role === "company" || user.isCompany === true;
  const roleCount = [canStudent, canMentor, canCompany].filter(Boolean).length;

  if (roleCount > 1) return "choose";
  if (canCompany) return "company";
  if (canMentor) return "mentor";
  return "dashboard";
}

export function getDefaultDashboardPath(user) {
  if (!user) return "/login";
  if (user.role === "admin") return "/admin";

  const activeRole = typeof window !== "undefined" ? localStorage.getItem("activeRole") : null;
  if (activeRole === "company" && (user.role === "company" || user.isCompany)) return "/company";
  if (activeRole === "mentor" && user.isMentor && user.mentorApplicationStatus === "approved") return "/mentor";
  if (activeRole === "student" && (user.role === "student" || user.isMentor || user.isCompany)) return "/dashboard";

  if (user.role === "company" || (user.isCompany && user.role !== "student" && !user.isMentor)) return "/company";
  if (user.role === "mentor" && user.isMentor && user.mentorApplicationStatus === "approved") return "/mentor";
  return "/dashboard";
}
