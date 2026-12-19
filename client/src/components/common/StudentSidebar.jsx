import { useEffect, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import LogoDark from "../../assets/Logo-dark.png";
import LogoLight from "../../assets/Logo-light.png";
import { useAuth } from "../../context/AuthContext"
import { useNotifications } from "../../context/NotificationContext";
import LogoutModal from './LogoutModal';
import SwitchRoleModal from './SwitchRoleModal';
import { apiUrl, resolveAssetUrl } from "../../utils/api";
import './StudentSidebar.css';
import {
    RiDashboardLine, RiUserLine, RiSearchLine, RiTeamLine,
    RiExchangeLine, RiMessage3Line, RiCoinLine, RiBellLine,
    RiCalendarLine, RiFileListLine, RiBarChartLine, RiLogoutBoxLine,
    RiMoonLine, RiSunLine, RiCloseLine, RiUserStarLine,
    RiAwardLine, RiBriefcaseLine, RiBookmarkLine, RiFileTextLine,
    RiLightbulbLine, RiBuildingLine, RiArrowDownSLine, RiStarLine,
    RiUserSettingsLine, RiFileEditLine, RiSparklingLine,
} from 'react-icons/ri';

const studentLinks = [
    { to: '/dashboard', icon: <RiDashboardLine />, label: 'Dashboard' },
    { to: '/profile', icon: <RiUserLine />, label: 'Profile' },
    { to: '/browse-skills', icon: <RiSearchLine />, label: 'Browse Skills' },
    { to: '/find-mentors', icon: <RiTeamLine />, label: 'Find Mentors' },
    { to: '/requests', icon: <RiExchangeLine />, label: 'Requests' },
    { to: '/chat', icon: <RiMessage3Line />, label: 'Chat' },
    { to: '/wallet', icon: <RiCoinLine />, label: 'Wallet' },
    { to: '/notifications', icon: <RiBellLine />, label: 'Notifications', badge: true },
    { to: "/become-mentor", icon: <RiUserStarLine />, label: "Become Mentor" },
    { to: '/sessions', icon: <RiCalendarLine />, label: 'Sessions' },
    { to: '/tests', icon: <RiFileListLine />, label: 'Tests' },
    { to: '/progress', icon: <RiBarChartLine />, label: 'Progress' },
    { to: '/certificates', icon: <RiAwardLine />, label: 'Certificates' },
];

const careerSections = [
    {
        heading: null,
        items: [
            { to: '/career', end: true, icon: <RiDashboardLine />, label: 'Overview' },
        ],
    },
    {
        heading: 'Jobs & Placement',
        items: [
            { to: '/jobs', icon: <RiSearchLine />, label: 'Find Jobs' },
            { to: '/saved-jobs', icon: <RiBookmarkLine />, label: 'Saved Jobs' },
            { to: '/applications', icon: <RiFileListLine />, label: 'My Applications' },
            { to: '/shortlisted', icon: <RiStarLine />, label: 'Shortlisted Jobs' },
            { to: '/interviews', icon: <RiCalendarLine />, label: 'Interviews' },
            { to: '/career-tips', icon: <RiLightbulbLine />, label: 'Career Tips' },
        ],
    },
    {
        heading: 'My Profile',
        items: [
            { to: '/career-profile', icon: <RiUserSettingsLine />, label: 'Career Profile' },
            { to: '/resumes', icon: <RiFileTextLine />, label: 'My Resumes' },
        ],
    },
    {
        heading: 'Resume Studio',
        items: [
            { to: '/resume-studio', end: true, icon: <RiFileEditLine />, label: 'Create Resume' },
            { to: '/resume-studio/analyze', icon: <RiSparklingLine />, label: 'Analyze Resume' },
        ],
    },
];

const careerRoutePrefixes = [
    '/career',
    '/jobs',
    '/saved-jobs',
    '/applications',
    '/shortlisted',
    '/interviews',
    '/career-tips',
    '/career-profile',
    '/resumes',
    '/resume-studio',
];

function isCareerPath(pathname = '') {
    return careerRoutePrefixes.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
}
const StudentSidebar = ({ isOpen, onClose }) => {
    const { isDark, toggleTheme } = useTheme();
    const { user, loading, setUser } = useAuth();

    const navigate = useNavigate();
    const location = useLocation();
    const careerActive = isCareerPath(location.pathname);

    /* ── Expandable Career Hub submenu state ── */
    const [careerOpen, setCareerOpen] = useState(() => isCareerPath(location.pathname));

    useEffect(() => {
        if (isCareerPath(location.pathname)) {
            setCareerOpen(true);
        }
    }, [location.pathname]);

    /* ── Logout modal state ── */
    const [showLogout, setShowLogout] = useState(false);

    /* ── Switch Role modal state (for approved mentors and dual-role companies) ── */
    const [showSwitch, setShowSwitch] = useState(false);
    const [showCompanySwitch, setShowCompanySwitch] = useState(false);

    /* ── Unread notification count synced in real-time ── */
    const { unreadCount } = useNotifications();

    /* ── Switch role handlers ── */
    const confirmSwitchRole = () => {
        setShowSwitch(false);
        localStorage.setItem("activeRole", "mentor");
        navigate("/mentor");
    };

    const confirmSwitchCompany = () => {
        setShowCompanySwitch(false);
        localStorage.setItem("activeRole", "company");
        navigate("/company");
    };

    const confirmLogout = async () => {
        try {
            await fetch(apiUrl("/api/auth/logout"), {
                method: "POST",
                credentials: "include",
            });
        } catch (error) {
            console.error("LOGOUT ERROR:", error);
        } finally {
            localStorage.removeItem("activeRole");
            setUser(null);
            navigate("/");
        }
    };

    const avatarUrl = user?.profilePicture
        ? resolveAssetUrl(user.profilePicture)
        : null;
    if (loading) {
        return null;
    }

    /* Is this user an approved mentor? (dual-role) */
    const isApprovedMentor = user?.isMentor === true && user?.mentorApplicationStatus === "approved";

    return (
        <>
            {/* Logout confirmation modal */}
            <LogoutModal
                isOpen={showLogout}
                onCancel={() => setShowLogout(false)}
                onConfirm={confirmLogout}
                userName={user?.name}
            />
            {/* Switch Role confirmation modals — only for approved dual-role users */}
            <SwitchRoleModal
                isOpen={showSwitch}
                currentRole="student"
                targetRole="Mentor"
                onCancel={() => setShowSwitch(false)}
                onConfirm={confirmSwitchRole}
            />
            <SwitchRoleModal
                isOpen={showCompanySwitch}
                currentRole="student"
                targetRole="Company"
                onCancel={() => setShowCompanySwitch(false)}
                onConfirm={confirmSwitchCompany}
            />
            {/* Overlay for mobile */}
            {isOpen && (
                <div
                    onClick={onClose}
                    style={{
                        position: 'fixed', inset: 0,
                        background: 'rgba(0,0,0,0.6)',
                        zIndex: 39,
                    }}
                    className="md-overlay"
                />
            )}

            <aside className={`sidebar ${isOpen ? 'open' : ''}`}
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
                {/* Logo */}
                <div className="sidebar-header"
                    style={{
                        padding: '1.25rem 1.25rem 0.75rem'
                    }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'self-start', gap: '0.5rem' }}>
                            <div style={{
                                paddingLeft: 30,
                                width: 100, height: 36,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: '1rem',
                            }}><Link to="/" className="flex items-center shrink-0">
                                    <img
                                        // src={LogoDark}
                                        src={isDark ? LogoLight : LogoDark}
                                        alt="SkillSync"
                                        className="block w-auto h-24 sm:h-36"
                                    />
                                </Link></div>


                        </div>
                        <button onClick={onClose} className="btn-ghost sidebar-close-btn" style={{ padding: '0.25rem' }} id="sidebar-close">
                            <RiCloseLine size={20} />
                        </button>
                    </div>

                    {/* User info */}
                    <div style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        {avatarUrl ? (
                            <img src={avatarUrl} alt={user?.name} className="avatar" style={{ width: 40, height: 40 }} />
                        ) : (
                            <div className="avatar" style={{ width: 40, height: 40, fontSize: '1rem' }}>
                                {user?.name?.charAt(0).toUpperCase()}
                            </div>
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ margin: 0, fontWeight: 600, fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {user?.name}
                            </p>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                                <span className="badge badge-primary" style={{ fontSize: '0.7rem', padding: '0.1rem 0.5rem' }}>
                                    {user?.role}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Navigation */}
                <nav style={{ flex: 1, padding: '0.75rem', overflowY: 'auto' }}>
                    {studentLinks.map(link => {
                        /* Hide "Become Mentor" for approved mentors — replaced below */
                        if (link.to === '/become-mentor' && isApprovedMentor) return null;
                        return (
                            <NavLink
                                key={link.to}
                                to={link.to}
                                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                                onClick={onClose}
                                style={{ marginBottom: '0.15rem' }}
                            >
                                <span style={{ fontSize: '1.1rem' }}>{link.icon}</span>
                                <span style={{ flex: 1 }}>{link.label}</span>
                                {/* Bell badge — only on Notifications link */}
                                {link.badge && unreadCount > 0 && (
                                    <span style={{
                                        minWidth: 18, height: 18, borderRadius: '9999px',
                                        background: '#7c3aed', color: '#fff',
                                        fontSize: '0.65rem', fontWeight: 700,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        padding: '0 4px',
                                    }}>
                                        {unreadCount > 99 ? '99+' : unreadCount}
                                    </span>
                                )}
                            </NavLink>
                        );
                    })}

                    {/* Expandable Career Hub Section */}
                    <div className="nav-group">
                        <div className={`nav-group-header ${location.pathname === '/career' ? 'is-exact-active' : careerActive ? 'is-child-active' : ''}`}>
                            <NavLink
                                to="/career"
                                end
                                className={({ isActive }) => `nav-link nav-group-link ${isActive ? 'active' : ''}`}
                                onClick={() => {
                                    setCareerOpen(true);
                                    onClose?.();
                                }}
                            >
                                <span style={{ fontSize: '1.1rem' }}><RiBriefcaseLine /></span>
                                <span style={{ flex: 1 }}>Career Hub</span>
                            </NavLink>
                            <button
                                type="button"
                                className={`nav-group-toggle ${careerOpen ? 'open' : ''}`}
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setCareerOpen((prev) => !prev);
                                }}
                                aria-expanded={careerOpen}
                                aria-controls="career-hub-submenu"
                                aria-label={careerOpen ? 'Collapse Career Hub menu' : 'Expand Career Hub menu'}
                            >
                                <RiArrowDownSLine size={18} />
                            </button>
                        </div>

                        <div
                            id="career-hub-submenu"
                            className={`nav-submenu-collapse ${careerOpen ? 'open' : ''}`}
                            aria-hidden={!careerOpen}
                        >
                            <div className="nav-submenu-inner">
                                <div className="nav-submenu-body">
                                    {careerSections.map((section, idx) => (
                                        <div key={section.heading || `overview-${idx}`} className="nav-submenu-section">
                                            {section.heading && (
                                                <div className="nav-submenu-heading">{section.heading}</div>
                                            )}
                                            {section.items.map((item) => (
                                                <NavLink
                                                    key={item.to}
                                                    to={item.to}
                                                    end={Boolean(item.end)}
                                                    tabIndex={careerOpen ? 0 : -1}
                                                    className={({ isActive }) => `nav-link nav-sub-link ${isActive ? 'active' : ''}`}
                                                    onClick={onClose}
                                                >
                                                    <span style={{ fontSize: '0.98rem' }}>{item.icon}</span>
                                                    <span style={{ flex: 1 }}>{item.label}</span>
                                                </NavLink>
                                            ))}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </nav>

                {/* Bottom actions */}
                <div className="sidebar-bottom"
                    style={{
                        padding: '0.75rem'
                    }}>

                    {/* Switch to Mentor — STATIC above theme button, only for approved mentors */}
                    {isApprovedMentor && (
                        <button
                            className="nav-link"
                            style={{ width: '100%', marginBottom: '0.25rem', color: '#a78bfa' }}
                            onClick={() => { onClose(); setShowSwitch(true); }}
                        >
                            <span style={{ fontSize: '1.1rem' }}><RiExchangeLine /></span>
                            <span style={{ flex: 1 }}>Switch to Mentor</span>
                        </button>
                    )}
                    {user?.isCompany === true && (
                        <button
                            className="nav-link"
                            style={{ width: '100%', marginBottom: '0.25rem', color: '#22d3ee' }}
                            onClick={() => { onClose(); setShowCompanySwitch(true); }}
                        >
                            <span style={{ fontSize: '1.1rem' }}><RiBuildingLine /></span>
                            <span style={{ flex: 1 }}>Switch to Recruiter</span>
                        </button>
                    )}

                    <button onClick={toggleTheme} className="nav-link" style={{ width: '100%', marginBottom: '0.25rem' }}>
                        {isDark ? <RiSunLine size={18} /> : <RiMoonLine size={18} />}
                        {isDark ? 'Light Mode' : 'Dark Mode'}
                    </button>

                    <button
                        onClick={() => setShowLogout(true)}
                        className="nav-link"
                        style={{
                            width: '100%',
                            color: '#f87171'
                        }}
                    >
                        <RiLogoutBoxLine size={18} />
                        Logout
                    </button>

                </div>
            </aside>


        </>
    );
};

export default StudentSidebar;

