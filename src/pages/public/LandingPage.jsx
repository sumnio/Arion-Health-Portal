import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import clinicExterior from '../../assets/arion-clinic-exterior.jpg';
import clinicReception from '../../assets/arion-clinic-reception.jpg';

const clinicAddress = '20 Indonesia Street, corner France Street, Better Living Subdivision, Parañaque City, 1700 Metro Manila';
const clinicMapUrl = 'https://www.google.com/maps/place/Arion+Medical+Surgical+Clinic/@14.4838328,121.0312203,17z/data=!3m1!4b1!4m6!3m5!1s0x3397cefe64cfa843:0x46d9ccab0fec5f7a!8m2!3d14.4838328!4d121.0312203!16s%2Fg%2F11bzw05dpn';
const clinicPhotos = [
  {
    src: clinicExterior,
    alt: 'Exterior of Arion Medical Surgical Clinic at the corner of Indonesia and France Streets',
    caption: 'Arion Medical Surgical Clinic',
  },
  {
    src: clinicReception,
    alt: 'Reception area inside Arion Medical Surgical Clinic',
    caption: 'Inside Arion Medical Surgical Clinic',
  },
];
function ContactIcon({ kind }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === 'location'
      ? <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>
      : <path d="M6.7 3.5 9 8l-2 1.6a15.8 15.8 0 0 0 7.4 7.4l1.6-2 4.5 2.3-.9 3.2a2 2 0 0 1-2.1 1.4C9.3 20.8 3.2 14.7 2.1 6.5a2 2 0 0 1 1.4-2.1l3.2-.9Z" />}
  </svg>;
}
export default function LandingPage() {
  const [activeClinicPhoto, setActiveClinicPhoto] = useState(0);

  useEffect(() => {
    const rotation = window.setInterval(() => {
      setActiveClinicPhoto((current) => (current + 1) % clinicPhotos.length);
    }, 5000);

    return () => window.clearInterval(rotation);
  }, []);

  const showClinicPhoto = (index) => setActiveClinicPhoto(index);

  return <div className="landing-content">
    <section className="landing-hero" aria-labelledby="welcome-title">
      <div className="hero-copy">
        <h1 id="welcome-title">Welcome to Arion Health Portal</h1>
        <p className="hero-lead">Book appointments and securely access your clinic information in one place.</p>
        <div className="hero-actions"><Link className="public-button primary" to="/patient/book">Book an Appointment <span aria-hidden="true">→</span></Link><Link className="public-button secondary" to="/login">Login</Link></div>
      </div>
      <figure className="hero-art clinic-photo-carousel" aria-roledescription="carousel" aria-label="Arion Medical Surgical Clinic photos">
        <div className="clinic-photo-slides" aria-live="off">
          {clinicPhotos.map((photo, index) => <img
            key={photo.src}
            className={`clinic-photo-slide${index === activeClinicPhoto ? ' is-active' : ''}`}
            src={photo.src}
            alt={index === activeClinicPhoto ? photo.alt : ''}
            aria-hidden={index !== activeClinicPhoto}
          />)}
        </div>
        <figcaption>{clinicPhotos[activeClinicPhoto].caption}</figcaption>
        <div className="clinic-carousel-controls">
          {clinicPhotos.map((photo, index) => <button
            key={photo.src}
            type="button"
            className={index === activeClinicPhoto ? 'is-active' : ''}
            aria-label={`Show clinic photo ${index + 1}`}
            aria-current={index === activeClinicPhoto ? 'true' : undefined}
            onClick={() => showClinicPhoto(index)}
          />)}
        </div>
      </figure>
    </section>
    <section className="clinic-contact-strip" aria-labelledby="clinic-location-title">
      <div className="clinic-contact-name"><span className="contact-icon"><ContactIcon kind="location" /></span><h2 id="clinic-location-title">Arion Medical Surgical Clinic</h2></div>
      <address>{clinicAddress}</address>
      <a className="clinic-contact-phone" href="tel:+63288210577"><span className="contact-icon"><ContactIcon kind="phone" /></span><span><small>Call the Clinic</small>(02) 8821 0577</span></a>
      <a className="public-button secondary" href={clinicMapUrl} target="_blank" rel="noreferrer">Get Directions <span aria-hidden="true">↗</span></a>
    </section>
  </div>;
}

