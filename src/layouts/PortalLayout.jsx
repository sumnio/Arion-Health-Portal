import { useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Brand from '../components/Brand.jsx';
import Navigation from '../components/Navigation.jsx';
import { routeGroups } from '../app/routes.js';
import { useAuth } from '../auth/AuthContext.jsx';
import NotificationBell from '../components/notifications/NotificationBell.jsx';
import { NotificationProvider } from '../notifications/NotificationContext.jsx';
import PatientApprovalBanner from '../components/PatientApprovalBanner.jsx';
import '../styles/notifications.css';

export default function PortalLayout({ role }) {
  const collapsible = role === 'patient' || role === 'doctor' || role === 'staff' || role === 'admin';
  const { user: profile, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuPath, setMenuPath] = useState(null);
  const menuOpen = menuPath === pathname;
  const approvalRestricted = role === 'patient' && ['pending_review', 'rejected'].includes(profile.approval_status);
  const navigationRoutes = routeGroups[role].filter(route => !route.path.includes(':id')).map(route => role === 'patient' && approvalRestricted && route.path === '/patient/book'
    ? { ...route, disabled: true, disabledDescription: profile.approval_status === 'rejected' ? 'Booking is unavailable. Contact the clinic for assistance.' : 'Booking is available after account approval.' }
    : route);
  const menuButton = useRef(null);
  function closeOnEscape(event) {
    if (event.key === 'Escape' && menuOpen) {
      setMenuPath(null);
      menuButton.current?.focus();
    }
  }
  async function signOut() {
    try { await logout(); }
    finally { navigate('/login', { replace: true, state: null }); }
  }
  return <NotificationProvider accountKey={`${profile.user_profile_id}:${role}`}><div className={'portal-shell theme-' + role + (approvalRestricted ? ' patient-approval-restricted' : '')}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="portal-header" onKeyDown={closeOnEscape}>
      {collapsible && <button ref={menuButton} className="patient-menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls={role + '-sidebar'} onClick={() => setMenuPath(menuOpen ? null : pathname)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={menuOpen ? 'M6 6l12 12M6 18 18 6' : 'M4 6h16M4 12h16M4 18h16'} /></svg></button>}
      <Brand /><div className="portal-account"><NotificationBell role={role} /><div className="identity" aria-label={profile.display_name + ', ' + role}><span className="avatar" aria-hidden="true">{role[0].toUpperCase()}</span><span className="identity-description">{profile.display_name}<small>{profile.role}</small></span></div></div>
    </header>
    <aside id={collapsible ? role + '-sidebar' : undefined} className={'sidebar' + (menuOpen ? ' sidebar-open' : '')} onKeyDown={closeOnEscape} onClick={event => { if (event.target.closest('a')) setMenuPath(null); }}><Navigation label={role + ' navigation'} routes={navigationRoutes} /><button className="exit-link" type="button" onClick={signOut}>Log out</button></aside>
    <main id="main-content" tabIndex="-1">{role === 'patient' && <PatientApprovalBanner status={profile.approval_status} />}<Outlet /></main>
    <footer className="portal-footer">Arion Health Portal · Connected to the clinic API</footer>
  </div></NotificationProvider>;
}

