import { test, expect } from './fixtures/test.js';
import { loginAsPatient } from './helpers/auth.js';
import { formatBookingDate, formatSlot } from '../src/services/dateTimeService.js';
import { appointmentDisplayStatus } from '../src/services/appointmentDisplayStatus.js';

test('v3.0.4 appointment status evidence screenshot', async ({ page, patientScenario, seededPatient }) => {
  const doctor = await patientScenario.createDoctor();
  const slot = await patientScenario.createBookableSlot({ doctor });
  await loginAsPatient(page, seededPatient);
  await page.goto('/patient/book');
  await page.getByLabel('Visit type / service').selectOption('general_consultation');
  await page.getByLabel('Doctor').selectOption(doctor.doctorId);
  await page.getByRole('button', { name: formatBookingDate(slot.date) }).click();
  await page.getByRole('radio', { name: formatSlot(slot.time) }).check();
  await page.getByLabel('Specific reason for visit').selectOption('General health concern');
  await page.getByRole('button', { name: 'Confirm Appointment' }).click();
  await expect(page.getByRole('heading', { name: 'Appointment booked' })).toBeVisible();
  await page.screenshot({ path: 'artifacts/v3.0.4-screenshots/patient-booking-scheduled.png', fullPage: true });

  expect(appointmentDisplayStatus('pending')).toBe('Scheduled');
});

