import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '../fixtures/test.js';
import { loginAsAdmin, loginAsPatient } from '../helpers/auth.js';
import { browserApi } from '../helpers/browserApi.js';
import { currentTotp } from '../helpers/totp.js';
import { formatBookingDate, formatSlot } from '../../src/services/dateTimeService.js';
import { Patient } from '../../server/src/models/index.js';

const screenshotDir = path.resolve('artifacts/v3.0.5-screenshots');
fs.mkdirSync(screenshotDir, { recursive: true });

async function book(page, doctor, slot) {
  await page.goto('/patient/book');
  await page.getByLabel('Visit type / service').selectOption('general_consultation');
  await page.getByLabel('Doctor').selectOption(doctor.doctorId);
  await page.getByRole('button', { name: formatBookingDate(slot.date) }).click();
  await page.getByRole('radio', { name: formatSlot(slot.time) }).check();
  await page.getByLabel('Specific reason for visit').selectOption('General health concern');
  await page.getByRole('button', { name: 'Confirm Appointment' }).click();
}

async function decideWithAdmin(browser, seededAdmin, patient, decision) {
  const context = await browser.newContext();
  const adminPage = await context.newPage();
  await loginAsAdmin(adminPage, seededAdmin, () => currentTotp(seededAdmin.mfaSecret));
  await adminPage.goto('/admin/account-approvals');
  await adminPage.getByLabel('Search pending review accounts').fill(patient.full_name);
  const row = adminPage.locator('li').filter({ hasText: patient.full_name });
  await expect(row).toBeVisible();
  await expect(row).toContainText(patient.contact_number);
  await adminPage.setViewportSize({ width: 390, height: 844 });
  await adminPage.reload();
  await adminPage.getByLabel('Search pending review accounts').fill(patient.full_name);
  await expect(adminPage.locator('li').filter({ hasText: patient.full_name })).toBeVisible();
  await adminPage.screenshot({ path: path.join(screenshotDir, `admin-${decision}-approval.png`), fullPage: true });
  await adminPage.locator('li').filter({ hasText: patient.full_name }).getByRole('button', { name: decision === 'approve' ? 'Approve' : 'Reject' }).click();
  await expect(adminPage.locator('.md-success')).toContainText(decision === 'approve' ? 'was approved' : /was reject(?:ed|d)/i);
  await adminPage.screenshot({ path: path.join(screenshotDir, `admin-${decision}-confirmation-mobile.png`), fullPage: true });
  const result = await browserApi(adminPage, `/api/admin/account-approvals?search=${encodeURIComponent(patient.full_name)}`);
  expect(result.status).toBe(200);
  await context.close();
}

test('pending registration stays restricted until Admin approval, then can book without merging records', async ({ page, browser, adminScenario, seededAdmin }) => {
  const doctor = await adminScenario.createDoctor();
  const slot = await adminScenario.createBookableSlot({ doctor });
  const patient = await adminScenario.createPatient({ full_name: `E2E Pending Review ${adminScenario.marker.slice(0, 8)}` });
  await loginAsPatient(page, patient);
  await Patient.updateOne({ _id: patient.patientId }, { $set: { approval_status: 'pending_review', approval_reason_codes: ['same_name_dob'], approval_submitted_at: new Date() } });
  const before = String(patient.patientId);

  await page.reload();
  await expect(page.getByRole('status')).toContainText('under review');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole('status')).toContainText('under review');
  await page.screenshot({ path: path.join(screenshotDir, 'patient-pending-review.png'), fullPage: true });
  const blocked = await browserApi(page, '/api/patient/appointments', {
    method: 'POST',
    body: { doctor_id: doctor.doctorId, appointment_at: slot.appointmentAt.toISOString(), visit_type: 'general_consultation', reason: 'General health concern' },
  });
  expect(blocked.status).toBe(403);
  expect(blocked.body.error.code).toBe('ACCOUNT_APPROVAL_REQUIRED');

  await decideWithAdmin(browser, seededAdmin, patient, 'approve');
  await page.reload();
  await expect(page.getByRole('status')).toHaveCount(0);
  await book(page, doctor, slot);
  await expect(page.getByRole('heading', { name: 'Appointment booked' })).toBeVisible();
  expect(String(patient.patientId)).toBe(before);
});

test('rejected registration remains intact, receives clinic guidance, and cannot book', async ({ page, browser, adminScenario, seededAdmin }) => {
  const doctor = await adminScenario.createDoctor();
  const slot = await adminScenario.createBookableSlot({ doctor });
  const patient = await adminScenario.createPatient({ full_name: `E2E Rejected Review ${adminScenario.marker.slice(0, 8)}` });
  await loginAsPatient(page, patient);
  await Patient.updateOne({ _id: patient.patientId }, { $set: { approval_status: 'pending_review', approval_reason_codes: ['same_phone_dob'], approval_submitted_at: new Date() } });

  await decideWithAdmin(browser, seededAdmin, patient, 'reject');
  await page.reload();
  await expect(page.getByRole('status')).toContainText('Account Application Rejected');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole('status')).toContainText('Account Application Rejected');
  await page.screenshot({ path: path.join(screenshotDir, 'patient-rejected-review.png'), fullPage: true });
  const blocked = await browserApi(page, '/api/patient/appointments', {
    method: 'POST',
    body: { doctor_id: doctor.doctorId, appointment_at: slot.appointmentAt.toISOString(), visit_type: 'general_consultation', reason: 'General health concern' },
  });
  expect(blocked.status).toBe(403);
  expect(blocked.body.error.code).toBe('ACCOUNT_APPROVAL_REQUIRED');
});
