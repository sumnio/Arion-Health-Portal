import { APPOINTMENT_PRIORITIES, APPOINTMENT_VISIT_TYPES, PRIORITY_AUDIT_TEXT_MAX, URGENT_REASON_LABELS } from '../models/index.js';
import { httpError } from '../utils/httpError.js';
import { addDays, appointmentLocalParts, clinicDate, SLOT_TIME_PATTERN } from '../utils/schedulingTime.js';
import { validateObjectId } from './appointmentValidation.js';
import { boundedText, INPUT_LIMITS, queryInteger, queryText, rejectUnknownFields, validateQueryKeys } from './inputValidation.js';
import { validatePhilippineMobile } from './phoneValidation.js';
import { validateStructuredAddress } from '../services/addressGeographyService.js';

const patientFields = new Set(['full_name', 'email', 'contact_number', 'dob', 'sex', 'address', 'emergency_contact_name', 'emergency_contact_number', 'emergency_contact_relationship', 'allergies', 'duplicate_confirmation']);
const appointmentFields = new Set(['doctor_id', 'appointment_at', 'visit_type', 'reason', 'priority', 'source_medical_record_id']);
export const STAFF_HISTORY_RANGES = Object.freeze(['today', 'last_7_days', 'last_30_days', 'this_month', 'custom']);
export const STAFF_HISTORY_STATUSES = Object.freeze(['completed', 'cancelled', 'no_show']);
export const STAFF_HISTORY_PAGE_SIZE = 10;
export const PORTAL_INVITATION_STATUSES = Object.freeze(['all', 'not_sent', 'sent', 'claimed', 'expired', 'failed', 'unknown']);

function bodyObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw httpError(400, 'INVALID_INPUT', 'Request body must be an object.');
}
function rejectUnknown(body, allowed) {
  rejectUnknownFields(body, allowed);
}
function text(value, field, optional = false, max = INPUT_LIMITS.name) {
  return boundedText(value, field, max, { optional });
}
function validDateOnly(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw httpError(400, 'VALIDATION_ERROR', `${field} must use YYYY-MM-DD.`);
  const result = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(result.getTime()) || result.toISOString().slice(0, 10) !== value) throw httpError(400, 'VALIDATION_ERROR', `${field} must be a valid date.`);
  return result;
}

export function validateWalkInPatient(body = {}, now = new Date()) {
  bodyObject(body); rejectUnknown(body, patientFields);
  if (body.duplicate_confirmation != null && typeof body.duplicate_confirmation !== 'boolean') throw httpError(400, 'VALIDATION_ERROR', 'duplicate_confirmation must be true or false.');
  const dob = validDateOnly(body.dob, 'dob');
  if (dob > now) throw httpError(400, 'VALIDATION_ERROR', 'dob cannot be in the future.');
  const contact = validatePhilippineMobile(body.contact_number, 'contact_number');
  const sex = text(body.sex, 'sex', false, 40);
  const emergencyNumber = validatePhilippineMobile(body.emergency_contact_number, 'emergency_contact_number', { optional: true });
  if (body.allergies != null && !Array.isArray(body.allergies)) throw httpError(400, 'VALIDATION_ERROR', 'allergies must be an array when provided.');
  if ((body.allergies?.length ?? 0) > INPUT_LIMITS.allergies) throw httpError(400, 'VALIDATION_ERROR', `allergies must contain at most ${INPUT_LIMITS.allergies} items.`);
  return {
    user_profile_id: null, full_name: text(body.full_name, 'full_name', false, INPUT_LIMITS.name).replace(/\s+/g, ' '), contact_number: contact,
    portal_email: body.email == null || String(body.email).trim() === '' ? null : (() => { const value = String(body.email).trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254) throw httpError(400, 'INVALID_EMAIL', 'email must be a valid email address.'); return value; })(),
    dob, sex, address: validateStructuredAddress(body.address),
    emergency_contact_name: text(body.emergency_contact_name, 'emergency_contact_name', true, INPUT_LIMITS.name),
    emergency_contact_number: emergencyNumber,
    emergency_contact_relationship: text(body.emergency_contact_relationship, 'emergency_contact_relationship', true, INPUT_LIMITS.name),
    allergies: (body.allergies ?? []).map((item, index) => boundedText(item, `allergies[${index}]`, INPUT_LIMITS.shortText)),
    duplicate_confirmation: body.duplicate_confirmation === true,
  };
}

export function validateWalkInAppointment(body = {}, now, timeZone) {
  bodyObject(body); rejectUnknown(body, appointmentFields);
  const doctorId = validateObjectId(body.doctor_id, 'doctor_id');
  if (!APPOINTMENT_VISIT_TYPES.includes(body.visit_type)) throw httpError(400, 'INVALID_VISIT_TYPE', 'visit_type is not an approved value.');
  if (body.priority != null && body.priority !== 'normal') throw httpError(400, 'INVALID_PRIORITY', 'Walk-in appointments begin with normal priority. Use Mark Urgent after Confirm Arrival.');
  if (typeof body.appointment_at !== 'string' || body.appointment_at.length > 64) throw httpError(400, 'INVALID_APPOINTMENT_TIME', 'appointment_at must be a valid date/time string.');
  const appointmentAt = new Date(body.appointment_at);
  if (Number.isNaN(appointmentAt.getTime())) throw httpError(400, 'INVALID_APPOINTMENT_TIME', 'appointment_at must be a valid date/time.');
  const local = appointmentLocalParts(appointmentAt, timeZone);
  const sourceMedicalRecordId = body.source_medical_record_id == null
    ? null
    : validateObjectId(body.source_medical_record_id, 'source_medical_record_id');
  const today = clinicDate(now, timeZone);
  if (!sourceMedicalRecordId && local.date !== today) throw httpError(400, 'WALK_IN_MUST_BE_TODAY', 'Walk-in appointments must be on the current clinic day.');
  if (sourceMedicalRecordId && local.date > addDays(today, 14)) throw httpError(400, 'OUTSIDE_BOOKING_WINDOW', 'Follow-up appointments must be within 14 days.');
  if (appointmentAt < now || !SLOT_TIME_PATTERN.test(local.time) || appointmentAt.getUTCSeconds() !== 0 || appointmentAt.getUTCMilliseconds() !== 0) throw httpError(400, 'INVALID_APPOINTMENT_TIME', 'Walk-in appointment time must be a current or future 30-minute slot.');
  return { doctor_id: doctorId, appointment_at: appointmentAt, visit_type: body.visit_type, reason: text(body.reason, 'reason', false, INPUT_LIMITS.reason), priority: 'normal', source_medical_record_id: sourceMedicalRecordId };
}

export function validatePriority(body = {}) {
  bodyObject(body); rejectUnknown(body, new Set(['priority', 'urgency_reason', 'explanation', 'correction_reason']));
  if (!APPOINTMENT_PRIORITIES.includes(body.priority)) throw httpError(400, 'INVALID_PRIORITY', 'priority must be normal or urgent.');
  if (body.priority === 'urgent') {
    if (!URGENT_REASON_LABELS.includes(body.urgency_reason)) throw httpError(400, 'INVALID_URGENCY_REASON', 'Select an approved urgency reason.');
    if (body.correction_reason != null) throw httpError(400, 'UNSUPPORTED_FIELD', 'correction_reason is not accepted when marking Urgent.');
    const explanation = body.urgency_reason === 'Other urgent concern'
      ? text(body.explanation, 'explanation', false, PRIORITY_AUDIT_TEXT_MAX)
      : null;
    if (body.urgency_reason !== 'Other urgent concern' && body.explanation != null) throw httpError(400, 'UNSUPPORTED_FIELD', 'explanation is accepted only for Other urgent concern.');
    return { priority: 'urgent', urgency_reason: body.urgency_reason, explanation, correction_reason: null };
  }
  if (body.urgency_reason != null || body.explanation != null) throw httpError(400, 'UNSUPPORTED_FIELD', 'Urgency fields are not accepted when returning to Normal.');
  return { priority: 'normal', urgency_reason: null, explanation: null, correction_reason: text(body.correction_reason, 'correction_reason', false, PRIORITY_AUDIT_TEXT_MAX) };
}

export function validateStaffAppointmentsQuery(query = {}) {
  validateQueryKeys(query, new Set(['date']));
  if (query.date != null && (Array.isArray(query.date) || typeof query.date !== 'string')) throw httpError(400, 'INVALID_QUERY', 'date must be a single YYYY-MM-DD value.');
  return query.date;
}

export function validatePortalInvitationsQuery(query = {}) {
  validateQueryKeys(query, new Set(['search', 'status', 'page']));
  const search = queryText(query.search, 'search', { max: 80 });
  const status = scalar(query.status, 'status') || 'all';
  if (!PORTAL_INVITATION_STATUSES.includes(status)) throw httpError(400, 'INVALID_QUERY', 'status is not supported.');
  return { search, status, page: queryInteger(query.page, 'page', { defaultValue: 1, max: 100000 }), limit: 10 };
}

export function validatePortalInvitationAction(body = {}) {
  bodyObject(body); rejectUnknown(body, new Set(['action', 'email']));
  const action = body.action == null ? 'resend' : String(body.action);
  if (!['send', 'resend', 'retry'].includes(action)) throw httpError(400, 'INVALID_INVITATION_ACTION', 'Unsupported portal invitation action.');
  if (body.email != null && (typeof body.email !== 'string' || body.email.trim().length > 254)) throw httpError(400, 'INVALID_EMAIL', 'email must be valid.');
  return { action, email: body.email?.trim().toLowerCase() || undefined };
}

function scalar(value, field) {
  if (Array.isArray(value) || (value != null && typeof value === 'object')) throw httpError(400, 'INVALID_QUERY', `${field} must be a single value.`);
  return value;
}

export function validateStaffAppointmentHistoryQuery(query = {}) {
  validateQueryKeys(query, new Set(['range', 'from', 'to', 'status', 'doctor_id', 'patient_search', 'visit_type', 'page']));
  const range = scalar(query.range, 'range') || 'last_30_days';
  const status = scalar(query.status, 'status') || 'all';
  const doctorId = scalar(query.doctor_id, 'doctor_id') || null;
  const visitType = scalar(query.visit_type, 'visit_type') || 'all';
  if (!STAFF_HISTORY_RANGES.includes(range)) throw httpError(400, 'INVALID_QUERY', 'range is not an approved history range.');
  if (status !== 'all' && !STAFF_HISTORY_STATUSES.includes(status)) throw httpError(400, 'INVALID_QUERY', 'status is not an approved history status.');
  if (doctorId) validateObjectId(doctorId, 'doctor_id');
  if (visitType !== 'all' && !APPOINTMENT_VISIT_TYPES.includes(visitType)) throw httpError(400, 'INVALID_QUERY', 'visit_type is not an approved value.');
  const from = scalar(query.from, 'from') || null;
  const to = scalar(query.to, 'to') || null;
  if (range === 'custom') {
    if (!from || !to) throw httpError(400, 'INVALID_QUERY', 'from and to are required for a custom range.');
    validDateOnly(from, 'from'); validDateOnly(to, 'to');
    if (from > to) throw httpError(400, 'INVALID_QUERY', 'from must be on or before to.');
  } else if (from || to) throw httpError(400, 'INVALID_QUERY', 'from and to are accepted only for a custom range.');
  return { range, from, to, status, doctor_id: doctorId, patient_search: queryText(scalar(query.patient_search, 'patient_search'), 'patient_search', { max: INPUT_LIMITS.name }), visit_type: visitType, page: queryInteger(query.page, 'page', { defaultValue: 1, max: 100000 }), limit: STAFF_HISTORY_PAGE_SIZE };
}

export function validatePatientSearchQuery(query = {}) {
  validateQueryKeys(query, new Set(['search']));
  return queryText(query.search, 'search');
}
