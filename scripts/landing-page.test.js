import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const landingPage = readFileSync(new URL('../src/pages/public/LandingPage.jsx', import.meta.url), 'utf8');
const publicLayout = readFileSync(new URL('../src/layouts/PublicLayout.jsx', import.meta.url), 'utf8');
const publicStyles = readFileSync(new URL('../src/styles/public.css', import.meta.url), 'utf8');

test('landing page keeps the compact hero, clinic carousel, and contact strip', () => {
  assert.match(landingPage, /Book an Appointment/);
  assert.match(landingPage, /clinic-photo-carousel/);
  assert.match(landingPage, /clinic-contact-strip/);
  assert.match(landingPage, /Get Directions/);
  assert.doesNotMatch(landingPage, /landing-highlights/);
  assert.doesNotMatch(landingPage, /<iframe/);
});

test('public landing shell keeps the assistant and responsive navigation support', () => {
  assert.match(publicLayout, /ArionAssistantChat/);
  assert.match(publicLayout, /header-phone/);
  assert.match(publicStyles, /@media \(max-width: 720px\)/);
  assert.match(publicStyles, /landing-shell \.assistant-launcher/);
});
