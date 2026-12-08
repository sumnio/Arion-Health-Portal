import PlaceholderPage from '../../components/PlaceholderPage.jsx';
import AdminDashboard from './AdminDashboard.jsx';
import ManagePatients from './ManagePatients.jsx';
import ManageDoctors from './ManageDoctors.jsx';
import ManageStaff from './ManageStaff.jsx';
import AnalyticsRoute from '../analytics/AnalyticsRoute.jsx';
import NotificationsPage from '../notifications/NotificationsPage.jsx';
import AdminAuditLogs from './AdminAuditLogs.jsx';
import AccountApprovals from './AccountApprovals.jsx';
export default function AdminPage({ route }) {
  if (route.path === '/admin/dashboard') return <AdminDashboard />;
  if (route.path === '/admin/analytics') return <AnalyticsRoute />;
  if (route.path === '/admin/patients') return <ManagePatients />;
  if (route.path === '/admin/doctors') return <ManageDoctors />;
  if (route.path === '/admin/staff') return <ManageStaff />;
  if (route.path === '/admin/audit-logs') return <AdminAuditLogs />;
  if (route.path === '/admin/notifications') return <NotificationsPage />;
  if (route.path === '/admin/account-approvals') return <AccountApprovals />;
  return <PlaceholderPage title={route.title} />;
}

