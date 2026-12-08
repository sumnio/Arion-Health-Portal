import StaffDashboard from './StaffDashboard.jsx';
import StaffCalendar from './StaffCalendar.jsx';
import StaffQueue from './StaffQueue.jsx';
import StaffPatients from './StaffPatients.jsx';
import StaffPatientDetail from './StaffPatientDetail.jsx';
import StaffDoctors from './StaffDoctors.jsx';
import StaffDoctorSchedule from './StaffDoctorSchedule.jsx';
import StaffRegisterWalkIn from './StaffRegisterWalkIn.jsx';
import StaffWalkInAppointment from './StaffWalkInAppointment.jsx';
import PlaceholderPage from '../../components/PlaceholderPage.jsx';
import AnalyticsRoute from '../analytics/AnalyticsRoute.jsx';
import NotificationsPage from '../notifications/NotificationsPage.jsx';
import StaffPortalInvitations from './StaffPortalInvitations.jsx';
export default function StaffPage({ route }) {
  if (route.path === '/staff/dashboard') return <StaffDashboard />;
  if (route.path === '/staff/analytics') return <AnalyticsRoute />;
  if (route.path === '/staff/calendar') return <StaffCalendar />;
  if (route.path === '/staff/queue') return <StaffQueue />;
  if (route.path === '/staff/patients') return <StaffPatients />;
  if (route.path === '/staff/portal-invitations') return <StaffPortalInvitations />;
  if (route.path === '/staff/patients/:id') return <StaffPatientDetail />;
  if (route.path === '/staff/doctors') return <StaffDoctors />;
  if (route.path === '/staff/doctors/:id/schedule') return <StaffDoctorSchedule />;
  if (route.path === '/staff/patients/new') return <StaffRegisterWalkIn />;
  if (route.path === '/staff/patients/:id/walk-in') return <StaffWalkInAppointment />;
  if (route.path === '/staff/notifications') return <NotificationsPage />;
  return <PlaceholderPage title={route.title} />;
}

