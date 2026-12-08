import { apiErrorMessage } from './apiClient.js';
import { patientApiRepository } from '../repositories/patientApiRepository.js';
import { clinicDateTimeParts, clinicToday, slotRange } from './dateTimeService.js';
import { canonicalizePhilippineMobile, validatePhilippineMobile } from './phoneNumber.js';
import { appointmentDisplayStatus } from './appointmentDisplayStatus.js';

export const patientVisitTypes = Object.freeze([
  { id: 'general_consultation', name: 'General Consultation' },
  { id: 'follow_up', name: 'Follow-up' },
  { id: 'check_up', name: 'Check-up' },
]);

export const patientVisitReasons = Object.freeze([
  'General health concern',
  'Fever, cough, or cold symptoms',
  'Headache or dizziness',
  'Stomach pain or digestive concern',
  'Blood pressure concern',
  'Follow-up consultation',
  'Routine health check',
  'Laboratory results discussion',
  'Medical clearance consultation',
  'Other concern',
]);

export const OTHER_CONCERN_PREFIX = 'Other concern: ';
export const PATIENT_REASON_MAX_LENGTH = 1000;
export const PATIENT_LIST_PAGE_SIZE = 5;
export const PATIENT_APPOINTMENTS_PAGE_SIZE = PATIENT_LIST_PAGE_SIZE;

export function paginatePatientList(items, page) {
  const pageCount = Math.max(1, Math.ceil(items.length / PATIENT_LIST_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  return {
    items: items.slice((currentPage - 1) * PATIENT_LIST_PAGE_SIZE, currentPage * PATIENT_LIST_PAGE_SIZE),
    page: currentPage,
    pageCount,
  };
}

export function paginatePatientAppointments(items, page) {
  return paginatePatientList(items, page);
}

export function formatPatientVisitReason(selection, customText = '') {
  if (!patientVisitReasons.includes(selection)) return '';
  if (selection !== 'Other concern') return selection;
  const detail = customText.trim();
  return detail ? `${OTHER_CONCERN_PREFIX}${detail}` : '';
}

export const patientProfileSexOptions = Object.freeze([
  { value: 'male', label: 'Male' }, { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' }, { value: 'prefer_not_to_say', label: 'Prefer not to say' },
]);

export function patientAge(dob, today = clinicToday()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob ?? '')) return null;
  const parsed = new Date(`${dob}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dob || dob > today) return null;
  return Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) - (today.slice(5) < dob.slice(5) ? 1 : 0);
}

export function patientIsSenior(dob, today = clinicToday()) {
  const age = patientAge(dob, today);
  return age === null ? null : age >= 60;
}

export function validatePatientProfile(values) {
  const errors = {};
  if (!values.fullName?.trim()) errors.fullName = 'Enter your full name.';
  if (patientAge(values.dob) === null) errors.dob = 'Enter a valid date of birth that is not in the future.';
  if (!patientProfileSexOptions.some((option) => option.value === values.sex)) errors.sex = 'Select a sex option.';
  const contactError = validatePhilippineMobile(values.contactNumber);
  const emergencyError = validatePhilippineMobile(values.emergencyNumber, { optional: true });
  if (contactError) errors.contactNumber = contactError;
  if (emergencyError) errors.emergencyNumber = emergencyError;
  return errors;
}

export function canCancelPatientAppointment(item, now = new Date()) {
  return Boolean(item && ['pending', 'confirmed'].includes(item.status) && !item.check_in_at && !item.has_medical_record && new Date(item.appointment_at) > now);
}

export function canReschedulePatientAppointment(item, now = new Date()) {
  return Boolean(
    item
    && item.patient_created === true
    && ['pending', 'confirmed'].includes(item.status)
    && !item.check_in_at
    && !item.has_medical_record
    && new Date(item.appointment_at).getTime() - now.getTime() >= 60 * 60 * 1000
  );
}

const visitTypeLabel = (value) => patientVisitTypes.find((item) => item.id === value)?.name ?? value ?? 'Consultation';
const nullableText = (value) => value ?? '';

export function normalizePatientProfile(patient) {
  return {
    id: patient.id,
    fullName: patient.full_name,
    dob: patient.dob,
    sex: patient.sex,
    contactNumber: patient.contact_number,
    address: patient.address && typeof patient.address === 'object' ? patient.address : nullableText(patient.address),
    emergencyName: nullableText(patient.emergency_contact_name),
    emergencyNumber: nullableText(patient.emergency_contact_number),
    relationship: nullableText(patient.emergency_contact_relationship),
    allergies: [...(patient.allergies ?? [])],
    approvalStatus: patient.approval_status ?? 'approved',
  };
}

function profilePatch(values) {
  return {
    full_name: values.fullName.trim(),
    dob: values.dob,
    sex: values.sex,
    contact_number: canonicalizePhilippineMobile(values.contactNumber),
    address: values.address ?? null,
    emergency_contact_name: values.emergencyName.trim() || null,
    emergency_contact_number: canonicalizePhilippineMobile(values.emergencyNumber) || null,
    emergency_contact_relationship: values.relationship.trim() || null,
    allergies: values.allergies.split(/[,\n]/).map((value) => value.trim()).filter(Boolean),
  };
}

export function normalizeAppointment(item) {
  const local = clinicDateTimeParts(item.appointment_at);
  return {
    ...item, displayStatus: item.display_status ?? appointmentDisplayStatus(item.status, item.check_in_at),
    doctor_id: item.doctor?.id ?? null,
    doctor: item.doctor?.display_name ?? 'Doctor unavailable',
    specialty: item.doctor?.specialty ?? '',
    service: visitTypeLabel(item.visit_type),
    date: local.date,
    time: local.time,
    timeLabel: slotRange(local.time),
  };
}

export function normalizeRecord(item) {
  return {
    ...item,
    patient_id: item.patient?.id ?? null,
    doctor_id: item.doctor?.id ?? null,
    doctor: item.doctor?.display_name ?? 'Doctor unavailable',
    specialty: item.doctor?.specialty ?? '',
    appointment_id: item.appointment?.id ?? null,
    visitType: visitTypeLabel(item.appointment?.visit_type),
    prescriptions: [...(item.prescriptions ?? [])],
    certificates: [],
  };
}

export function normalizeCertificate(item, { patientName = '', relatedRecord = null } = {}) {
  return {
    ...item,
    doctor: item.doctor?.display_name ?? 'Doctor unavailable',
    specialty: item.doctor?.specialty ?? '',
    license_number: item.doctor?.license_number ?? 'Not available',
    ptr_number: item.doctor?.ptr_number ?? 'Not available',
    signature_available: item.doctor?.signature_available === true,
    patientName,
    relatedRecord,
  };
}

export function patientApiErrorMessage(error, fallback = 'Unable to load Patient data.') {
  return apiErrorMessage(error, {
    fallback,
    forbidden: 'You do not have access to this information.',
    notFound: fallback,
    codeMessages: {
      APPOINTMENT_SLOT_CONFLICT: 'This appointment slot is no longer available.',
      APPOINTMENT_SLOT_UNAVAILABLE: 'This appointment slot is no longer available.',
      RESCHEDULE_CUTOFF_PASSED: 'This appointment can no longer be rescheduled because it starts in less than one hour.',
      RESCHEDULE_NO_CHANGE: 'Choose a date or time different from the current appointment.',
      RESCHEDULE_NOT_ALLOWED: 'This appointment cannot be rescheduled.',
      RESCHEDULE_CONFLICT: 'This appointment changed before rescheduling could finish. Refresh and try again.',
    },
  });
}

export function createPatientApiService(repository = patientApiRepository) {
  const service = {
    async getProfile() { return normalizePatientProfile(await repository.getProfile()); },
    async updateProfile(values) { return normalizePatientProfile(await repository.updateProfile(profilePatch(values))); },
    getPwdVerification: () => repository.getPwdVerification(),
    submitPwdVerification: (values) => repository.submitPwdVerification(values),
    async getDoctors() { return (await repository.getDoctors()).map((doctor) => ({ id: doctor.id, name: doctor.display_name, specialty: doctor.specialty ?? '' })); },
    async getAvailableSlots(doctorId, date) {
      const result = await repository.getAvailableSlots(doctorId, date);
      return (result.slots ?? []).map((slot) => ({
        ...slot,
        time: slot.start_time,
        available: slot.available !== false,
        occupied: slot.occupied === true,
      }));
    },
    async getBookableDates(doctorId, dates) {
      const results = await Promise.all(dates.map(async (date) => ({ date, slots: await service.getAvailableSlots(doctorId, date) })));
      return Object.fromEntries(results.map(({ date, slots }) => [date, slots]));
    },
    async createAppointment(values) {
      const appointmentAt = `${values.date}T${values.time}:00+08:00`;
      return normalizeAppointment(await repository.createAppointment({
        doctor_id: values.doctor,
        appointment_at: appointmentAt,
        visit_type: values.service,
        reason: formatPatientVisitReason(values.reason, values.otherReason),
        ...(values.sourceMedicalRecordId ? { source_medical_record_id: values.sourceMedicalRecordId } : {}),
      }));
    },
    async getAppointments() { return (await repository.getAppointments()).map(normalizeAppointment); },
    async getAppointment(id) { return normalizeAppointment(await repository.getAppointment(id)); },
    async cancelAppointment(id) { return normalizeAppointment(await repository.cancelAppointment(id)); },
    async rescheduleAppointment(id, date, time) {
      return normalizeAppointment(await repository.rescheduleAppointment(id, {
        appointment_at: `${date}T${time}:00+08:00`,
      }));
    },
    async getRecords() { return (await repository.getRecords()).map(normalizeRecord); },
    async getRecord(id) {
      const [rawRecord, certificateResult] = await Promise.all([repository.getRecord(id), repository.getCertificates({ view: 'active', page: 1 })]);
      const record = normalizeRecord(rawRecord);
      record.certificates = (certificateResult.medical_certificates ?? []).filter((item) => item.medical_record_id === record.id).map((item) => normalizeCertificate(item));
      return record;
    },
    async getPrescriptions({ page = 1 } = {}) {
      const result = await repository.getPrescriptions({ page });
      const pagination = result.pagination ?? {};
      return {
        items: result.prescriptions ?? [],
        pagination: {
          page: pagination.page ?? 1,
          pageSize: pagination.page_size ?? 5,
          total: pagination.total ?? 0,
          pageCount: pagination.page_count ?? 1,
        },
      };
    },
    downloadPrescriptionAttachment: (id, options) => repository.downloadPrescriptionAttachment(id, options),
    async getCertificates(options = {}) {
      const [result, profile] = await Promise.all([repository.getCertificates(options), repository.getProfile()]);
      return {
        items: (result.medical_certificates ?? []).map((item) => normalizeCertificate(item, { patientName: profile.full_name })),
        view: result.view ?? options.view ?? 'active',
        pagination: result.pagination ?? { page: 1, page_size: PATIENT_LIST_PAGE_SIZE, total: 0, page_count: 1 },
      };
    },
    async getCertificate(id) {
      const [item, profile] = await Promise.all([repository.getCertificate(id), repository.getProfile()]);
      let relatedRecord = null;
      if (item.validity_status !== 'expired' && item.medical_record_id) {
        const record = normalizeRecord(await repository.getRecord(item.medical_record_id));
        relatedRecord = { id: record.id, encounter_at: record.encounter_at, visitType: record.visitType };
      }
      return normalizeCertificate(item, { patientName: profile.full_name, relatedRecord });
    },
    downloadCertificatePdf: (id, options) => repository.downloadCertificatePdf(id, options),
    async getDashboard() {
      const [profile, appointments, records] = await Promise.all([service.getProfile(), service.getAppointments(), service.getRecords()]);
      const now = new Date();
      const nextAppointment = appointments.filter((item) => ['pending', 'confirmed'].includes(item.status) && new Date(item.appointment_at) >= now).sort((a, b) => new Date(a.appointment_at) - new Date(b.appointment_at))[0] ?? null;
      const recentRecord = records.sort((a, b) => new Date(b.encounter_at) - new Date(a.encounter_at))[0] ?? null;
      return { profile, nextAppointment, recentRecord };
    },
  };
  return service;
}

export const patientApiService = createPatientApiService();

export function patientBookingDates(now = new Date()) {
  const start = clinicToday(now);
  return Array.from({ length: 15 }, (_, index) => {
    const date = new Date(`${start}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}
