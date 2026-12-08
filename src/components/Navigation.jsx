import { NavLink } from 'react-router-dom';
export default function Navigation({ routes, label }) {
  return <nav aria-label={label}>{routes.map(({ path, title, disabled, disabledDescription }) => disabled
    ? <span key={path} className="nav-link nav-link-disabled" aria-disabled="true" title={disabledDescription}>{title}</span>
    : <NavLink key={path} to={path} end={path === '/' || path.endsWith('/patients')} className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>{title}</NavLink>)}</nav>;
}

