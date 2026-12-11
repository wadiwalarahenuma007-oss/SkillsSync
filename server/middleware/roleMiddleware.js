const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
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

module.exports = authorizeRoles;
module.exports.authorizeRoles = authorizeRoles;
module.exports.requireApprovedMentor = requireApprovedMentor;
