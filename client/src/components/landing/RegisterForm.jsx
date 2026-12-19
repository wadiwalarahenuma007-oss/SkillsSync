import { useState, useEffect } from "react";
// api
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from "../../context/AuthContext";
import Popup from "../common/Popup";
import {
  FiUser,
  FiMail,
  FiLock,
  FiEye,
  FiEyeOff,
  FiBookOpen,
  FiGithub,
  FiBriefcase,
  FiPhone,
  FiGlobe,
  FiX,
} from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import logo from "../../assets/Logo.png";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { apiUrl } from "../../utils/api";
import { OAUTH_ERROR_MESSAGES } from "../../utils/authHelpers";

const GithubLogo = ({ className = "w-5 h-5" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
    />
  </svg>
);

const CreateAccountForm = () => {
  const skillOptions = [
    "Web Development",
    "Frontend Development",
    "Backend Development",
    "Full Stack Development",
    "React.js",
    "Node.js",
    "JavaScript",
    "TypeScript",
    "Python",
    "Java",
    "C++",
    "PHP",
    "Flutter",
    "Android Development",
    "iOS Development",
    "UI/UX Design",
    "Figma",
    "Graphic Design",
    "Photography",
    "Videography",
    "Video Editing",
    "Photo Editing",
    "Content Writing",
    "Copywriting",
    "Blogging",
    "Data Science",
    "Machine Learning",
    "Artificial Intelligence",
    "Cyber Security",
    "Cloud Computing",
    "DevOps",
    "SQL",
    "MongoDB",
    "Mathematics",
    "Presentation Skills",
    "Marketing",
    "Digital Marketing",
    "SEO",
    "Social Media Marketing",
    "Sales",
    "Entrepreneurship",
    "Finance",
    "Accounting",
    "Leadership",
    "Communication",
    "Time Management",
    "Teamwork",
    "Problem Solving",
  ];
  const [role, setRole] = useState("student");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [popupMessage, setPopupMessage] = useState("");
  const [popupType, setPopupType] = useState("success");
  // update data using useState
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [qualification, setQualification] = useState("");
  const [experience, setExperience] = useState("");
  const [skills, setSkills] = useState("");
  const [bio, setBio] = useState("");

  // const [primarySkill, setPrimarySkill] = useState("");
  const [loading, setLoading] = useState(false);

  const [popupOpen, setPopupOpen] = useState(false);
  const [redirectPath, setRedirectPath] = useState("");

  // OAuth complete-signup modal state (for Google / GitHub company or mentor role onboarding)
  const [oauthSignupOpen, setOauthSignupOpen] = useState(false);
  const [oauthProvider, setOauthProvider] = useState("google");
  const [oauthPendingEmail, setOauthPendingEmail] = useState("");
  const [oauthSubmitting, setOauthSubmitting] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { setUser } = useAuth();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const oauthError = params.get("oauth_error");
    const googleAction = params.get("google_action");
    const githubAction = params.get("github_action");
    const requestedRole = params.get("role");

    if (oauthError) {
      const warningCodes = ["cancelled", "github_cancelled", "not_configured", "github_not_configured"];
      setPopupMessage(OAUTH_ERROR_MESSAGES[oauthError] || OAUTH_ERROR_MESSAGES.oauth_failed);
      setPopupType(warningCodes.includes(oauthError) ? "warning" : "error");
      setRedirectPath("");
      setPopupOpen(true);
      navigate("/register", { replace: true });
      return;
    }

    if (googleAction === "complete_signup" || githubAction === "complete_signup") {
      const activeProvider = githubAction === "complete_signup" ? "github" : "google";
      const providerLabel = activeProvider === "github" ? "GitHub" : "Google";
      setOauthProvider(activeProvider);
      if (requestedRole === "company" || requestedRole === "mentor" || requestedRole === "student") {
        setRole(requestedRole);
      }
      axios
        .get(apiUrl(`/api/auth/${activeProvider}/pending`), { withCredentials: true })
        .then((res) => {
          const p = res.data?.pending;
          if (p) {
            setOauthPendingEmail(p.email || "");
            if (p.name && !name) setName(p.name);
            if (p.role === "company" || p.role === "mentor" || p.role === "student") setRole(p.role);
            setOauthSignupOpen(true);
          }
        })
        .catch(() => {
          toast.error(`${providerLabel} registration session expired. Please try again.`);
        });
      navigate("/register", { replace: true });
    }
  }, [location.search]);

  const handleCompleteOauthSignup = async (e) => {
    e.preventDefault();
    const providerLabel = oauthProvider === "github" ? "GitHub" : "Google";
    if (role === "company" && !companyName.trim()) {
      toast.error("Please enter your company name");
      return;
    }
    try {
      setOauthSubmitting(true);
      const { data } = await axios.post(
        apiUrl(`/api/auth/${oauthProvider}/complete`),
        {
          role,
          name,
          phone,
          companyName,
          companyWebsite,
          qualification,
          experience,
          skills,
          bio,
        },
        { withCredentials: true }
      );
      setOauthSignupOpen(false);
      if (role === "mentor" || data.mentorPending) {
        setPopupMessage(`Mentor application submitted via ${providerLabel}! Waiting for admin approval.`);
        setPopupType("success");
        setRedirectPath("/login");
        setPopupOpen(true);
        return;
      }
      if (data.user) setUser(data.user);
      if (role === "company") {
        localStorage.setItem("activeRole", "company");
        setPopupMessage(`Company account created successfully via ${providerLabel}!`);
        setPopupType("success");
        setRedirectPath("/company");
      } else {
        localStorage.removeItem("activeRole");
        setPopupMessage(`Account created successfully via ${providerLabel}!`);
        setPopupType("success");
        setRedirectPath("/dashboard");
      }
      setPopupOpen(true);
    } catch (error) {
      toast.error(error.response?.data?.message || `Could not complete ${providerLabel} registration.`);
    } finally {
      setOauthSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (role === "company" && !companyName.trim()) {
      toast.error("Please enter your company name");
      return;
    }

    try {
      setLoading(true);
      const { data } = await axios.post(
        apiUrl("/api/auth/register"),
        {
          name,
          email,
          password,
          role,
          phone,
          companyName,
          companyWebsite,
          qualification,
          experience,
          skills,
          bio,
        },
        { withCredentials: true }
      );

      // ── Mentor application submitted — needs admin approval ──
      if (role === "mentor" || data.mentorPending) {
        setPopupMessage("Application submitted! Waiting for admin approval.");
        setPopupType("success");
        setRedirectPath("/login");
        setPopupOpen(true);
        return;
      }

      // ── Company registered successfully ──
      if (role === "company") {
        setUser(data.user);
        localStorage.setItem("activeRole", "company");
        setPopupMessage("Company account created successfully!");
        setPopupType("success");
        setRedirectPath("/company");
        setPopupOpen(true);
        return;
      }

      // ── Student registered successfully ──
      setUser(data.user);
      localStorage.removeItem("activeRole"); // clear any stale role from previous session
      setPopupMessage("Account created successfully!");
      setPopupType("success");
      setRedirectPath("/dashboard");
      setPopupOpen(true);

    } catch (error) {
      toast.error(error.response?.data?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>

      <div className="max-w-md w-108 text-slate-900 dark:text-white ">
        <Link to="/" className="text-sm">
          ← Back to Home
        </Link>
        <span className="flex items-center justify-center mr-0">
          <img
            src={logo}
            alt="logo"
            className="object-cover ml-0 -mr-1 rounded-lg w-14 h-14"
          />

          <span className="text-2xl font-bold">
            <i>Skill</i>
            <span className="font-bold text-transparent bg-linear-to-r from-blue-600 to-purple-600 bg-clip-text">
              <i>Sync</i>
            </span>
          </span>
        </span>

        <h1 className="mt-2 text-2xl font-bold text-center">
          Create Your Account
        </h1>

        <p className="mt-1 mb-5 text-sm text-center text-gray-500 dark:text-slate-400">
          Start your learning journey
        </p>

        <div className="grid grid-cols-3 gap-2.5 mb-5">

          <button type="button"
            onClick={() => setRole("student")}
            className={`rounded-xl border p-3 text-sm font-semibold transition
            ${role === "student"
                ? "border-violet-500 bg-violet-600/20 text-violet-400"
                : "border-slate-300 dark:border-slate-600 hover:border-violet-500"
              }`}
          >
            👨‍🎓 Student
          </button>

          <button type="button"
            onClick={() => setRole("mentor")}
            className={`rounded-xl border p-3 text-sm font-semibold transition
            ${role === "mentor"
                ? "border-cyan-500 bg-cyan-600/20 text-cyan-400"
                : "border-slate-300 dark:border-slate-600 hover:border-cyan-500"
              }`}
          >
            👨‍🏫 Mentor
          </button>

          <button type="button"
            onClick={() => setRole("company")}
            className={`rounded-xl border p-3 text-sm font-semibold transition
            ${role === "company"
                ? "border-indigo-500 bg-indigo-600/20 text-indigo-400"
                : "border-slate-300 dark:border-slate-600 hover:border-indigo-500"
              }`}
          >
            🏢 Company
          </button>

        </div>
        <form className="space-y-3" onSubmit={handleSubmit}>
          <div>
            <label className="block mb-1 text-sm font-medium">
              Full Name
            </label>

            <div className="relative">

              <FiUser className="absolute text-base text-gray-400 -translate-y-1/2 left-4 top-1/2" />

              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full border border-slate-300 dark:border-slate-600 rounded-lg py-2.5 pl-11 pr-4 text-sm outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-gray-400 focus:ring-2 focus:ring-[#0D6EFD]"
              />

            </div>
          </div>
          <div>
            <label className="block mb-1 text-sm font-medium">
              Email Address
            </label>

            <div className="relative">

              <FiMail className="absolute text-base text-gray-400 -translate-y-1/2 left-4 top-1/2" />

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                className="w-full border border-slate-300 dark:border-slate-600 rounded-lg py-2.5 pl-11 pr-4 text-sm outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-gray-400 focus:ring-2 focus:ring-[#0D6EFD]"
              />

            </div>
          </div>
          {role === "company" && (
            <div className="space-y-3 pt-1">
              <div>
                <label className="block mb-1 text-sm font-medium">
                  Company Name
                </label>
                <div className="relative">
                  <FiBriefcase className="absolute text-base text-gray-400 -translate-y-1/2 left-4 top-1/2" />
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Enter company name"
                    className="w-full border border-slate-300 dark:border-slate-600 rounded-lg py-2.5 pl-11 pr-4 text-sm outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-gray-400 focus:ring-2 focus:ring-[#0D6EFD]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 text-sm font-medium">
                    Phone Number
                  </label>
                  <div className="relative">
                    <FiPhone className="absolute text-base text-gray-400 -translate-y-1/2 left-4 top-1/2" />
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Contact phone"
                      className="w-full border border-slate-300 dark:border-slate-600 rounded-lg py-2.5 pl-11 pr-3 text-sm outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-gray-400 focus:ring-2 focus:ring-[#0D6EFD]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block mb-1 text-sm font-medium">
                    Website (Optional)
                  </label>
                  <div className="relative">
                    <FiGlobe className="absolute text-base text-gray-400 -translate-y-1/2 left-4 top-1/2" />
                    <input
                      type="text"
                      value={companyWebsite}
                      onChange={(e) => setCompanyWebsite(e.target.value)}
                      placeholder="https://example.com"
                      className="w-full border border-slate-300 dark:border-slate-600 rounded-lg py-2.5 pl-11 pr-3 text-sm outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-gray-400 focus:ring-2 focus:ring-[#0D6EFD]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {role === "mentor" && (
            <div className="mt-6 space-y-4">

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block mb-2 font-medium">
                    Qualification
                  </label>
                  <input
                    type="text"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    placeholder="BCA, MCA, B.Tech..."
                    className="w-full p-3 border border-slate-600 rounded-xl bg-slate-800 text-white outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block mb-2 font-medium">
                    Experience
                  </label>
                  <input
                    type="text"
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    placeholder="2 Years"
                    className="w-full p-3 border border-slate-600 rounded-xl bg-slate-800 text-white outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-2 font-medium">
                  Skills
                </label>
                <input
                  type="text"
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  placeholder="React, Node.js, UI Design"
                  className="w-full p-3 border border-slate-600 rounded-xl bg-slate-800 text-white outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="block mb-2 font-medium">
                  Bio
                </label>
                <textarea
                  rows="4"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell students about yourself..."
                  className="w-full p-3 border border-slate-600 rounded-xl bg-slate-800 text-white outline-none resize-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

            </div>
          )}
          <div>

            <label className="block mb-1 text-sm font-medium">
              Password
            </label>

            <div className="relative">
              <FiLock className="absolute text-base text-gray-400 -translate-y-1/2 left-4 top-1/2" />

              <input
                type={showPassword ? "text" : "password"}
                placeholder="Create a password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-slate-300 dark:border-slate-600 rounded-lg py-2.5 pl-11 pr-11 text-sm outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-gray-400 focus:ring-2 focus:ring-[#0D6EFD]"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute text-gray-500 -translate-y-1/2 dark:text-gray-400 right-4 top-1/2"
              >
                {showPassword ? <FiEyeOff /> : <FiEye />}
              </button>

            </div>
          </div>

          <div>

            <label className="block mb-1 text-sm font-medium">
              Confirm Password
            </label>

            <div className="relative">

              <FiLock className="absolute text-base text-gray-400 -translate-y-1/2 left-4 top-1/2" />

              <input
                type={showConfirmPassword ? "text" : "password"}
                placeholder="Confirm your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full border border-slate-300 dark:border-slate-600 rounded-lg py-2.5 pl-11 pr-11 text-sm outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-gray-400 focus:ring-2 focus:ring-[#0D6EFD]"
              />

              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute text-gray-500 -translate-y-1/2 dark:text-gray-400 right-4 top-1/2"
              >
                {showConfirmPassword ? <FiEyeOff /> : <FiEye />}
              </button>

            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full p-3 mt-3 font-semibold text-white duration-300 rounded-xl bg-linear-to-r from-blue-600 to-purple-600 hover:scale-105">
            {loading
              ? "Creating Account..."
              : role === "student"
                ? "🚀 Create Student Account"
                : role === "company"
                  ? "🚀 Create Company Account"
                  : "🚀 Create Mentor Account"}
          </button>

        </form>

        <div className="flex items-center my-4">

          <div className="flex-1 border-t border-gray-300 dark:border-slate-600"></div>

          <span className="mx-4 text-sm text-gray-500 dark:text-slate-400">
            OR
          </span>

          <div className="flex-1 border-t border-gray-300 dark:border-slate-600"></div>

        </div>


        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

          <button
            type="button"
            onClick={() => {
              window.location.href = apiUrl(
                `/api/auth/google?mode=register&role=${encodeURIComponent(role)}&origin=${encodeURIComponent(window.location.origin)}`
              );
            }}
            className="border cursor-pointer border-slate-300 dark:border-slate-600 rounded-lg py-2.5 px-3 flex items-center justify-center gap-2 text-sm hover:text-white hover:bg-[#0D6EFD] transition"
          >

            <FcGoogle className="text-lg shrink-0" />

            Continue with Google

          </button>

          <button
            type="button"
            onClick={() => {
              window.location.href = apiUrl(
                `/api/auth/github?mode=register&role=${encodeURIComponent(role)}&origin=${encodeURIComponent(window.location.origin)}`
              );
            }}
            className="border cursor-pointer border-slate-300 dark:border-slate-600 rounded-lg py-2.5 px-3 flex items-center justify-center gap-2 text-sm hover:bg-[#0D6EFD] hover:text-white transition"
            data-testid="github-register-btn"
          >

            <GithubLogo className="w-5 h-5 shrink-0" />

            Continue with GitHub

          </button>

        </div>

        <p className="mt-4 text-sm text-center text-gray-600 dark:text-slate-400">

          Already have an account?{" "}

          <Link
            to="/login"
            className="font-semibold text-violet-600 dark:text-violet-400 hover:underline"
          >
            Sign In
          </Link>

        </p>

      </div>

      {/* ── OAuth Signup Completion Modal (Google / GitHub Mentor & Company onboarding) ── */}
      {oauthSignupOpen && (
        <div
          style={{
            position: "fixed", inset: 0, zIndex: 10001,
            background: "rgba(0,0,0,0.68)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: "1rem",
          }}
          onClick={() => setOauthSignupOpen(false)}
        >
          <div
            style={{
              background: "var(--card-bg, #0f172a)",
              border: "1px solid var(--border-color, rgba(255,255,255,0.12))",
              borderRadius: 20,
              padding: "1.75rem",
              width: "100%",
              maxWidth: 480,
              maxHeight: "90vh",
              overflowY: "auto",
              color: "var(--text-primary, #f8fafc)",
              boxShadow: "0 30px 60px rgba(0,0,0,0.5)",
              position: "relative",
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              onClick={() => setOauthSignupOpen(false)}
              aria-label="Close"
              style={{
                position: "absolute", top: 14, right: 14,
                background: "transparent", border: "none", color: "var(--text-secondary, #94a3b8)",
                cursor: "pointer", fontSize: "1.2rem",
              }}
            >
              <FiX />
            </button>
            <h2 style={{ margin: "0 0 0.35rem", fontSize: "1.25rem", fontWeight: 700 }}>
              Complete Your SkillSync Account
            </h2>
            <p style={{ margin: "0 0 1rem", fontSize: "0.85rem", color: "var(--text-secondary, #94a3b8)" }}>
              Verified {oauthProvider === "github" ? "GitHub" : "Google"} Email: <strong>{oauthPendingEmail}</strong>
            </p>
            <form onSubmit={handleCompleteOauthSignup} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <div>
                <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>Workspace Role</label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.5rem", marginTop: "0.3rem" }}>
                  {["student", "mentor", "company"].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      style={{
                        padding: "0.55rem",
                        borderRadius: 10,
                        border: role === r ? "1.5px solid #8b5cf6" : "1px solid var(--border-color, #334155)",
                        background: role === r ? "rgba(139, 92, 246, 0.16)" : "transparent",
                        color: "var(--text-primary, #e2e8f0)",
                        fontWeight: 600,
                        textTransform: "capitalize",
                        cursor: "pointer",
                      }}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  style={{
                    width: "100%", padding: "0.7rem 0.85rem", borderRadius: 10,
                    border: "1px solid var(--border-color, #334155)",
                    background: "var(--input-bg, #1e293b)",
                    color: "var(--text-primary, #e2e8f0)",
                    marginTop: "0.25rem", boxSizing: "border-box",
                  }}
                />
              </div>

              {role === "company" && (
                <>
                  <div>
                    <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>Company Name *</label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Tech Nova Pvt Ltd"
                      style={{
                        width: "100%", padding: "0.7rem 0.85rem", borderRadius: 10,
                        border: "1px solid var(--border-color, #334155)",
                        background: "var(--input-bg, #1e293b)",
                        color: "var(--text-primary, #e2e8f0)",
                        marginTop: "0.25rem", boxSizing: "border-box",
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>Company Website (optional)</label>
                    <input
                      type="url"
                      value={companyWebsite}
                      onChange={(e) => setCompanyWebsite(e.target.value)}
                      placeholder="https://example.com"
                      style={{
                        width: "100%", padding: "0.7rem 0.85rem", borderRadius: 10,
                        border: "1px solid var(--border-color, #334155)",
                        background: "var(--input-bg, #1e293b)",
                        color: "var(--text-primary, #e2e8f0)",
                        marginTop: "0.25rem", boxSizing: "border-box",
                      }}
                    />
                  </div>
                </>
              )}

              {role === "mentor" && (
                <>
                  <div>
                    <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>Qualification</label>
                    <input
                      type="text"
                      required
                      value={qualification}
                      onChange={(e) => setQualification(e.target.value)}
                      placeholder="e.g., B.Tech / Senior Engineer"
                      style={{
                        width: "100%", padding: "0.7rem 0.85rem", borderRadius: 10,
                        border: "1px solid var(--border-color, #334155)",
                        background: "var(--input-bg, #1e293b)",
                        color: "var(--text-primary, #e2e8f0)",
                        marginTop: "0.25rem", boxSizing: "border-box",
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "0.8rem", fontWeight: 600 }}>Skills</label>
                    <input
                      type="text"
                      required
                      value={skills}
                      onChange={(e) => setSkills(e.target.value)}
                      placeholder="e.g., React.js, Node.js"
                      style={{
                        width: "100%", padding: "0.7rem 0.85rem", borderRadius: 10,
                        border: "1px solid var(--border-color, #334155)",
                        background: "var(--input-bg, #1e293b)",
                        color: "var(--text-primary, #e2e8f0)",
                        marginTop: "0.25rem", boxSizing: "border-box",
                      }}
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={oauthSubmitting}
                style={{
                  width: "100%", padding: "0.85rem", borderRadius: 12, border: "none",
                  background: "linear-gradient(135deg,#2563eb,#7c3aed)", color: "#fff",
                  fontWeight: 600, fontSize: "0.95rem", marginTop: "0.25rem",
                  cursor: oauthSubmitting ? "not-allowed" : "pointer",
                }}
              >
                {oauthSubmitting
                  ? "Submitting..."
                  : `Complete ${oauthProvider === "github" ? "GitHub" : "Google"} Sign-Up`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── Single unified popup ── */}
      <Popup
        open={popupOpen}
        message={popupMessage || "Account Created Successfully!"}
        type={popupType}
        onClose={() => {
          setPopupOpen(false);
          if (redirectPath) navigate(redirectPath);
        }}
        onConfirm={() => {
          setPopupOpen(false);
          if (redirectPath) navigate(redirectPath);
        }}
      />
    </>
  );
};

export default CreateAccountForm;

