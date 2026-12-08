import test from 'node:test';
import assert from 'node:assert/strict';
import { createStaffOperationsService } from '../src/services/staffOperationsService.js';

const clinic = { timeZone: 'Asia/Manila' };
const base = { _id: '507f1f77bcf86cd799439011', full_name: 'Walk In Patient', portal_email: 'WalkIn@Example.com', user_profile_id: null, account_status: null };
const serviceFor = (result) => createStaffOperationsService({
  repository: { async listPortalInvitations(filters) { result.received = filters; return result; } },
  clinic, now: () => new Date('2026-12-07T03:00:00.000Z'),
});

test('portal invitation listing derives all statuses, precedence, summary counts, and safe projections', async () => {
  const result = {
    items: [
      { ...base, invitation_status: 'not_sent' },
      { ...base, _id: '507f1f77bcf86cd799439012', invitation_status: 'sent', latest_invitation: { email: 'sent@example.com', sent_at: '2026-12-06T00:00:00Z', expires_at: '2026-12-08T00:00:00Z', created_at: '2026-12-05T00:00:00Z' } },
      { ...base, _id: '507f1f77bcf86cd799439013', invitation_status: 'claimed', user_profile_id: '507f1f77bcf86cd799439099', account_status: 'active' },
      { ...base, _id: '507f1f77bcf86cd799439014', invitation_status: 'expired', latest_invitation: { email: 'expired@example.com', expires_at: '2026-12-01T00:00:00Z' } },
      { ...base, _id: '507f1f77bcf86cd799439015', invitation_status: 'failed', latest_invitation: { email: 'failed@example.com', failed_at: '2026-12-06T00:00:00Z' } },
      { ...base, _id: '507f1f77bcf86cd799439016', invitation_status: 'unknown', latest_invitation: { email: 'legacy@example.com' } },
    ],
    summary: [{ _id: 'not_sent', count: 1 }, { _id: 'sent', count: 1 }, { _id: 'claimed', count: 1 }, { _id: 'expired', count: 1 }, { _id: 'failed', count: 1 }, { _id: 'unknown', count: 1 }],
  };
  const output = await serviceFor(result).portalInvitations({ search: 'walk', status: 'all', page: 1, limit: 10 });
  assert.deepEqual(output.items.map(item => item.status), ['not_sent', 'sent', 'claimed', 'expired', 'failed', 'unknown']);
  assert.deepEqual(output.summary, { total_eligible: 6, pending: 2, claimed: 1, needing_action: 3 });
  assert.equal(output.items[1].masked_email, 's***@example.com');
  assert.equal(output.items[0].actions.send, true);
  assert.equal(output.items[2].actions.send, false);
  assert.equal(output.items[4].actions.retry, true);
  assert.equal(JSON.stringify(output).includes('token'), false);
  assert.equal(JSON.stringify(output).includes('hash'), false);
});

test('portal invitation listing forwards bounded search, status, and pagination to the repository', async () => {
  const result = { items: [], summary: [] };
  const service = serviceFor(result);
  await service.portalInvitations({ search: 'Alex', status: 'failed', page: 2, limit: 10 });
  assert.deepEqual(result.received, { search: 'Alex', status: 'failed', page: 2, limit: 10, now: new Date('2026-12-07T03:00:00.000Z') });
});

test('portal invitation listing reports page count and filtered totals beyond one page', async () => {
  const items = Array.from({ length: 11 }, (_, index) => ({ ...base, _id: `507f1f77bcf86cd7994390${String(index + 20).padStart(2, '0')}`, invitation_status: 'sent', latest_invitation: { email: `patient${index}@example.com` } }));
  const output = await serviceFor({ items: items.slice(0, 10), summary: [{ _id: 'sent', count: 11 }] }).portalInvitations({ search: '', status: 'sent', page: 1, limit: 10 });
  assert.equal(output.total, 11);
  assert.equal(output.page_count, 2);
  assert.equal(output.items.length, 10);
  assert.equal(output.summary.pending, 11);
});
