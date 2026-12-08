import { test, expect } from '../fixtures/test.js';
import { loginAsPatient, loginAsStaff } from '../helpers/auth.js';

test('Staff can search, filter, and confirm a portal invitation action', async ({ page, seededStaff, staffScenario }) => {
  const walkIn = await staffScenario.createGuestPatient({ portal_email: 'synthetic.walkin@example.invalid' });
  await loginAsStaff(page, seededStaff);
  await page.goto('/staff/portal-invitations');
  await expect(page.getByRole('heading', { name: 'Portal Invitations' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Portal invitation list' }).getByText('Not Sent', { exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search patients' }).fill('E2E Walkin');
  await expect(page.getByText('1 eligible Patient', { exact: true })).toBeVisible();
  await page.getByLabel('Status').selectOption('not_sent');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Send portal invitation?');
  await page.getByRole('button', { name: 'Confirm Send' }).click();
  await expect(page.getByRole('status')).toContainText('invitation accepted');
  await page.getByLabel('Status').selectOption('all');
  await expect(page.getByRole('region', { name: 'Portal invitation list' }).getByText('Sent', { exact: true })).toBeVisible();
  void walkIn;
});

test('non-Staff users cannot open the Staff Portal Invitations page', async ({ page, seededPatient }) => {
  await loginAsPatient(page, seededPatient);
  await page.goto('/staff/portal-invitations');
  await expect(page).toHaveURL('/unauthorized');
  await expect(page.getByRole('heading', { name: 'Access not allowed' })).toBeVisible();
});
