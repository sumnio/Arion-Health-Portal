import { httpError } from '../utils/httpError.js';
import { appointmentLocalParts, clinicDate, addDays, isValidDateOnly, zonedDateTimeToUtc } from '../utils/schedulingTime.js';
import { validateObjectId } from '../validation/appointmentValidation.js';
import { validatePriority, validateWalkInAppointment, validateWalkInPatient } from '../validation/staffOperationsValidation.js';
import { invokeNotificationTrigger } from './notificationTriggerService.js';
import { invokeSmsReminderWorkflow } from './smsReminderWorkflow.js';
import { appointmentHistoryDateRange } from '../utils/appointmentHistory.js';

export const NO_SHOW_GRACE_PERIOD_MS = 5 * 60 * 1000;

function id(value) { const result = value?._id ?? value?.id ?? value; return result == null ? null : String(result); }
function iso(value) { return value ? new Date(value).toISOString() : null; }
function duplicateKey(error) { return error?.code === 11000; }
function normalizedName(value) { return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase(); }
function dateOnly(value) { return value ? new Date(value).toISOString().slice(0, 10) : null; }
function addressText(value) { return value && typeof value === 'object' ? [value.address_line, value.barangay_name, value.city_municipality_name, value.province_name, value.region_name].filter(Boolean).join(', ') : value ?? null; }
function maskPhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return null;
  return `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}
function maskEmail(value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  const separator = normalized.indexOf('@');
  if (separator < 1) return null;
  return `${normalized[0]}***${normalized.slice(separator)}`;
}
function portalInvitationView(item) {
  const latest = item.latest_invitation ?? null;
  const status = item.invitation_status ?? 'unknown';
  const hasAccount = Boolean(item.user_profile_id);
  return {
    id: id(item), patient_id: id(item), patient_name: item.full_name,
    masked_email: maskEmail(latest?.email ?? item.portal_email), status,
    portal_account_status: hasAccount ? (item.account_status ?? 'active') : 'not_created',
    latest_sent_at: iso(latest?.sent_at),
    invitation_created_at: iso(latest?.created_at),
    expires_at: iso(latest?.expires_at),
    actions: {
      send: status === 'not_sent' && !hasAccount,
      resend: ['sent', 'expired', 'unknown'].includes(status) && !hasAccount,
      retry: status === 'failed' && !hasAccount,
      view: true,
    },
  };
}
function priorityAuditView(item) {
  return {
    id: id(item), appointment_id: id(item.appointment_id), previous_priority: item.previous_priority,
    new_priority: item.new_priority, urgency_reason: item.urgency_reason ?? null,
    explanation: item.explanation ?? null, correction_reason: item.correction_reason ?? null,
    staff_actor: { id: id(item.staff_actor_user_profile_id), display_name: item.staff_actor_user_profile_id?.display_name ?? null },
    changed_at: iso(item.created_at),
  };
}
function ageAt(dob, date) {
  const birth = new Date(dob); const current = new Date(`${date}T00:00:00.000Z`);
  let age = current.getUTCFullYear() - birth.getUTCFullYear();
  if (current.getUTCMonth() < birth.getUTCMonth() || (current.getUTCMonth() === birth.getUTCMonth() && current.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age;
}
function patientView(item, date) {
  const age = ageAt(item.dob, date);
  const pwdVerificationStatus = item?.pwd_verification?.status ?? 'not_submitted';
  const hasAccount = Boolean(item.user_profile_id);
  const invitationSent = !hasAccount && item.portal_email && item.portal_invitation_expires_at && new Date(item.portal_invitation_expires_at) > new Date();
  return { id: id(item), full_name: item.full_name, email: item.account_email ?? item.portal_email ?? null, contact_number: item.contact_number, dob: new Date(item.dob).toISOString().slice(0, 10), age, sex: item.sex, address: addressText(item.address), is_pwd: pwdVerificationStatus === 'verified', pwd_verification_status: pwdVerificationStatus, is_senior: age >= 60, has_portal_account: hasAccount, portal_status: hasAccount ? 'Active' : invitationSent ? 'Invitation Sent' : 'No Account' };
}
function patientSearchView(item, lastVisitAt = null) {
  const hasAccount = Boolean(item.user_profile_id);
  const invitationSent = !hasAccount && item.portal_email && item.portal_invitation_expires_at && new Date(item.portal_invitation_expires_at) > new Date();
  const email = item.account_email ?? item.portal_email ?? null;
  return {
    id: id(item), full_name: item.full_name, dob: dateOnly(item.dob),
    contact_number: maskPhone(item.contact_number), email: maskEmail(email),
    portal_status: hasAccount ? 'Active' : invitationSent ? 'Invitation Sent' : 'No Account',
    last_visit_at: lastVisitAt ? iso(lastVisitAt) : null,
  };
}
function duplicateReviewView(items, input, emailConflict) {
  const inputDob = dateOnly(input.dob);
  const candidates = items.map((item) => {
    const itemEmail = String(item.account_email ?? item.portal_email ?? '').trim().toLowerCase();
    const reasons = [];
    if (String(item.contact_number ?? '') === input.contact_number) reasons.push('Same contact number');
    if (input.portal_email && itemEmail === input.portal_email) reasons.push('Same email');
    if (normalizedName(item.full_name) === normalizedName(input.full_name) && dateOnly(item.dob) === inputDob) reasons.push('Same name and date of birth');
    return { ...patientSearchView(item), match_strength: reasons.some(reason => reason === 'Same contact number' || reason === 'Same email') ? 'strong' : 'possible', match_reasons: reasons };
  }).filter(item => item.match_reasons.length);
  return { has_matches: candidates.length > 0, email_conflict: Boolean(emailConflict), continue_allowed: !emailConflict, candidates };
}
function doctorView(item) { return { id: id(item), display_name: item?.user_profile_id?.display_name ?? null, specialty: item?.specialty ?? null }; }
function tier(appointment, patient, date) { if (appointment.priority === 'urgent') return 0; return patient?.pwd_verification?.status === 'verified' || ageAt(patient.dob, date) >= 60 ? 1 : 2; }
function queueView(item, date) {
  const priorityTier = tier(item, item.patient_id, date);
  return { appointment_id: id(item), patient: patientView(item.patient_id, date), doctor: doctorView(item.doctor_id), appointment_at: iso(item.appointment_at), check_in_at: iso(item.check_in_at), status: item.status, visit_type: item.visit_type, priority: item.priority, queue_tier: priorityTier, queue_priority: ['urgent', 'senior_pwd', 'normal'][priorityTier] };
}
function appointmentView(item, date) {
  const patient = patientView(item.patient_id, date);
  return { id: id(item), patient, doctor: doctorView(item.doctor_id), appointment_at: iso(item.appointment_at), check_in_at: iso(item.check_in_at), status: item.status, visit_type: item.visit_type, reason: item.reason, priority: item.priority };
}
function historyAppointmentView(item, timeZone) {
  const localDate = appointmentLocalParts(item.appointment_at, timeZone).date;
  const patient = item.patient_id;
  const priorityTier = tier(item, patient, localDate);
  return {
    id: id(item), appointment_at: iso(item.appointment_at), check_in_at: iso(item.check_in_at),
    patient: { id: id(patient), full_name: patient?.full_name ?? null }, doctor: doctorView(item.doctor_id),
    status: item.status, visit_type: item.visit_type, reason: item.reason, priority: item.priority,
    queue_priority: ['urgent', 'senior_pwd', 'normal'][priorityTier],
    origin: patient?.user_profile_id && id(item.created_by) === id(patient.user_profile_id) ? 'patient' : 'staff',
  };
}
function patientAppointmentView(item, patient, timeZone) {
  const date = appointmentLocalParts(item.appointment_at, timeZone).date;
  const priorityTier = tier(item, patient, date);
  return {
    id: id(item), doctor: doctorView(item.doctor_id), appointment_at: iso(item.appointment_at),
    check_in_at: iso(item.check_in_at), status: item.status, visit_type: item.visit_type,
    reason: item.reason, priority: item.priority,
    queue_priority: ['urgent', 'senior_pwd', 'normal'][priorityTier],
    origin: patient.user_profile_id && id(item.created_by) === id(patient.user_profile_id) ? 'patient' : 'staff',
  };
}
function appointmentHighlights(items, current) {
  const ordered = [...items].sort((left, right) => new Date(left.appointment_at) - new Date(right.appointment_at));
  const past = ordered.filter((item) => new Date(item.appointment_at) <= current);
  const upcoming = ordered.find((item) => ['pending', 'confirmed'].includes(item.status) && new Date(item.appointment_at) > current) ?? null;
  return { latest_appointment: past.at(-1) ?? null, upcoming_appointment: upcoming };
}

export function createStaffOperationsService({ repository, clinic, bookingAvailabilityService, notificationTriggers, smsReminders, portalInvitations, now = () => new Date() }) {
  return {
    async appointments(dateValue) {
      const date = dateValue || clinicDate(now(), clinic.timeZone);
      if (!isValidDateOnly(date)) throw httpError(400, 'INVALID_DATE', 'date must use a valid YYYY-MM-DD value.');
      const start = zonedDateTimeToUtc(date, '00:00', clinic.timeZone);
      const end = zonedDateTimeToUtc(addDays(date, 1), '00:00', clinic.timeZone);
      return (await repository.listAppointmentsBetween(start, end)).map((item) => appointmentView(item, date));
    },
    async appointmentHistory(filters) {
      const current = now();
      const range = appointmentHistoryDateRange(filters, current, clinic.timeZone);
      const result = range.start < range.end ? await repository.listAppointmentHistory({
        start: range.start, end: range.end,
        statuses: filters.status === 'all' ? ['completed', 'cancelled', 'no_show'] : [filters.status],
        doctorId: filters.doctor_id, patientSearch: filters.patient_search,
        visitType: filters.visit_type === 'all' ? null : filters.visit_type,
        page: filters.page, limit: filters.limit,
      }) : { items: [], total: 0 };
      return {
        items: result.items.map(item => historyAppointmentView(item, clinic.timeZone)),
        page: filters.page, limit: filters.limit, total: result.total,
        page_count: Math.max(1, Math.ceil(result.total / filters.limit)),
        range: { preset: filters.range, from: range.from, to: range.to, time_zone: clinic.timeZone },
      };
    },
    async doctors() { return (await repository.listActiveDoctors()).map(doctorView); },
    async patient(patientId) {
      validateObjectId(patientId, 'patientId');
      const patient = await repository.findPatientById(patientId);
      if (!patient) throw httpError(404, 'PATIENT_NOT_FOUND', 'Patient was not found.');
      const appointments = (await repository.listAppointmentsForPatient(patientId)).map((item) => patientAppointmentView(item, patient, clinic.timeZone)).sort((left, right) => new Date(right.appointment_at) - new Date(left.appointment_at));
      const followUps = repository.listOperationalFollowUps
        ? await Promise.all((await repository.listOperationalFollowUps(patientId)).map(async (record) => ({
          medical_record_id: id(record),
          recommended_date: dateOnly(record.follow_up_recommended_date),
          doctor: doctorView(record.doctor_id),
          appointment: repository.findLatestLinkedFollowUp
            ? await repository.findLatestLinkedFollowUp(id(record))
            : null,
        })))
        : [];
      return {
        patient: patientView(patient, clinicDate(now(), clinic.timeZone)),
        appointments,
        follow_up_recommendations: followUps.map((item) => ({
          ...item,
          appointment: item.appointment ? {
            id: id(item.appointment),
            appointment_at: iso(item.appointment.appointment_at),
            status: item.appointment.status,
          } : null,
        })),
      };
    },
    async searchPatients(search = '') {
      const patients = await repository.searchPatients(search);
      const appointments = patients.length ? await repository.listAppointmentsForPatients(patients.map((item) => item._id ?? item.id)) : [];
      const lastVisitByPatient = new Map();
      for (const appointment of appointments) {
        const patientId = id(appointment.patient_id);
        if (new Date(appointment.appointment_at) > now()) continue;
        if (!lastVisitByPatient.has(patientId)) lastVisitByPatient.set(patientId, appointment.appointment_at);
      }
      return patients.map(item => patientSearchView(item, lastVisitByPatient.get(id(item)) ?? null));
    },
    async portalInvitations(filters) {
      const result = await repository.listPortalInvitations({ ...filters, now: now() });
      const counts = Object.fromEntries((result.summary ?? []).map(item => [item._id, item.count]));
      const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
      const limit = filters.limit ?? 10;
      return {
        items: (result.items ?? []).map(portalInvitationView),
        page: filters.page, limit, total,
        page_count: Math.max(1, Math.ceil(total / limit)),
        summary: {
          total_eligible: total,
          pending: (counts.sent ?? 0) + (counts.unknown ?? 0),
          claimed: counts.claimed ?? 0,
          needing_action: (counts.not_sent ?? 0) + (counts.expired ?? 0) + (counts.failed ?? 0),
        },
      };
    },
    async walkInDuplicateReview(body) {
      const input = validateWalkInPatient(body, now());
      const accountConflict = input.portal_email ? await repository.findAuthAccountByEmail(input.portal_email) : null;
      const matches = await repository.findPotentialDuplicates(input);
      const emailConflict = accountConflict || (input.portal_email && matches.some(item => (item.account_email ?? item.portal_email) === input.portal_email));
      return duplicateReviewView(matches, input, emailConflict);
    },
    async registerWalkIn(body) {
      const input = validateWalkInPatient(body, now());
      const accountConflict = input.portal_email ? await repository.findAuthAccountByEmail(input.portal_email) : null;
      const matches = await repository.findPotentialDuplicates(input);
      const emailConflict = accountConflict || (input.portal_email && matches.some(item => (item.account_email ?? item.portal_email) === input.portal_email));
      const review = duplicateReviewView(matches, input, emailConflict);
      if (review.email_conflict) throw httpError(409, 'PORTAL_EMAIL_IN_USE', 'That email is already connected to an existing portal account. Use the existing Patient record or enter a different email.', review);
      if (review.has_matches && !input.duplicate_confirmation) throw httpError(409, 'PATIENT_MATCH_FOUND', 'A similar Patient already exists. Please review before creating a new Patient.', review);
      const { duplicate_confirmation: _confirmation, ...patientData } = input;
      try {
        return patientView(await repository.createPatient(patientData), clinicDate(now(), clinic.timeZone));
      } catch (error) {
        if (duplicateKey(error)) throw httpError(409, 'PORTAL_EMAIL_IN_USE', 'That email is already connected to another Patient. Use the existing Patient record or enter a different email.');
        throw error;
      }
    },
    async createWalkInAppointment(staffProfileId, patientId, body) {
      validateObjectId(patientId, 'patientId');
      const current = now();
      const input = validateWalkInAppointment(body, current, clinic.timeZone);
      const patient = await repository.findPatientById(patientId);
      if (!patient) throw httpError(404, 'PATIENT_NOT_FOUND', 'Patient was not found.');
      if (['pending_review', 'rejected'].includes(patient.approval_status)) {
        throw httpError(403, 'ACCOUNT_APPROVAL_REQUIRED', 'Appointments cannot be created for a Patient account pending approval.');
      }
      if (!(await repository.doctorExists(input.doctor_id))) throw httpError(404, 'DOCTOR_NOT_FOUND', 'Doctor was not found.');
      if (input.source_medical_record_id) {
        const record = await repository.findFollowUpRecordForPatient(input.source_medical_record_id, patientId);
        if (!record || record.follow_up_required !== true) throw httpError(404, 'FOLLOW_UP_RECOMMENDATION_NOT_FOUND', 'The follow-up recommendation was not found.');
        if (id(record.doctor_id) !== id(input.doctor_id) || input.visit_type !== 'follow_up' || input.reason !== 'Follow-up consultation') {
          throw httpError(409, 'FOLLOW_UP_CONTEXT_MISMATCH', 'This appointment must use the recommended Doctor and follow-up visit type.');
        }
        const actualDate = appointmentLocalParts(input.appointment_at, clinic.timeZone).date;
        if (actualDate < dateOnly(record.follow_up_recommended_date)) throw httpError(409, 'FOLLOW_UP_BEFORE_RECOMMENDED_DATE', 'Choose a slot on or after the recommended follow-up date.');
        if (await repository.findActiveLinkedFollowUp(input.source_medical_record_id)) throw httpError(409, 'FOLLOW_UP_ALREADY_SCHEDULED', 'This follow-up recommendation already has an active appointment.');
      }
      if (!bookingAvailabilityService) throw new Error('Staff booking availability service is not configured.');
      await bookingAvailabilityService.assertBookable(input.doctor_id, input.appointment_at);
      try {
        const created = await repository.createAppointment({ ...input, patient_id: patientId, created_by: staffProfileId, status: 'confirmed', check_in_at: null });
        await invokeNotificationTrigger(notificationTriggers, 'staffAppointmentCreated', {
          appointmentId: created._id ?? created.id,
          doctorId: created.doctor_id?._id ?? created.doctor_id,
        });
        let portal_invitation = { status: 'not_requested' };
        const patient = await repository.findPatientById(patientId);
        if (patient?.portal_email && !patient.user_profile_id && portalInvitations) {
          try { const issued = await portalInvitations.issue(patientId, patient.portal_email); portal_invitation = { status: 'sent', masked_email: issued.masked_email }; }
          catch { portal_invitation = { status: 'failed', message: 'Patient registered successfully, but the portal invitation could not be sent.' }; }
        } else if (patient?.user_profile_id) portal_invitation = { status: 'active' };
        return { id: id(created), patient_id: id(created.patient_id), doctor_id: id(created.doctor_id), appointment_at: iso(created.appointment_at), visit_type: created.visit_type, reason: created.reason, priority: created.priority, status: created.status, check_in_at: null, source_medical_record_id: id(created.source_medical_record_id), portal_invitation };
      } catch (error) {
        if (duplicateKey(error)) throw httpError(409, 'APPOINTMENT_SLOT_CONFLICT', 'That Doctor and time slot is no longer available.');
        throw error;
      }
    },
    async resendPortalInvitation(patientId, body = {}) {
      validateObjectId(patientId, 'patientId');
      const patient = await repository.findPatientById(patientId);
      if (!patient) throw httpError(404, 'PATIENT_NOT_FOUND', 'Patient was not found.');
      if (patient.user_profile_id) throw httpError(409, 'PORTAL_ACCOUNT_ACTIVE', 'This Patient already has an active portal account.');
      const email = body.email == null ? patient.portal_email : String(body.email).trim().toLowerCase();
      if (!email) throw httpError(400, 'EMAIL_REQUIRED', 'An email address is required to send an invitation.');
      return portalInvitations.issue(patientId, email);
    },
    async portalInvitationAction(patientId, { action = 'resend', email } = {}) {
      if (!['send', 'resend', 'retry'].includes(action)) throw httpError(400, 'INVALID_INVITATION_ACTION', 'Unsupported portal invitation action.');
      return this.resendPortalInvitation(patientId, { email });
    },
    async checkIn(appointmentId) {
      validateObjectId(appointmentId, 'appointmentId');
      const current = now();
      const date = clinicDate(current, clinic.timeZone);
      const start = zonedDateTimeToUtc(date, '00:00', clinic.timeZone);
      const end = zonedDateTimeToUtc(addDays(date, 1), '00:00', clinic.timeZone);
      const existing = await repository.findAppointmentById(appointmentId);
      if (!existing) throw httpError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
      if (appointmentLocalParts(existing.appointment_at, clinic.timeZone).date !== date || !['pending', 'confirmed'].includes(existing.status) || existing.check_in_at) throw httpError(409, 'CHECK_IN_NOT_ALLOWED', 'Only an unchecked pending or confirmed appointment for the current clinic day can confirm arrival.');
      const updated = await repository.confirmArrivalEligible(appointmentId, current, start, end, existing.appointment_at);
      if (!updated) throw httpError(409, 'CHECK_IN_NOT_ALLOWED', 'Arrival can no longer be confirmed for this appointment.');
      if (existing.status === 'pending') {
        await invokeNotificationTrigger(notificationTriggers, 'appointmentConfirmed', {
          appointmentId: updated._id ?? updated.id,
          patientId: updated.patient_id?._id ?? updated.patient_id,
        });
      }
      await invokeNotificationTrigger(notificationTriggers, 'patientArrived', {
        appointmentId: updated._id ?? updated.id,
        doctorId: updated.doctor_id?._id ?? updated.doctor_id,
      });
      await invokeSmsReminderWorkflow(smsReminders, 'appointmentArrived', {
        appointmentId: updated._id ?? updated.id,
      });
      return queueView(updated, date);
    },
    async updatePriority(staffProfileId, appointmentId, body) {
      validateObjectId(appointmentId, 'appointmentId');
      validateObjectId(staffProfileId, 'staffProfileId');
      const input = validatePriority(body);
      const existing = await repository.findAppointmentById(appointmentId);
      if (!existing) throw httpError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
      if (existing.status !== 'confirmed' || !existing.check_in_at) throw httpError(409, 'PRIORITY_NOT_ALLOWED', 'Priority can be changed only after Confirm Arrival for an active appointment.');
      if (existing.priority === input.priority) throw httpError(409, 'PRIORITY_NOT_ALLOWED', `This appointment is already ${input.priority}.`);
      if (existing.priority !== 'normal' || input.priority !== 'urgent') {
        if (existing.priority !== 'urgent' || input.priority !== 'normal') throw httpError(409, 'PRIORITY_NOT_ALLOWED', 'This priority transition is not allowed.');
      }
      const changed = await repository.changePriorityWithAudit(appointmentId, existing.priority, input, staffProfileId);
      if (!changed) throw httpError(409, 'PRIORITY_NOT_ALLOWED', 'Priority can no longer be changed for this appointment.');
      if (existing.priority === 'normal' && input.priority === 'urgent') {
        await invokeNotificationTrigger(notificationTriggers, 'appointmentMarkedUrgent', {
          appointmentId: changed.appointment._id ?? changed.appointment.id,
          doctorId: changed.appointment.doctor_id?._id ?? changed.appointment.doctor_id,
        });
      }
      return { id: id(changed.appointment), priority: changed.appointment.priority, audit_event: priorityAuditView(changed.audit) };
    },
    async priorityHistory(appointmentId) {
      validateObjectId(appointmentId, 'appointmentId');
      if (!(await repository.findAppointmentById(appointmentId))) throw httpError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
      return (await repository.listPriorityHistory(appointmentId)).map(priorityAuditView);
    },
    async markNoShow(appointmentId) {
      validateObjectId(appointmentId, 'appointmentId');
      const current = now();
      const existing = await repository.findAppointmentById(appointmentId);
      if (!existing) throw httpError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
      if (appointmentLocalParts(existing.appointment_at, clinic.timeZone).date !== clinicDate(current, clinic.timeZone) || !['pending', 'confirmed'].includes(existing.status) || existing.check_in_at) throw httpError(409, 'NO_SHOW_NOT_ALLOWED', 'This appointment cannot be marked as no-show.');
      const eligibleAt = new Date(existing.appointment_at).getTime() + NO_SHOW_GRACE_PERIOD_MS;
      if (current.getTime() < eligibleAt) throw httpError(409, 'NO_SHOW_GRACE_PERIOD', 'No-show becomes available five minutes after the scheduled appointment time.');
      const cutoff = new Date(current.getTime() - NO_SHOW_GRACE_PERIOD_MS);
      const updated = await repository.markNoShowEligible(appointmentId, cutoff, existing.appointment_at);
      if (!updated) throw httpError(409, 'NO_SHOW_NOT_ALLOWED', 'This appointment can no longer be marked as no-show.');
      await invokeSmsReminderWorkflow(smsReminders, 'appointmentNoShow', {
        appointmentId: updated._id ?? updated.id,
      });
      return { id: id(updated), status: updated.status };
    },
    async cancel(appointmentId) {
      validateObjectId(appointmentId, 'appointmentId');
      const existing = await repository.findAppointmentById(appointmentId);
      if (!existing) throw httpError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
      if (!['pending', 'confirmed'].includes(existing.status) || existing.check_in_at) throw httpError(409, 'CANCEL_NOT_ALLOWED', 'Only an unchecked pending or confirmed appointment can be cancelled.');
      const updated = await repository.cancelEligible(appointmentId);
      if (!updated) throw httpError(409, 'CANCEL_NOT_ALLOWED', 'This appointment can no longer be cancelled.');
      await invokeNotificationTrigger(notificationTriggers, 'staffCancelled', {
        appointmentId: updated._id ?? updated.id,
        patientId: updated.patient_id?._id ?? updated.patient_id,
        doctorId: updated.doctor_id?._id ?? updated.doctor_id,
      });
      await invokeSmsReminderWorkflow(smsReminders, 'appointmentCancelled', {
        appointmentId: updated._id ?? updated.id,
        patientId: updated.patient_id?._id ?? updated.patient_id,
        appointmentAt: updated.appointment_at,
      });
      return appointmentView(updated, appointmentLocalParts(updated.appointment_at, clinic.timeZone).date);
    },
    async queue() {
      const current = now(); const date = clinicDate(current, clinic.timeZone);
      const start = zonedDateTimeToUtc(date, '00:00', clinic.timeZone);
      const end = zonedDateTimeToUtc(addDays(date, 1), '00:00', clinic.timeZone);
      return (await repository.listWaitingBetween(start, end)).map((item) => queueView(item, date)).sort((a, b) => a.queue_tier - b.queue_tier || new Date(a.check_in_at ?? a.appointment_at) - new Date(b.check_in_at ?? b.appointment_at) || a.appointment_id.localeCompare(b.appointment_id));
    },
    async recordSummary(patientId) {
      validateObjectId(patientId, 'patientId');
      if (!(await repository.findPatientById(patientId))) throw httpError(404, 'PATIENT_NOT_FOUND', 'Patient was not found.');
      return (await repository.listRecordSummaries(patientId)).map((item) => ({ id: id(item), patient_name: item.patient_id?.full_name ?? null, encounter_at: iso(item.encounter_at), attending_doctor: item.doctor_id?.user_profile_id?.display_name ?? null }));
    },
  };
}
