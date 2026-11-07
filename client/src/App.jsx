import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, homeFor } from './auth.jsx';
import Layout from './components/Layout.jsx';
import { Loading } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import Verify from './pages/Verify.jsx';
import Profile from './pages/Profile.jsx';
import StudentDashboard from './pages/student/Dashboard.jsx';
import StudentResults from './pages/student/Results.jsx';
import StudentServices from './pages/student/Services.jsx';
import StudentRequests from './pages/student/Requests.jsx';
import RequestDetail from './pages/RequestDetail.jsx';
import StudentDocuments from './pages/student/Documents.jsx';
import Grievances from './pages/Grievances.jsx';
import StaffDashboard from './pages/staff/Dashboard.jsx';
import MarksSheets from './pages/staff/MarksSheets.jsx';
import MarksEntry from './pages/staff/MarksEntry.jsx';
import Sessions from './pages/staff/Sessions.jsx';
import SessionResults from './pages/staff/SessionResults.jsx';
import StaffRequests from './pages/staff/Requests.jsx';
import Analytics from './pages/staff/Analytics.jsx';
import Risk from './pages/staff/Risk.jsx';
import Policies from './pages/staff/Policies.jsx';
import Audit from './pages/staff/Audit.jsx';
import Notices from './pages/staff/Notices.jsx';
import Users from './pages/staff/Users.jsx';
import Masters from './pages/staff/Masters.jsx';
import ExaminerQueue from './pages/examiner/Queue.jsx';
import Osm from './pages/examiner/Osm.jsx';

function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}

const STAFF = ['ADMIN', 'COE', 'HOD', 'FACULTY'];

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Loading text="Starting MarkSure…" />;
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={homeFor(user.role)} replace /> : <Login />} />
      <Route path="/verify" element={<Verify />} />
      <Route path="/verify/:docNo" element={<Verify />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/" element={<Navigate to={user ? homeFor(user.role) : '/login'} replace />} />
        <Route path="/profile" element={<Profile />} />

        <Route path="/student" element={<Protected roles={['STUDENT']}><StudentDashboard /></Protected>} />
        <Route path="/student/results" element={<Protected roles={['STUDENT']}><StudentResults /></Protected>} />
        <Route path="/student/services" element={<Protected roles={['STUDENT']}><StudentServices /></Protected>} />
        <Route path="/student/requests" element={<Protected roles={['STUDENT']}><StudentRequests /></Protected>} />
        <Route path="/student/services/:id" element={<Protected roles={['STUDENT']}><RequestDetail /></Protected>} />
        <Route path="/student/documents" element={<Protected roles={['STUDENT']}><StudentDocuments /></Protected>} />
        <Route path="/student/grievances" element={<Protected roles={['STUDENT']}><Grievances /></Protected>} />

        <Route path="/staff" element={<Protected roles={['ADMIN', 'COE', 'HOD']}><StaffDashboard /></Protected>} />
        <Route path="/staff/marks" element={<Protected roles={STAFF}><MarksSheets /></Protected>} />
        <Route path="/staff/marks/entry" element={<Protected roles={STAFF}><MarksEntry /></Protected>} />
        <Route path="/staff/sessions" element={<Protected roles={['ADMIN', 'COE']}><Sessions /></Protected>} />
        <Route path="/staff/sessions/:id" element={<Protected roles={['ADMIN', 'COE']}><SessionResults /></Protected>} />
        <Route path="/staff/requests" element={<Protected roles={['ADMIN', 'COE']}><StaffRequests /></Protected>} />
        <Route path="/staff/requests/:id" element={<Protected roles={['ADMIN', 'COE']}><RequestDetail staff /></Protected>} />
        <Route path="/staff/analytics" element={<Protected roles={['ADMIN', 'COE', 'HOD']}><Analytics /></Protected>} />
        <Route path="/staff/risk" element={<Protected roles={STAFF}><Risk /></Protected>} />
        <Route path="/staff/policies" element={<Protected roles={['ADMIN', 'COE']}><Policies /></Protected>} />
        <Route path="/staff/audit" element={<Protected roles={['ADMIN', 'COE']}><Audit /></Protected>} />
        <Route path="/staff/notices" element={<Protected roles={STAFF}><Notices /></Protected>} />
        <Route path="/staff/grievances" element={<Protected roles={['ADMIN', 'COE']}><Grievances staff /></Protected>} />
        <Route path="/staff/users" element={<Protected roles={['ADMIN']}><Users /></Protected>} />
        <Route path="/staff/masters" element={<Protected roles={['ADMIN']}><Masters /></Protected>} />

        <Route path="/examiner" element={<Protected roles={['EXAMINER']}><ExaminerQueue /></Protected>} />
        <Route path="/examiner/script/:id" element={<Protected roles={['EXAMINER']}><Osm /></Protected>} />
        <Route path="/examiner/revaluation/:id" element={<Protected roles={['EXAMINER']}><Osm reval /></Protected>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
