import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService } from '../src/services/authService.js';
import { createPatientService } from '../src/services/patientService.js';
import { createAppointmentService } from '../src/services/appointmentService.js';
import { createAdminAccountService } from '../src/services/adminAccountService.js';
import { createPwdVerificationService } from '../src/services/pwdVerificationService.js';

const input = {
  email: 'new@example.com', password: 'ValidPassword!123', display_name: 'Alex Santos',
  full_name: 'Alex Santos', contact_number: '09171234567', dob: new Date('2000-01-01'),
  sex: 'F', address: null, emergency_contact_name: null, emergency_contact_number: null,
  emergency_contact_relationship: null, allergies: [],
};

test('new registrations carry pending approval and approve automatically only after verification', async () => {
  let created;
  let approved = 0;
  const repository = {
    async findAccountByEmail() { return null; },
    async findUnlinkedPatientCandidate() { return null; },
    async findPotentialDuplicatePatients() { return []; },
    async createPatientRegistration(data) { created = data; return { account: { _id: 'account-1' }, profile: { role: 'patient' } }; },
    async autoApprovePatientAfterVerification() { approved += 1; },
  };
  const accountSecurity = {
    async createRegistrationVerificationChallenge() { return { challenge: { _id: 'challenge-1' }, code: '123456', sessionToken: 'x'.repeat(43) }; },
    async verifyRegistrationCode() { return { valid: true, record: { account: { _id: 'account-1' } } }; },
  };
  const service = createAuthService({ repository, passwords: { hash: async () => 'hash' }, accountSecurity, email: { sendRegistrationVerificationEmail: async () => {} } });
  const result = await service.registerPatient(input);
  assert.equal(result.status, 'EMAIL_VERIFICATION_REQUIRED');
  assert.equal(created.approval_status, 'pending_review');
  assert.deepEqual(created.approval_reason_codes, []);
  await service.verifyEmail('x'.repeat(43), '123456');
  assert.equal(approved, 1);
});

test('pending and rejected Patients can view but cannot change any profile field or book', async () => {
  const patient = { _id: 'patient-1', approval_status: 'pending_review', full_name: 'Alex', dob: new Date('2000-01-01'), sex: 'F', contact_number: '09171234567', allergies: [] };
  const patientService = createPatientService({ repository: {
    async findByUserProfileId() { return patient; },
    async updateByUserProfileId() { throw new Error('must not update'); },
  } });
  for (const updates of [{ full_name: 'Changed' }, { allergies: ['Peanuts'] }, { address: { address_line: 'New address' } }]) {
    await assert.rejects(() => patientService.updateOwnProfile('profile-1', updates), (error) => error.code === 'ACCOUNT_APPROVAL_REQUIRED');
  }
  const appointmentService = createAppointmentService({
    patientService,
    repository: { doctorExists: async () => true },
    bookingAvailabilityService: null,
  });
  await assert.rejects(() => appointmentService.createForPatient('profile-1', {}), (error) => error.code === 'ACCOUNT_APPROVAL_REQUIRED');
});

test('pending and rejected Patients cannot submit PWD verification', async () => {
  for (const approval_status of ['pending_review', 'rejected']) {
    const service = createPwdVerificationService({
      repository: { async findPatientByUserProfileId() { return { _id: 'patient-1', approval_status }; } },
      storage: { async upload() { throw new Error('must not upload'); } },
    });
    await assert.rejects(
      () => service.submitOwn('profile-1', {}, { front: [{ originalname: 'front.jpg' }], back: [{ originalname: 'back.jpg' }] }),
      (error) => error.code === 'ACCOUNT_APPROVAL_REQUIRED',
    );
  }
});

test('legacy Patients without approval metadata remain approved', async () => {
  const patientService = createPatientService({ repository: { async findByUserProfileId() { return { _id: 'p1', full_name: 'Legacy', dob: new Date('2000-01-01'), sex: 'F', contact_number: '09171234567' }; } } });
  assert.equal((await patientService.getOwnProfile('profile-1')).approval_status, 'approved');
});

test('duplicate review signals distinguish name+DOB and phone+DOB without blocking name-only or phone-only matches', async () => {
  const cases = [
    [{ full_name: 'Alex Santos', contact_number: '09170000001', dob: new Date('2000-01-01') }, ['name_dob_match']],
    [{ full_name: 'Different Name', contact_number: '09170000002', dob: new Date('2000-01-01') }, ['phone_dob_match']],
    [{ full_name: 'Alex Santos', contact_number: '09170000003', dob: new Date('2000-01-02') }, []],
    [{ full_name: 'Different Name', contact_number: '09170000004', dob: new Date('2000-01-02') }, []],
  ];
  for (const [details, expected] of cases) {
    let created;
    const repository = {
      async findAccountByEmail() { return null; },
      async findUnlinkedPatientCandidate() { return null; },
      async findPotentialDuplicatePatients() {
        return expected.length ? [{ contact_number: expected[0] === 'phone_dob_match' ? details.contact_number : '09999999999', full_name: expected[0] === 'name_dob_match' ? details.full_name : 'Other' }] : [];
      },
      async createPatientRegistration(data) { created = data; return { account: { _id: 'account-duplicate' }, profile: { role: 'patient' } }; },
      async autoApprovePatientAfterVerification() {},
    };
    const service = createAuthService({ repository, passwords: { hash: async () => 'hash' } });
    await service.registerPatient({ ...input, ...details, email: `case-${expected.join('-') || 'none'}@example.com`, password: input.password });
    assert.deepEqual(created.approval_reason_codes, expected);
  }
});

test('concurrent Admin approval and rejection produce one immutable final decision', async () => {
  let decision = null;
  const repository = {
    async decideAccountApproval(_patientId, next, reviewerId, reason) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (decision) return null;
      decision = { approval_status: next, approval_reviewed_by: reviewerId, approval_decision_reason: reason };
      return { _id: 'patient-1', ...decision, full_name: 'Synthetic Patient', contact_number: '09170000001', dob: new Date('2000-01-01'), user_profile_id: null };
    },
  };
  const service = createAdminAccountService({ repository, passwords: { hash: async () => 'hash' } });
  const results = await Promise.allSettled([
    service.decideAccountApproval('507f1f77bcf86cd799439011', 'approved', 'admin-a', 'Separate person'),
    service.decideAccountApproval('507f1f77bcf86cd799439011', 'rejected', 'admin-b', 'Unresolved conflict'),
  ]);
  assert.equal(results.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal(results.filter((item) => item.status === 'rejected')[0].reason.code, 'ACCOUNT_APPROVAL_ALREADY_DECIDED');
  assert.ok(['approved', 'rejected'].includes(decision.approval_status));
});

test('Admin approval listing defaults to pending and supports read-only approved or rejected filters', async () => {
  const calls = [];
  const service = createAdminAccountService({
    repository: {
      async listAccountApprovals(input) { calls.push(input); return { items: [], total: 0, page: input.page, limit: input.limit }; },
    },
    passwords: { hash: async () => 'hash' },
  });
  await service.listAccountApprovals({});
  await service.listAccountApprovals({ status: 'approved' });
  await service.listAccountApprovals({ status: 'rejected' });
  await service.listAccountApprovals({ status: 'invalid' });
  assert.deepEqual(calls.map((item) => item.status), ['pending_review', 'approved', 'rejected', 'pending_review']);
});
