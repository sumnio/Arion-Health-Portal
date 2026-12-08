import test from 'node:test';
import assert from 'node:assert/strict';
import { appointmentDisplayStatus } from '../src/services/appointmentDisplayStatus.js';

test('appointment display status maps persisted lifecycle states without changing them', () => {
  assert.equal(appointmentDisplayStatus('pending'), 'Scheduled');
  assert.equal(appointmentDisplayStatus('confirmed'), 'Scheduled');
  assert.equal(appointmentDisplayStatus('confirmed', '2026-12-07T01:00:00.000Z'), 'Checked In');
  assert.equal(appointmentDisplayStatus('pending', '2026-12-07T01:00:00.000Z'), 'Scheduled');
  assert.equal(appointmentDisplayStatus('completed'), 'Completed');
  assert.equal(appointmentDisplayStatus('cancelled'), 'Cancelled');
  assert.equal(appointmentDisplayStatus('no_show'), 'No Show');
});
