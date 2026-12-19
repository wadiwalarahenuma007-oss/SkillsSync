import React from 'react'
import { Routes, Route, Link } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import {
  NotFoundPage,
  ForbiddenPage,
  ServerErrorPage,
  NetworkErrorPage,
  MaintenancePage,
} from './pages/errors/ErrorPages'

// master pages link
import Landing from './pages/Landing'
import Footer from './components/landing/Footer'
import Login from './pages/auth/Login'
import Register from './pages/auth/Register'


// student routes
import StudentLayout from './components/layouts/Studentlayout'
import StudentDashboard from './pages/student/Dashboard'
import Profile from './pages/student/Profile'
import EditProfile from './pages/student/EditProfile'
import BrowseSkills from './pages/student/BrowseSkills'
import ProtectedRoute from "./components/common/ProtectedRoute"
import FindMentors from './pages/student/FindMentors'
import Requests from './pages/student/Requests'
import Tests from './pages/student/Tests'
import Progress from './pages/student/Progress'
import Wallet from './pages/student/Wallet'
import StudentSessions from './pages/student/Sessions'
import Chat from './pages/student/Chat'
import Notifications from './pages/student/Notifications'
import AdminLayout from './components/layouts/AdminLayout'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminUsers from './pages/admin/AdminUsers'
import AdminMentors from './pages/admin/AdminMentors'
import AdminSkills from './pages/admin/AdminSkills'
import AdminSkillRequests from './pages/admin/AdminSkillReq'
import AdminReviews from './pages/admin/AdminReviews'
import AdminMembership from './pages/admin/AdminMembership'
import AdminReports from './pages/admin/AdminReports'
import MentorLayout from './components/layouts/Mentorlayout'
import MentorDashboard from './pages/mentor/MentorDashboard'
import MentorSessions from './pages/mentor/MentorSessions'
import MentorStudents from './pages/mentor/MentorStudents'
import CreateTests from './pages/mentor/CreateTests'
import MentorProfile from './pages/mentor/Profile'
import MentorEditProfile from './pages/mentor/EditProfile'
import MentorReviews from './pages/mentor/Reviews'
import MentorEarnings from './pages/mentor/Earnings'
import MentorVerification from './pages/mentor/Verification'
import MentorRequests from './pages/mentor/Requests'
import MentorWallet from './pages/mentor/Wallet'
import BecomeMentor from "./pages/student/BecomeMentor"
import MentorChat from './pages/mentor/Chat';
import Certificates from './pages/student/Certificates';
import CareerHub from './pages/student/CareerHub';
import FindJobs from './pages/student/FindJobs';
import JobDetails from './pages/student/JobDetails';
import SavedJobs from './pages/student/SavedJobs';
import MyApplications from './pages/student/MyApplications';
import ShortlistedJobs from './pages/student/ShortlistedJobs';
import StudentInterviews from './pages/student/StudentInterviews';
import CareerProfile from './pages/student/CareerProfile';
import ResumeStudio from './pages/student/ResumeStudio';
import ResumeAnalyzer from './pages/student/ResumeAnalyzer';
import CareerTips from './pages/student/CareerTips';
import AdminCertificates from './pages/admin/AdminCertificates';
import AdminCompanies from './pages/admin/AdminCompanies';
import AdminPlacementJobs from './pages/admin/AdminPlacementJobs';
import AdminPlacementApps from './pages/admin/AdminPlacementApps';
import AdminPlacementInterviews from './pages/admin/AdminPlacementInterviews';
import AdminPlacementReports from './pages/admin/AdminPlacementReports';
import VerifyCertificate from './pages/public/VerifyCertificate';
import CompanyLayout from './components/layouts/CompanyLayout';
import CompanyDashboard from './pages/company/CompanyDashboard';
import PostJob from './pages/company/PostJob';
import ManageJobs from './pages/company/ManageJobs';
import CompanyApplications from './pages/company/CompanyApplications';
import ShortlistedCandidates from './pages/company/ShortlistedCandidates';
import FindCandidates from './pages/company/FindCandidates';
import CandidateDetails from './pages/company/CandidateDetails';
import CompanyInterviews from './pages/company/CompanyInterviews';
import CompanyProfilePage from './pages/company/CompanyProfilePage';

// Admin routes



const App = () => {
  const { networkIssue, dismissNetworkIssue } = useAuth();

  if (import.meta.env.VITE_MAINTENANCE_MODE === "true") {
    return <MaintenancePage />;
  }

  return (
    <div className=''>
      {networkIssue && (
        <div className="ss-net-banner" role="status" aria-live="polite">
          <span style={{ fontSize: "0.85rem", fontWeight: 500 }}>
            Connection problem detected.
          </span>
          <Link to="/network-error" className="ss-net-btn primary">
            Details
          </Link>
          <button type="button" className="ss-net-btn" onClick={dismissNetworkIssue}>
            Dismiss
          </button>
        </div>
      )}
      <div className="flex-1">
        <Routes>

          <Route path='/' element={<Landing />} />
          <Route path='/login' element={<Login />} />
          <Route path='/register' element={<Register />} />
          <Route path='/verify' element={<VerifyCertificate />} />
          <Route path='/verify/:certificateId' element={<VerifyCertificate />} />

          {/* ── Student routes (role: student) ── */}
          <Route element={<ProtectedRoute allowedRoles={["student"]} />}>
            <Route element={<StudentLayout />}>
              <Route path="/dashboard"      element={<StudentDashboard />} />
              <Route path="/profile"        element={<Profile />} />
              <Route path="/profile/edit"   element={<EditProfile />} />
              <Route path="/browse-skills"  element={<BrowseSkills />} />
              <Route path="/find-mentors"   element={<FindMentors />} />
              <Route path="/requests"       element={<Requests />} />
              <Route path="/tests"          element={<Tests />} />
              <Route path="/progress"       element={<Progress />} />
              <Route path="/certificates"   element={<Certificates />} />
              <Route path="/wallet"         element={<Wallet />} />
              <Route path="/sessions"       element={<StudentSessions />} />
              <Route path="/chat"           element={<Chat />} />
              <Route path="/notifications"  element={<Notifications />} />
              <Route path="/become-mentor" element={<BecomeMentor />}/>
              <Route path="/career"         element={<CareerHub />} />
              <Route path="/jobs"           element={<FindJobs />} />
              <Route path="/jobs/:id"       element={<JobDetails />} />
              <Route path="/saved-jobs"     element={<SavedJobs />} />
              <Route path="/applications"   element={<MyApplications />} />
              <Route path="/shortlisted"    element={<ShortlistedJobs />} />
              <Route path="/interviews"     element={<StudentInterviews />} />
              <Route path="/career-profile" element={<CareerProfile />} />
              <Route path="/resumes"        element={<CareerProfile initialTab="resumes" />} />
              <Route path="/resume-studio"          element={<ResumeStudio />} />
              <Route path="/resume-studio/analyze"  element={<ResumeAnalyzer />} />
              <Route path="/career-tips"            element={<CareerTips />} />
            </Route>
          </Route>

          {/* ── Admin routes (role: admin) ── */}
          <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index              element={<AdminDashboard />} />
              <Route path='users'       element={<AdminUsers />} />
              <Route path='mentors'      element={<AdminMentors />} />
              <Route path='certificates' element={<AdminCertificates />} />
              <Route path='skills'       element={<AdminSkills />} />
              <Route path='requests'    element={<AdminSkillRequests />} />
              <Route path='reviews'           element={<AdminReviews />} />
              <Route path='membership'        element={<AdminMembership />} />
              <Route path='reports'           element={<AdminReports />} />
              <Route path='companies'         element={<AdminCompanies />} />
              <Route path='jobs'              element={<AdminPlacementJobs />} />
              <Route path='applications'      element={<AdminPlacementApps />} />
              <Route path='interviews'        element={<AdminPlacementInterviews />} />
              <Route path='placement-reports' element={<AdminPlacementReports />} />
              <Route path='notifications'     element={<Notifications />} />
            </Route>
          </Route>

          {/* ── Mentor routes (role: mentor) ── */}
          <Route element={<ProtectedRoute allowedRoles={["mentor"]} />}>
            <Route path="/mentor" element={<MentorLayout />}>
              <Route index                         element={<MentorDashboard />} />
              <Route path='/mentor/sessions'       element={<MentorSessions />} />
              <Route path='/mentor/students'       element={<MentorStudents />} />
              <Route path='/mentor/tests'          element={<CreateTests />} />
              <Route path='/mentor/profile'        element={<MentorProfile />} />
              <Route path='/mentor/profile/edit'   element={<MentorEditProfile />} />
              <Route path='/mentor/reviews'        element={<MentorReviews />} />
              <Route path='/mentor/earnings'       element={<MentorEarnings />} />
              <Route path='/mentor/verification'   element={<MentorVerification />} />
              <Route path='/mentor/requests'       element={<MentorRequests />} />
              <Route path='/mentor/wallet'         element={<MentorWallet />} />
              <Route path='/mentor/chat'           element={<MentorChat />} />
              <Route path='/mentor/notifications'  element={<Notifications />} />
            </Route>
          </Route>

          {/* ── Company / Recruiter routes (role: company or isCompany) ── */}
          <Route element={<ProtectedRoute allowedRoles={["company"]} />}>
            <Route path="/company" element={<CompanyLayout />}>
              <Route index                        element={<CompanyDashboard />} />
              <Route path="post-job"              element={<PostJob />} />
              <Route path="jobs"                  element={<ManageJobs />} />
              <Route path="jobs/:id/edit"         element={<PostJob />} />
              <Route path="applications"          element={<CompanyApplications />} />
              <Route path="shortlisted"           element={<ShortlistedCandidates />} />
              <Route path="candidates"            element={<FindCandidates />} />
              <Route path="candidates/:studentId" element={<CandidateDetails />} />
              <Route path="interviews"            element={<CompanyInterviews />} />
              <Route path="profile"               element={<CompanyProfilePage />} />
              <Route path="notifications"         element={<Notifications />} />
            </Route>
          </Route>

          {/* ── System & Error Pages ── */}
          <Route path="/403"           element={<ForbiddenPage />} />
          <Route path="/404"           element={<NotFoundPage />} />
          <Route path="/500"           element={<ServerErrorPage />} />
          <Route path="/network-error" element={<NetworkErrorPage />} />
          <Route path="/maintenance"   element={<MaintenancePage />} />
          <Route path="*"              element={<NotFoundPage />} />

        </Routes>
      </div>
      {/* <Footer /> */}
    </div>
  )
}

export default App
