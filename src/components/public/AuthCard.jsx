import arionMedicalLogo from '../../assets/arion-medical-logo.png';

export default function AuthCard({ title, subtitle, children, wide = false }) {
  return <section className={'auth-card' + (wide ? ' auth-card-wide' : '')}>
    <header className="auth-heading"><img className="auth-symbol" src={arionMedicalLogo} alt="" /><h1>{title}</h1><p>{subtitle}</p></header>
    {children}
  </section>;
}

