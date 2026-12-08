import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Staff Portal Invitations is routed and visible in Staff navigation', () => {
  const routes = read('src/app/routes.js');
  const page = read('src/pages/staff/StaffPage.jsx');
  assert.match(routes, /["']path["']:\s*["']\/staff\/portal-invitations["']/);
  assert.match(page, /StaffPortalInvitations/);
});

test('Portal Invitations UI includes privacy-safe statuses and guarded actions', () => {
  const page = read('src/pages/staff/StaffPortalInvitations.jsx');
  const service = read('src/services/staffApiService.js');
  assert.match(page, /masked_email/);
  assert.match(page, /role="alertdialog"/);
  assert.match(page, /disabled=\{Boolean\(pending\)\}/);
  for (const label of ['Not Sent', 'Sent', 'Claimed', 'Expired', 'Failed', 'Unknown']) assert.match(service, new RegExp(label));
  assert.match(service, /sendPortalInvitation/);
  assert.match(service, /resendPortalInvitationFromList/);
  assert.match(service, /retryPortalInvitation/);
});

test('Portal Invitations API uses bounded search, status, pagination, and safe actions', () => {
  const validation = read('server/src/validation/staffOperationsValidation.js');
  const routes = read('server/src/routes/staffOperationsRoutes.js');
  const repository = read('src/repositories/staffApiRepository.js');
  assert.match(validation, /PORTAL_INVITATION_STATUSES/);
  assert.match(validation, /validatePortalInvitationsQuery/);
  assert.match(validation, /validatePortalInvitationAction/);
  assert.match(routes, /portal-invitations/);
  assert.match(repository, /getPortalInvitations/);
  assert.match(repository, /portalInvitationAction/);
  assert.doesNotMatch(repository, /token|otp_hash|token_hash/);
});
