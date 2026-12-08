import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { validatePasswordPolicy } from '../src/validation/passwordPolicy.js';
import { passwordService } from '../src/services/passwordService.js';
import { createAdminAccount } from './createAdmin.js';
import { authRepository } from '../src/repositories/authRepository.js';
import { adminAccountRepository } from '../src/repositories/adminAccountRepository.js';
import {
  AuthAccount,
  Doctor,
  DoctorAvailability,
  DoctorPublishedAvailability,
  Patient,
  Staff,
} from '../src/models/index.js';

const DATABASE = 'arion_health_uat';
const marker = 'UAT Synthetic';

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required; keep it only in server/.env.uat.local.`);
  validatePasswordPolicy(value, { code: 'INVALID_UAT_PASSWORD' });
  return value;
}

function account(email, password, display_name, contact_number) {
  return { email, password, display_name, contact_number };
}

async function ensureRoleAccount(input, role) {
  const existing = await AuthAccount.findOne({ email: input.email }).select('_id').lean();
  if (existing) return { created: false };
  const password_hash = await passwordService.hash(input.password);
  if (role === 'doctor') {
    await adminAccountRepository.createDoctorAccount({
      ...input,
      password_hash,
      specialty: 'General Medicine',
      license_number: `UAT-LIC-${input.email.split('@')[0].slice(-1)}`,
      ptr_number: `UAT-PTR-${input.email.split('@')[0].slice(-1)}`,
    });
  } else {
    await adminAccountRepository.createStaffAccount({ ...input, password_hash });
  }
  return { created: true };
}

async function ensurePatient(input, index) {
  const existing = await AuthAccount.findOne({ email: input.email }).select('_id').lean();
  if (existing) return { created: false };
  await authRepository.createPatientRegistration({
    ...input,
    password_hash: await passwordService.hash(input.password),
    email_verification_required: false,
    email_verified_at: new Date(),
    approval_status: 'approved',
    approval_submitted_at: new Date(),
  });
  return { created: true };
}

async function seedSchedules() {
  const doctors = await Doctor.find({}).populate({ path: 'user_profile_id', match: { display_name: new RegExp(`^${marker} Doctor`) } }).lean();
  const activeDoctors = doctors.filter((item) => item.user_profile_id);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  for (const doctor of activeDoctors) {
    for (const day of [1, 2, 3, 4, 5]) {
      await DoctorAvailability.updateOne(
        { doctor_id: doctor._id, day_of_week: day, start_time: '08:00' },
        { $setOnInsert: { doctor_id: doctor._id, day_of_week: day, start_time: '08:00', end_time: '17:00', is_active: true } },
        { upsert: true },
      );
    }
    for (let offset = 1; offset <= 14; offset += 1) {
      const date = new Date(today);
      date.setUTCDate(date.getUTCDate() + offset);
      if ([0, 6].includes(date.getUTCDay())) continue;
      await DoctorPublishedAvailability.updateOne(
        { doctor_id: doctor._id, availability_date: date, start_time: '08:00' },
        { $setOnInsert: { doctor_id: doctor._id, availability_date: date, start_time: '08:00', end_time: '17:00', repeat_weekly: false } },
        { upsert: true },
      );
    }
  }
}

async function main() {
  if (process.env.MONGODB_DB_NAME !== DATABASE) throw new Error(`Refusing to seed: MONGODB_DB_NAME must be ${DATABASE}.`);
  const passwords = {
    admin: required('UAT_ADMIN_PASSWORD'),
    staff: required('UAT_STAFF_PASSWORD'),
    doctor: required('UAT_DOCTOR_PASSWORD'),
    patient: required('UAT_PATIENT_PASSWORD'),
  };
  const admin = await createAdminAccount(account('uat-admin@example.invalid', passwords.admin, `${marker} Admin`, '09170000001'));
  const staff = await Promise.all([1, 2].map((index) => ensureRoleAccount(account(`uat-staff-${index}@example.invalid`, passwords.staff, `${marker} Staff ${index}`, `0917000000${index + 1}`), 'staff')));
  const doctors = await Promise.all([1, 2].map((index) => ensureRoleAccount(account(`uat-doctor-${index}@example.invalid`, passwords.doctor, `${marker} Doctor ${index}`, `0917000000${index + 3}`), 'doctor')));
  const patients = await Promise.all([1, 2].map((index) => ensurePatient({
    email: `uat-patient-${index}@example.invalid`,
    password: passwords.patient,
    display_name: `${marker} Patient ${index}`,
    full_name: `${marker} Patient ${index}`,
    contact_number: `0917000000${index + 5}`,
    dob: new Date(`199${index}-01-15T00:00:00.000Z`),
    sex: 'other',
    address: { region_code: '1300000000', province_code: null, city_municipality_code: '1381000000', barangay_code: '1381000001', address_line: `${index} UAT Street` },
    emergency_contact_name: null,
    emergency_contact_number: null,
    emergency_contact_relationship: null,
    allergies: [],
  }, index)));
  await seedSchedules();
  console.log(JSON.stringify({ database: DATABASE, admin: admin.created ? 'created' : 'existing', staff: staff.length, doctors: doctors.length, patients: patients.length, credentials: 'not printed' }));
}

try {
  await connectDatabase(process.env.MONGODB_URI, { databaseName: DATABASE, logger: () => {} });
  await main();
} finally {
  await disconnectDatabase();
}
