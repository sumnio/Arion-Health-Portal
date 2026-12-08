import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { createAuthModule } from '../src/services/authModule.js';
import { createEmailModule } from '../src/services/emailModule.js';
import {
  AuthAccount,
  EmailVerificationChallenge,
  Patient,
  UserProfile,
} from '../src/models/index.js';
import { getE2eRuntimeConfig, loadE2eEnvironment } from '../scripts/e2eEnvironment.js';

const runtime = getE2eRuntimeConfig(loadE2eEnvironment());
const appOptions = {
  ...runtime,
  nodeEnv: 'test',
  registerRateLimitMax: 100,
  verificationAttemptRateLimitMax: 100,
  verificationResendRateLimitMax: 100,
};

let servers;
let apps;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function registration({ marker, email, fullName, phone, dob }) {
  return {
    email,
    password: `E2e!Concurrency-${marker}`,
    display_name: fullName,
    full_name: fullName,
    contact_number: phone,
    dob,
    sex: 'other',
    address: {
      region_code: '1300000000',
      province_code: null,
      city_municipality_code: '1381000000',
      barangay_code: '1381000001',
      address_line: `Concurrency ${marker} Street`,
    },
    emergency_contact_name: null,
    emergency_contact_number: null,
    emergency_contact_relationship: null,
    allergies: [],
  };
}

function cookieOf(response) {
  const raw = response.headers.get('set-cookie') ?? '';
  const match = raw.match(/arion_email_verification=([^;,]+)/);
  return match ? `arion_email_verification=${match[1]}` : null;
}

function codeFrom(delivery) {
  return delivery?.text?.match(/\b\d{6}\b/)?.[0] ?? null;
}

async function request(base, path, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let parsed = null;
  try { parsed = await response.json(); } catch { /* no body */ }
  return { response, body: parsed };
}

async function listen(app) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function registerOn(instance, body) {
  const result = await request(instance.base, '/api/auth/register', { method: 'POST', body });
  return { ...result, cookie: cookieOf(result.response) };
}

async function verifyOn(instance, registrationResult, code) {
  return request(instance.base, '/api/auth/verify-email', {
    method: 'POST',
    body: { code },
    cookie: registrationResult.cookie,
  });
}

function deliveryFor(instance, email) {
  return [...instance.deliveries].reverse().find((item) => item.to === email);
}

async function patientsFor(marker) {
  return Patient.find({ full_name: new RegExp(`^E2E Concurrency ${escapeRegex(marker)}`, 'i') })
    .select('full_name contact_number dob approval_status approval_reason_codes user_profile_id')
    .lean();
}

async function cleanup(marker) {
  const profilePattern = new RegExp(`^E2E Concurrency ${escapeRegex(marker)}`, 'i');
  const emailPattern = new RegExp(`^e2e-concurrency-${escapeRegex(marker)}-`, 'i');
  const profiles = await UserProfile.find({ display_name: profilePattern }).select('_id').lean();
  const accounts = await AuthAccount.find({
    $or: [{ email: emailPattern }, { user_profile_id: { $in: profiles.map((item) => item._id) } }],
  }).select('_id user_profile_id').lean();
  const accountIds = accounts.map((item) => item._id);
  const profileIds = [...new Set([...profiles.map((item) => String(item._id)), ...accounts.map((item) => String(item.user_profile_id))])];
  await EmailVerificationChallenge.deleteMany({ account_id: { $in: accountIds } });
  await Patient.deleteMany({ user_profile_id: { $in: profileIds } });
  await AuthAccount.deleteMany({ _id: { $in: accountIds } });
  await UserProfile.deleteMany({ _id: { $in: profileIds } });
}

before(async () => {
  if (!runtime.mongoUri.toLowerCase().includes('e2e')) throw new Error('Refusing to run concurrency tests outside an E2E database.');
  await connectDatabase(runtime.mongoUri);
  apps = [0, 1].map(() => {
    const deliveries = [];
    const emailModule = createEmailModule(
      { emailProvider: 'fake', appBaseUrl: runtime.appBaseUrl },
      { capture: deliveries },
    );
    const authModule = createAuthModule({
      authSecret: runtime.authSecret,
      mfaEncryptionKey: runtime.mfaEncryptionKey,
      accountTokenHmacSecret: runtime.accountTokenHmacSecret || 'e2e-concurrency-token-secret',
      nodeEnv: 'test',
      emailModule,
    });
    return { app: createApp(appOptions, { authModule }), deliveries };
  });
  servers = await Promise.all(apps.map(async (item) => ({ ...item, ...(await listen(item.app)) })));
});

after(async () => {
  await Promise.all((servers ?? []).map(({ server }) => new Promise((resolve) => server.close(resolve))));
  await disconnectDatabase();
});

test('concurrent name+DOB registration and verification cannot both auto-approve', async () => {
  const marker = randomUUID();
  try {
    const name = `E2E Concurrency ${marker}`;
    const first = registration({ marker, email: `e2e-concurrency-${marker}-a@example.invalid`, fullName: name, phone: '09171234567', dob: '1990-01-15' });
    const second = registration({ marker, email: `e2e-concurrency-${marker}-b@example.invalid`, fullName: `  ${name.toLowerCase()} `, phone: '09181234567', dob: '1990-01-15' });
    const created = await Promise.all([registerOn(servers[0], first), registerOn(servers[1], second)]);
    assert.deepEqual(created.map((item) => item.response.status).sort(), [201, 201]);
    const verified = await Promise.all(created.map((item, index) => verifyOn(servers[index], item, codeFrom(deliveryFor(servers[index], [first, second][index].email)))));
    assert.ok(verified.every((item) => item.response.status === 200));
    const records = await patientsFor(marker);
    assert.equal(records.length, 2);
    assert.ok(records.some((item) => item.approval_status === 'pending_review'));
    assert.ok(records.filter((item) => item.approval_status === 'approved').length <= 1);
  } finally { await cleanup(marker); }
});

test('concurrent phone+DOB registration and verification cannot both auto-approve', async () => {
  const marker = randomUUID();
  try {
    const first = registration({ marker, email: `e2e-concurrency-${marker}-a@example.invalid`, fullName: `E2E Concurrency ${marker} A`, phone: '09171234567', dob: '1991-02-16' });
    const second = registration({ marker, email: `e2e-concurrency-${marker}-b@example.invalid`, fullName: `E2E Concurrency ${marker} B`, phone: '09171234567', dob: '1991-02-16' });
    const created = await Promise.all([registerOn(servers[0], first), registerOn(servers[1], second)]);
    assert.deepEqual(created.map((item) => item.response.status).sort(), [201, 201]);
    const verified = await Promise.all(created.map((item, index) => verifyOn(servers[index], item, codeFrom(deliveryFor(servers[index], [first, second][index].email)))));
    assert.ok(verified.every((item) => item.response.status === 200));
    const records = await patientsFor(marker);
    assert.equal(records.length, 2);
    assert.ok(records.some((item) => item.approval_status === 'pending_review'));
  } finally { await cleanup(marker); }
});

test('matching name only and matching phone only remain eligible for automatic approval', async () => {
  const marker = randomUUID();
  try {
    const cases = [
      [
        registration({ marker, email: `e2e-concurrency-${marker}-name-a@example.invalid`, fullName: `E2E Concurrency ${marker} Name`, phone: '09171234567', dob: '1992-03-17' }),
        registration({ marker, email: `e2e-concurrency-${marker}-name-b@example.invalid`, fullName: `e2e concurrency ${marker} name`, phone: '09181234567', dob: '1993-03-18' }),
      ],
      [
        registration({ marker, email: `e2e-concurrency-${marker}-phone-a@example.invalid`, fullName: `E2E Concurrency ${marker} Phone A`, phone: '09191234567', dob: '1994-04-19' }),
        registration({ marker, email: `e2e-concurrency-${marker}-phone-b@example.invalid`, fullName: `E2E Concurrency ${marker} Phone B`, phone: '09191234567', dob: '1995-05-20' }),
      ],
    ];
    for (const pair of cases) {
      const created = await Promise.all([registerOn(servers[0], pair[0]), registerOn(servers[1], pair[1])]);
      assert.deepEqual(created.map((item) => item.response.status).sort(), [201, 201]);
      const verified = await Promise.all(created.map((item, index) => verifyOn(servers[index], item, codeFrom(deliveryFor(servers[index], pair[index].email)))));
      assert.ok(verified.every((item) => item.response.status === 200));
    }
    const records = await patientsFor(marker);
    assert.equal(records.length, 4);
    assert.ok(records.every((item) => item.approval_status === 'approved'));
  } finally { await cleanup(marker); }
});

test('duplicate registered email allows one account and leaves no orphan profile or patient', async () => {
  const marker = randomUUID();
  try {
    const email = `e2e-concurrency-${marker}-same@example.invalid`;
    const first = registration({ marker, email, fullName: `E2E Concurrency ${marker} Email A`, phone: '09171234567', dob: '1990-01-15' });
    const second = registration({ marker, email: email.toUpperCase(), fullName: `E2E Concurrency ${marker} Email B`, phone: '09181234567', dob: '1991-01-16' });
    const results = await Promise.all([registerOn(servers[0], first), registerOn(servers[1], second)]);
    assert.deepEqual(results.map((item) => item.response.status).sort(), [201, 409]);
    assert.equal(await AuthAccount.countDocuments({ email }), 1);
    assert.equal(await UserProfile.countDocuments({ display_name: new RegExp(`^E2E Concurrency ${escapeRegex(marker)}`, 'i') }), 1);
    assert.equal(await Patient.countDocuments({ full_name: new RegExp(`^E2E Concurrency ${escapeRegex(marker)}`, 'i') }), 1);
  } finally { await cleanup(marker); }
});

test('same-account concurrent verification consumes one OTP and creates no duplicate patient', async () => {
  const marker = randomUUID();
  try {
    const body = registration({ marker, email: `e2e-concurrency-${marker}-verify@example.invalid`, fullName: `E2E Concurrency ${marker} Verify`, phone: '09171234567', dob: '1990-01-15' });
    const created = await registerOn(servers[0], body);
    assert.equal(created.response.status, 201);
    const code = codeFrom(deliveryFor(servers[0], body.email));
    const results = await Promise.all([verifyOn(servers[0], created, code), verifyOn(servers[1], created, code)]);
    assert.equal(results.filter((item) => item.response.status === 200).length, 1);
    assert.equal(await AuthAccount.countDocuments({ email: body.email }), 1);
    assert.equal(await Patient.countDocuments({ full_name: body.full_name }), 1);
  } finally { await cleanup(marker); }
});

test('concurrent verification of potentially duplicate accounts preserves manual review', async () => {
  const marker = randomUUID();
  try {
    const pair = [
      registration({ marker, email: `e2e-concurrency-${marker}-conflict-a@example.invalid`, fullName: `E2E Concurrency ${marker} Conflict`, phone: '09171234567', dob: '1990-01-15' }),
      registration({ marker, email: `e2e-concurrency-${marker}-conflict-b@example.invalid`, fullName: `e2e concurrency ${marker} conflict`, phone: '09181234567', dob: '1990-01-15' }),
    ];
    const created = await Promise.all([registerOn(servers[0], pair[0]), registerOn(servers[1], pair[1])]);
    const results = await Promise.all(created.map((item, index) => verifyOn(servers[index], item, codeFrom(deliveryFor(servers[index], pair[index].email)))));
    assert.ok(results.every((item) => item.response.status === 200));
    const records = await patientsFor(marker);
    assert.equal(records.length, 2);
    assert.ok(records.some((item) => item.approval_status === 'pending_review'));
    assert.equal(new Set(records.map((item) => String(item.user_profile_id))).size, 2);
  } finally { await cleanup(marker); }
});
