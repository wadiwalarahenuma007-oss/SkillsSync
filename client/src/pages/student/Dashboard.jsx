import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from "../../context/AuthContext";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { RiSearchLine, RiTeamLine, RiExchangeLine, RiCoinLine, RiCalendarLine, RiBarChartLine, RiAwardLine, RiLockLine, RiEyeLine, RiDownload2Line, RiShieldCheckLine, RiAlertLine, RiBriefcaseLine, RiMapPinLine } from 'react-icons/ri';
import CertificatePreviewModal from '../../components/certificates/CertificatePreviewModal';
import { apiUrl } from '../../utils/api';
import "../../styles/Student/Dashboard.css";
const weeklyData = [
  { day: 'Mon', sessions: 0, coins: 0 }, { day: 'Tue', sessions: 0, coins: 0 },
  { day: 'Wed', sessions: 0, coins: 0 }, { day: 'Thu', sessions: 0, coins: 0 },
  { day: 'Fri', sessions: 0, coins: 0 }, { day: 'Sat', sessions: 0, coins: 0 },
  { day: 'Sun', sessions: 0, coins: 0 },
];

const COLORS = ['#8b5cf6', '#06b6d4', '#34d399', '#fbbf24'];

const StudentDashboard = () => {
  const { user, loading } = useAuth();

  // Real data state
  const [realStats, setRealStats]     = useState({ requests: 0, sessions: 0, notifications: 0 });
  const [topMentors, setTopMentors]   = useState([]);
  const [recentNotifs, setRecentNotifs] = useState([]);
  const [courseCerts, setCourseCerts] = useState([]);
  const [previewCert, setPreviewCert] = useState(null);
  const [recommendedJobs, setRecommendedJobs] = useState([]);
  const [recMode, setRecMode] = useState("no_skills");
  const [studentSkillsList, setStudentSkillsList] = useState([]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const fetchDashboardData = async () => {
      try {
        const [reqRes, sessRes, mentorsRes, notifsRes, certRes, careerRes] = await Promise.allSettled([
          axios.get(apiUrl("/api/requests/mine"), { withCredentials: true }),
          axios.get(apiUrl("/api/sessions/mine"), { withCredentials: true }),
          axios.get(apiUrl("/api/mentors?limit=3"), { withCredentials: true }),
          axios.get(apiUrl("/api/notifications"), { withCredentials: true }),
          axios.get(apiUrl("/api/certificates/my-progress"), { withCredentials: true }),
          axios.get(apiUrl("/api/placement/dashboard"), { withCredentials: true }),
        ]);
        if (!active) return;

        const requests = reqRes.status === "fulfilled" ? (reqRes.value.data.requests || []) : [];
        const sessions = sessRes.status === "fulfilled" ? (sessRes.value.data.sessions || []) : [];
        const mentors  = mentorsRes.status === "fulfilled" ? (mentorsRes.value.data.mentors || []) : [];
        const notifs   = notifsRes.status === "fulfilled" ? (notifsRes.value.data.notifications || []) : [];
        const courses  = certRes.status === "fulfilled" ? (certRes.value.data.courses || []) : [];
        const careerData = careerRes.status === "fulfilled" ? careerRes.value.data : null;

        setRealStats({
          requests:      requests.length,
          sessions:      sessions.filter(s => s.status === "completed").length,
          notifications: notifs.filter(n => !n.isRead).length,
        });
        setTopMentors(mentors.slice(0, 3));
        setRecentNotifs(notifs.slice(0, 5));
        setCourseCerts(courses);
        if (careerData) {
          setRecommendedJobs(careerData.recommendedJobs || []);
          setRecMode(careerData.recommendationMode || "no_skills");
          setStudentSkillsList(careerData.studentSkills || []);
        }
      } catch (err) {
        console.error("Dashboard fetch error:", err.message);
      }
    };
    fetchDashboardData();
    return () => {
      active = false;
    };
  }, [user]);

  if (loading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        Loading dashboard...
      </div>
    );
  }

  const skills_offered = user?.skills_offered || [];
  const skills_wanted  = user?.skills_wanted  || [];
  const completion     = user?.completionPercentage || 0;
  if (user?.primarySkill && !skills_offered.includes(user.primarySkill)) {
    skills_offered.unshift(user.primarySkill);
  }

  const statCards = [
    { label: 'My Requests',   value: realStats.requests,      icon: <RiExchangeLine size={22} />,  color: '#8b5cf6', link: '/requests',      change: '' },
    { label: 'Sessions Done', value: realStats.sessions,       icon: <RiCalendarLine size={22} />,  color: '#06b6d4', link: '/sessions',       change: '' },
    { label: 'Skill Coins',   value: user?.skillCoins || 0,    icon: <RiCoinLine size={22} />,      color: '#fbbf24', link: '/wallet',         change: '' },
    { label: 'Notifications', value: realStats.notifications,  icon: <RiBarChartLine size={22} />,  color: '#34d399', link: '/notifications',   change: '' },
  ];

  const pieData = [
    { name: 'Skills Offered', value: skills_offered.length || 1 },
    { name: 'Skills Wanted',  value: skills_wanted.length  || 1 },
    { name: 'Completed',      value: realStats.sessions + 1 },
    { name: 'Requests',       value: realStats.requests + 1 },
  ];


  return (
    <div className="dashboard-page" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Welcome banner */}
      <div className="glass-card dashboard-welcome"  style={{ padding: '2rem', background: 'linear-gradient(135deg, rgba(124,58,237,0.2), rgba(6,182,212,0.1))', border: '1px solid rgba(139,92,246,0.3)', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', right: '-20px', top: '-20px', fontSize: '8rem', opacity: 0.05 }}>⚡</div>
        <div  className="dashboard-welcome-content" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '1.75rem', fontWeight: 800, margin: '0 0 0.5rem' }}>
              Good day, <span className="gradient-text">{user?.name?.split(' ')[0]}!</span> 👋
            </h1>
            <p style={{ color: '#94a3b8', margin: '0 0 1rem', fontSize: '0.95rem' }}>
              Ready to learn something new today? You're on a <span style={{ color: '#fbbf24', fontWeight: 700 }}>🔥 {user?.streakCount || 0}-day streak!</span>
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <Link to="/find-mentors" className="btn-primary" style={{ padding: '0.6rem 1.25rem', fontSize: '0.875rem' }}>
                <RiTeamLine /> Find a Mentor
              </Link>
              <Link to="/browse-skills" className="btn-secondary" style={{ padding: '0.6rem 1.25rem', fontSize: '0.875rem' }}>
                <RiSearchLine /> Browse Skills
              </Link>
            </div>
          </div>
          <div  className="dashboard-coin-section" style={{ textAlign: 'right' }}>
            <div className="coin-badge" style={{ fontSize: '1rem', padding: '0.5rem 1.25rem' }}>🪙 {user?.skillCoins} Coins</div>
            <p style={{ color: '#94a3b8', fontSize: '0.75rem', marginTop: '0.5rem' }}>Your Skill Coin Balance</p>
          </div>
        </div>

        {/* Profile completion */}
        <div style={{ marginTop: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
            <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Profile Completion</span>
            <span style={{ fontSize: '0.8rem', color: '#a78bfa', fontWeight: 600 }}>{completion}%</span>
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${completion}%` }} />
          </div>
          {completion < 100 && (
            <Link to="/profile/edit" style={{ fontSize: '0.75rem', color: '#06b6d4', textDecoration: 'none', marginTop: '0.375rem', display: 'inline-block' }}>
              Complete your profile →
            </Link>
          )}
        </div>
      </div>

      {/* Stats cards */}
      <div  className="dashboard-stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
        {statCards.map(card => (
          <Link key={card.label} to={card.link} style={{ textDecoration: 'none' }}>
            <div className="stat-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                <div style={{ width: 44, height: 44, borderRadius: '12px', background: `${card.color}20`, border: `1px solid ${card.color}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: card.color }}>
                  {card.icon}
                </div>
                <span style={{ fontSize: '0.75rem', color: '#34d399', background: 'rgba(16,185,129,0.1)', padding: '0.2rem 0.5rem', borderRadius: '9999px', fontWeight: 600 }}>
                  {card.change}
                </span>
              </div>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: card.color }}>{card.value}</div>
              <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.25rem' }}>{card.label}</div>
            </div>
          </Link>
        ))}
      </div>

      {/* Charts Row */}
      <div className="dashboard-charts-grid"  style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>
        {/* Weekly activity */}
        <div className="card">
          <h3 style={{ fontWeight: 700, margin: '0 0 1.5rem', fontSize: '1rem' }}>📈 Weekly Activity</h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={weeklyData}>
              <defs>
                <linearGradient id="coinGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis hide />
              <Tooltip contentStyle={{ background: '#1a1a2e', border: '1px solid rgba(139,92,246,0.3)', borderRadius: '0.75rem', color: '#e2e8f0', fontSize: '0.8rem' }} />
              <Area type="monotone" dataKey="coins" stroke="#8b5cf6" strokeWidth={2} fill="url(#coinGrad)" name="Coins Earned" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Skill breakdown */}
        <div className="card">
          <h3 style={{ fontWeight: 700, margin: '0 0 1rem', fontSize: '1rem' }}>🎯 Skill Breakdown</h3>
          <ResponsiveContainer width="100%" height={150}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" stroke="none">
                {pieData.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
              </Pie>
              <Tooltip contentStyle={{ background: '#1a1a2e', border: '1px solid rgba(139,92,246,0.3)', borderRadius: '0.75rem', fontSize: '0.75rem' }} />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
            {pieData.map((d, i) => (
              <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', color: '#94a3b8' }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: COLORS[i] }} />
                {d.name}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Mentors + Notifications */}
      <div className="dashboard-bottom-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
        {/* Top Mentors */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <h3 style={{ fontWeight: 700, margin: 0, fontSize: '1rem' }}>🎓 Top Mentors</h3>
            <Link to="/find-mentors" style={{ fontSize: '0.8rem', color: '#a78bfa', textDecoration: 'none' }}>View All →</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            {topMentors.length > 0 ? topMentors.map(mentor => (
              <Link key={mentor._id} to={`/user/${mentor._id}`} style={{ textDecoration: 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', padding: '0.75rem', borderRadius: '0.75rem', transition: 'background 0.2s' }}
                  onMouseOver={e => e.currentTarget.style.background = 'rgba(139,92,246,0.08)'}
                  onMouseOut={e => e.currentTarget.style.background = 'transparent'}>
                  {mentor.profilePicture ? (
                    <img src={mentor.profilePicture} alt={mentor.name} className="avatar" style={{ width: 40, height: 40 }} />
                  ) : (
                    <div className="avatar" style={{ width: 40, height: 40, fontSize: '0.9rem' }}>{mentor.name?.charAt(0)}</div>
                  )}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.875rem', color: '#e2e8f0' }}>{mentor.name}</div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{mentor.skills_offered?.[0] || 'Expert'}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: '#fbbf24', fontSize: '0.8rem', fontWeight: 600 }}>
                    ⭐ {mentor.rating?.toFixed(1) || '5.0'}
                  </div>
                </div>
              </Link>
            )) : (
              <p style={{ color: '#64748b', fontSize: '0.85rem', textAlign: 'center', padding: '1rem 0' }}>No mentors yet</p>
            )}
          </div>
        </div>

        {/* Recent Notifications */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <h3 style={{ fontWeight: 700, margin: 0, fontSize: '1rem' }}>🔔 Recent Activity</h3>
            <Link to="/notifications" style={{ fontSize: '0.8rem', color: '#a78bfa', textDecoration: 'none' }}>View All →</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {recentNotifs.length > 0 ? recentNotifs.map(n => (
              <div key={n._id} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', padding: '0.75rem', borderRadius: '0.75rem', background: n.isRead ? 'transparent' : 'rgba(139,92,246,0.06)', border: n.isRead ? 'none' : '1px solid rgba(139,92,246,0.1)' }}>
                <div style={{ fontSize: '1.25rem', flexShrink: 0 }}>{n.icon}</div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.8rem', color: '#e2e8f0' }}>{n.title}</div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.125rem' }}>{n.message?.substring(0, 60)}...</div>
                </div>
              </div>
            )) : (
              <p style={{ color: '#64748b', fontSize: '0.85rem', textAlign: 'center', padding: '1rem 0' }}>No notifications yet</p>
            )}
          </div>
        </div>
      </div>

      {/* My Certificates Section */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <RiAwardLine size={20} color="#a78bfa" />
            <h3 style={{ fontWeight: 700, margin: 0, fontSize: '1.05rem' }}>My Certificates</h3>
          </div>
          <Link to="/certificates" style={{ fontSize: '0.8rem', color: '#a78bfa', textDecoration: 'none' }}>View All Certificates →</Link>
        </div>

        {courseCerts.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>
            Complete 80% of any course to unlock your official SkillSync certificate.
          </p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem' }}>
            {courseCerts.slice(0, 4).map((course) => {
              const cert = course.certificate;
              if (course.unlocked && cert) {
                const isRevoked = cert.verificationStatus === 'revoked';
                return (
                  <div
                    key={cert.certificateId}
                    style={{
                      padding: '1rem',
                      borderRadius: '0.875rem',
                      border: isRevoked ? '1px solid rgba(239,68,68,0.35)' : '1px solid rgba(139,92,246,0.3)',
                      background: 'rgba(139,92,246,0.06)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#a78bfa' }}>{cert.certificateId}</span>
                        {isRevoked ? (
                          <span className="badge badge-red"><RiAlertLine /> Revoked</span>
                        ) : (
                          <span className="badge badge-green"><RiShieldCheckLine /> Valid</span>
                        )}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', marginTop: '0.35rem' }}>{cert.courseName}</div>
                      <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                        Issued {new Date(cert.issueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ flex: 1, justifyContent: 'center', padding: '0.45rem 0.7rem', fontSize: '0.78rem' }}
                        onClick={() => setPreviewCert(cert)}
                      >
                        <RiEyeLine /> View
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '0.45rem 0.7rem', fontSize: '0.78rem' }}
                        onClick={() => setPreviewCert(cert)}
                      >
                        <RiDownload2Line /> Download
                      </button>
                    </div>
                  </div>
                );
              }
              return (
                <div
                  key={course.courseKey}
                  style={{
                    padding: '1rem',
                    borderRadius: '0.875rem',
                    border: '1px solid var(--border-color)',
                    background: 'rgba(148,163,184,0.05)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.55rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge badge-gray"><RiLockLine /> Locked</span>
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#a78bfa' }}>{course.progressPercentage}%</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{course.courseName}</div>
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${course.progressPercentage}%` }} />
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    {course.remainingPercentage}% more needed to unlock certificate
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recommended Jobs Based on Skills */}
      <div className="card" data-testid="student-recommended-jobs-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <RiBriefcaseLine size={20} color="#06b6d4" />
              <h3 style={{ fontWeight: 700, margin: 0, fontSize: '1.05rem' }}>Recommended Jobs for Your Skills</h3>
            </div>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
              {recMode === 'skills_matched' && studentSkillsList.length > 0
                ? `Matched with your skills: ${studentSkillsList.slice(0, 5).join(', ')}`
                : recMode === 'no_skills'
                ? 'Add skills in your profile to unlock personalized job matches.'
                : `No exact matches yet for ${studentSkillsList.slice(0, 4).join(', ')}.`}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            <Link to="/career" style={{ fontSize: '0.8rem', color: '#a78bfa', textDecoration: 'none', fontWeight: 600 }}>Career Hub →</Link>
            <Link to="/jobs" style={{ fontSize: '0.8rem', color: '#22d3ee', textDecoration: 'none', fontWeight: 600 }}>All Jobs →</Link>
          </div>
        </div>

        {recommendedJobs.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', padding: '1rem', borderRadius: '0.85rem', border: '1px solid var(--border-color)' }}>
            <span style={{ color: '#94a3b8', fontSize: '0.85rem' }}>
              {recMode === 'no_skills'
                ? 'Update your SkillSync profile or Career Profile with your skills to see tailored opportunities.'
                : 'No open roles currently match your listed skills. Explore all active jobs or update your skills.'}
            </span>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Link to="/career-profile" className="btn-secondary" style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}>Update Skills</Link>
              <Link to="/jobs" className="btn-primary" style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}>Browse Jobs</Link>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem' }}>
            {recommendedJobs.slice(0, 4).map((job) => (
              <div
                key={job.id}
                style={{
                  padding: '1rem',
                  borderRadius: '0.875rem',
                  border: '1px solid rgba(6,182,212,0.28)',
                  background: 'rgba(6,182,212,0.05)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.7rem',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{job.title}</div>
                      <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '0.15rem' }}>
                        {job.companyName} {job.location ? `• ${job.location}` : ''}
                      </div>
                    </div>
                    {job.matchScore > 0 ? (
                      <span className="badge badge-green">{job.matchScore}% Match</span>
                    ) : (
                      <span className="badge badge-primary">{job.employmentType || 'Open'}</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.6rem' }}>
                    {(job.matchedSkills?.length ? job.matchedSkills : job.skills || []).slice(0, 4).map((sk) => (
                      <span
                        key={sk}
                        style={{
                          fontSize: '0.72rem',
                          padding: '0.18rem 0.5rem',
                          borderRadius: '9999px',
                          background: job.matchedSkills?.includes(sk) ? 'rgba(16,185,129,0.14)' : 'rgba(139,92,246,0.14)',
                          color: job.matchedSkills?.includes(sk) ? '#10b981' : '#8b5cf6',
                          fontWeight: 600,
                        }}
                      >
                        {job.matchedSkills?.includes(sk) ? `✓ ${sk}` : sk}
                      </span>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
                  <span style={{ fontSize: '0.76rem', color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <RiMapPinLine /> {job.workMode || 'On-site'} {job.salary ? `• ${job.salary}` : ''}
                  </span>
                  <Link
                    to={`/jobs/${job.id}`}
                    className="btn-primary"
                    style={{ padding: '0.42rem 0.8rem', fontSize: '0.78rem' }}
                  >
                    View Job
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick actions */}
      <div className="card">
        <h3 style={{ fontWeight: 700, margin: '0 0 1.25rem', fontSize: '1rem' }}>⚡ Quick Actions</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }}>
          {[
            { label: 'Browse Skills', icon: '🔍', to: '/browse-skills', color: '#8b5cf6' },
            { label: 'Find Mentors', icon: '🎓', to: '/browse-mentors', color: '#06b6d4' },
            { label: 'My Requests', icon: '📨', to: '/requests', color: '#f59e0b' },
            { label: 'View Progress', icon: '📊', to: '/progress', color: '#10b981' },
            { label: 'Certificates', icon: '🏆', to: '/certificates', color: '#a855f7' },
            { label: 'Take a Test', icon: '📝', to: '/tests', color: '#ec4899' },
            { label: 'View Wallet', icon: '🪙', to: '/wallet', color: '#fbbf24' },
          ].map(a => (
            <Link key={a.label} to={a.to} style={{ textDecoration: 'none' }}>
              <div style={{ padding: '1rem', borderRadius: '0.75rem', border: `1px solid ${a.color}25`, background: `${a.color}10`, textAlign: 'center', transition: 'all 0.2s', cursor: 'pointer' }}
                onMouseOver={e => { e.currentTarget.style.background = `${a.color}20`; e.currentTarget.style.borderColor = `${a.color}50`; }}
                onMouseOut={e => { e.currentTarget.style.background = `${a.color}10`; e.currentTarget.style.borderColor = `${a.color}25`; }}>
                <div style={{ fontSize: '1.5rem', marginBottom: '0.375rem' }}>{a.icon}</div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: a.color }}>{a.label}</div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      <CertificatePreviewModal
        open={Boolean(previewCert)}
        certificate={previewCert}
        onClose={() => setPreviewCert(null)}
      />
    </div>
  );
};

export default StudentDashboard;

