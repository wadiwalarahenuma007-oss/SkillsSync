const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Not Authorized",
      });
    }

    const hasDirectRole = roles.includes(req.user.role);
    const hasCompanyDualRole = roles.includes("company") && req.user.isCompany === true;
    const hasMentorDualRole =
      roles.includes("mentor") &&
      req.user.isMentor === true &&
      req.user.mentorApplicationStatus === "approved";

    if (!hasDirectRole && !hasCompanyDualRole && !hasMentorDualRole) {
      return res.status(403).json({
        success: false,
        message: "Access Denied",
      });
    }

    next();
  };
};

/**
 * Enforces that only admin-approved mentors can access mentor-only routes.
 * Covers both dual-role users (role: "student", isMentor: true) and mentor accounts.
 */
const requireApprovedMentor = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Not Authorized",
    });
  }

  const isApproved =
    req.user.isMentor === true &&
    req.user.mentorApplicationStatus === "approved";

  if (!isApproved) {
    return res.status(403).json({
      success: false,
      message:
        "Mentor access denied. Your mentor application must be verified and approved by an admin.",
    });
  }

  next();
};

/**
 * Enforces that only recruiter / company accounts (or dual-role isCompany accounts)
 * can access company recruitment routes.
 */
const requireCompanyAccess = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Not Authorized",
    });
  }

  if (req.user.role !== "company" && req.user.isCompany !== true) {
    return res.status(403).json({
      success: false,
      message: "Company / recruiter access denied.",
    });
  }

  next();
};

module.exports = authorizeRoles;
module.exports.authorizeRoles = authorizeRoles;
module.exports.requireApprovedMentor = requireApprovedMentor;
module.exports.requireCompanyAccess = requireCompanyAccess;
