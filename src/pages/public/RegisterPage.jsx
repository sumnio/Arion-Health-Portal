import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthCard from '../../components/public/AuthCard.jsx';
import FormField from '../../components/public/FormField.jsx';
import { useAuth } from '../../auth/AuthContext.jsx';
import { philippineMobileInput, philippineMobileInputAttributes, validatePhilippineMobile } from '../../services/phoneNumber.js';
import StructuredAddressFields from '../../components/address/StructuredAddressFields.jsx';
import PasswordRequirements from '../../components/public/PasswordRequirements.jsx';
import { isPasswordPolicyValid } from '../../services/passwordPolicy.js';

export default function RegisterPage() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [address, setAddress] = useState({});
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const { register } = useAuth();
  const navigate = useNavigate();
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setError('');
    const values = Object.fromEntries(new FormData(form));
    const validationError = validatePhilippineMobile(values.contact_number);
    if (validationError) { setPhoneError(validationError); return; }
    setBusy(true);
    try {
      if (!isPasswordPolicyValid(password)) throw new Error('Password does not meet the requirements below.');
      if (password !== confirmPassword) throw new Error('Passwords do not match.');
      const result = await register({ ...values, address });
      navigate('/verify-email', {
        replace: true,
        state: { maskedEmail: result.masked_email },
      });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <AuthCard title="Create Your Account" subtitle="Enter your details to create your Arion Health Portal account." wide>
    <>
      <form onSubmit={submit}>
        <FormField label="Full Name" name="display_name" placeholder="e.g. Alex Santos" autoComplete="name" required />
        <div className="form-grid">
          <FormField label="Email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
          <div><FormField label="Phone Number" name="contact_number" placeholder="09XX XXX XXXX" required value={phone} aria-invalid={!!phoneError} {...philippineMobileInputAttributes} onChange={event => { const next = philippineMobileInput(event.target.value); if (next.accepted) setPhone(next.value); setPhoneError(''); }} onBlur={() => setPhoneError(validatePhilippineMobile(phone))} />{phoneError && <p className="form-error" role="alert">{phoneError}</p>}</div>
          <FormField label="Date of Birth" name="dob" type="date" max={today} autoComplete="bday" required />
          <FormField label="Sex" name="sex" defaultValue="" required><option value="" disabled>Select</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></FormField>
          <FormField label="Password" name="password" type="password" placeholder="Create a password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} required />
          <FormField label="Confirm Password" name="confirmPassword" type="password" placeholder="Confirm your password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required />
          <PasswordRequirements password={password} />
        </div>
        <StructuredAddressFields value={address} onChange={setAddress} idPrefix="registration-address" />
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="public-button primary full-width" disabled={busy} type="submit">{busy ? 'Creating account…' : 'Create Account'}</button>
      </form>
    </>
    <p className="auth-switch">Already have an account? <Link to="/login">Login here</Link></p>
  </AuthCard>;
}

