import { inspectPasswordPolicy, PASSWORD_POLICY } from '../../services/passwordPolicy.js';

const requirements = [
  ['minCharacters', `At least ${PASSWORD_POLICY.minCharacters} characters`],
  ['uppercase', 'At least one uppercase letter'],
  ['lowercase', 'At least one lowercase letter'],
  ['number', 'At least one number'],
  ['special', 'At least one special character'],
];

export default function PasswordRequirements({ password = '', id = 'password-requirements' }) {
  const state = inspectPasswordPolicy(password);
  return <div className="password-requirements" id={id} aria-live="polite">
    <p>Password requirements</p>
    <ul>
      {requirements.map(([key, label]) => <li key={key} className={state[key] ? 'met' : 'unmet'}><span aria-hidden="true">{state[key] ? '✓' : '○'}</span> <span>{label}</span><span className="sr-only">{state[key] ? ' satisfied' : ' not satisfied'}</span></li>)}
    </ul>
    {!state.withinByteLimit && <p className="password-requirements-error" role="alert">Password exceeds the {PASSWORD_POLICY.maxBytes}-byte UTF-8 limit.</p>}
  </div>;
}
