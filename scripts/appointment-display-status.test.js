import test from 'node:test';
import assert from 'node:assert/strict';
import { appointmentDisplayStatus } from '../src/services/appointmentDisplayStatus.js';

test('appointment display status maps lifecycle states without changing persisted values', () => {
  assert.equal(appointmentDisplayStatus('pending'), 'Scheduled');
  assert.equal(appointmentDisplayStatus('confirmed'), 'Scheduled');
  assert.equal(appointmentDisplayStatus('confirmed', '2026-12-07T08:00:00Z'), 'Checked In');
  assert.equal(appointmentDisplayStatus('pending', '2026-12-07T08:00:00Z'), 'Scheduled');
  assert.equal(appointmentDisplayStatus('completed', '2026-12-07T08:00:00Z'), 'Completed');
  assert.equal(appointmentDisplayStatus('cancelled', '2026-12-07T08:00:00Z'), 'Cancelled');
  assert.equal(appointmentDisplayStatus('no_show', '2026-12-07T08:00:00Z'), 'No Show');
});
