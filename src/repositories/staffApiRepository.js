import { apiClient } from '../services/apiClient.js';

export function createStaffApiRepository(client = apiClient) {
  const request = (path, options) => client.request(path, options);
  return {
    async getAppointments(date) { return (await request(`/api/staff/appointments?date=${encodeURIComponent(date)}`)).appointments; },
    async getAppointmentHistory(filters = {}) {
      const query = new URLSearchParams({ range: filters.range ?? 'last_30_days', status: filters.status ?? 'all', visit_type: filters.visitType ?? 'all', page: String(filters.page ?? 1) });
      if (filters.doctorId) query.set('doctor_id', filters.doctorId);
      if (filters.patientSearch) query.set('patient_search', filters.patientSearch);
      if (filters.range === 'custom') { if (filters.from) query.set('from', filters.from); if (filters.to) query.set('to', filters.to); }
      return (await request(`/api/staff/appointments/history?${query}`)).history;
    },
    async getDoctors() { return (await request('/api/staff/doctors')).doctors; },
    async getAvailableSlots(id, date) { return request(`/api/staff/doctors/${encodeURIComponent(id)}/available-slots?date=${encodeURIComponent(date)}`); },
    async getDoctorSchedule(id) { return (await request(`/api/staff/doctors/${encodeURIComponent(id)}/schedule`)).schedule; },
    async createDoctorAvailability(id, payload) { return (await request(`/api/staff/doctors/${encodeURIComponent(id)}/availability`, { method: 'POST', body: payload })).availability; },
    async updateDoctorAvailability(id, availabilityId, payload) { return (await request(`/api/staff/doctors/${encodeURIComponent(id)}/availability/${encodeURIComponent(availabilityId)}`, { method: 'PATCH', body: payload })).availability; },
    async deleteDoctorAvailability(id, availabilityId) { return request(`/api/staff/doctors/${encodeURIComponent(id)}/availability/${encodeURIComponent(availabilityId)}`, { method: 'DELETE' }); },
    async createPublishedAvailability(id, payload) { return (await request(`/api/staff/doctors/${encodeURIComponent(id)}/published-availability`, { method: 'POST', body: payload })).published_availability; },
    async updatePublishedAvailability(id, publishedId, payload) { return (await request(`/api/staff/doctors/${encodeURIComponent(id)}/published-availability/${encodeURIComponent(publishedId)}`, { method: 'PATCH', body: payload })).published_availability; },
    async excludePublishedAvailabilityDate(id, publishedId, availabilityDate) { return request(`/api/staff/doctors/${encodeURIComponent(id)}/published-availability/${encodeURIComponent(publishedId)}/exceptions`, { method: 'POST', body: { availability_date: availabilityDate } }); },
    async deletePublishedAvailability(id, publishedId) { return request(`/api/staff/doctors/${encodeURIComponent(id)}/published-availability/${encodeURIComponent(publishedId)}`, { method: 'DELETE' }); },
    async createBlockedTime(id, payload) { return (await request(`/api/staff/doctors/${encodeURIComponent(id)}/blocked-times`, { method: 'POST', body: payload })).blocked_time; },
    async deleteBlockedTime(id, blockedId) { return request(`/api/staff/doctors/${encodeURIComponent(id)}/blocked-times/${encodeURIComponent(blockedId)}`, { method: 'DELETE' }); },
    async rescheduleAffectedAppointment(id, appointmentAt) { return (await request(`/api/staff/appointments/${encodeURIComponent(id)}/doctor-unavailability-reschedule`, { method: 'PATCH', body: { appointment_at: appointmentAt } })).appointment; },
    async searchPatients(search = '') { return (await request(`/api/staff/patients?search=${encodeURIComponent(search)}`)).patients; },
    async getPortalInvitations({ search = '', status = 'all', page = 1 } = {}) {
      const query = new URLSearchParams({ search, status, page: String(page) });
      return (await request(`/api/staff/portal-invitations?${query}`)).portal_invitations;
    },
    async portalInvitationAction(patientId, action, email) {
      return (await request(`/api/staff/portal-invitations/${encodeURIComponent(patientId)}/action`, { method: 'POST', body: { action, ...(email ? { email } : {}) } })).portal_invitation;
    },
    async getPatient(id) { return (await request(`/api/staff/patients/${encodeURIComponent(id)}`)).patient; },
    async getPatientDetails(id) { return request(`/api/staff/patients/${encodeURIComponent(id)}`); },
    async checkWalkInDuplicates(payload) { return (await request('/api/staff/patients/walk-in/duplicate-check', { method: 'POST', body: payload })).duplicate_review; },
    async registerWalkIn(payload) { return (await request('/api/staff/patients/walk-in', { method: 'POST', body: payload })).patient; },
    async createWalkInAppointment(patientId, payload) { return (await request(`/api/staff/patients/${encodeURIComponent(patientId)}/walk-in-appointments`, { method: 'POST', body: payload })).appointment; },
    async resendPortalInvitation(patientId, email) { return (await request(`/api/staff/patients/${encodeURIComponent(patientId)}/portal-invitation`, { method: 'POST', body: email ? { email } : {} })).portal_invitation; },
    async getQueue() { return (await request('/api/staff/queue')).queue; },
    async confirmAppointment(id) { return (await request(`/api/staff/appointments/${encodeURIComponent(id)}/confirm`, { method: 'PATCH' })).appointment; },
    async checkIn(id) { return (await request(`/api/staff/appointments/${encodeURIComponent(id)}/check-in`, { method: 'PATCH' })).queue_entry; },
    async updatePriority(id, payload) { return (await request(`/api/staff/appointments/${encodeURIComponent(id)}/priority`, { method: 'PATCH', body: payload })).appointment; },
    async getPriorityHistory(id) { return (await request(`/api/staff/appointments/${encodeURIComponent(id)}/priority-history`)).priority_history; },
    async markNoShow(id) { return (await request(`/api/staff/appointments/${encodeURIComponent(id)}/no-show`, { method: 'PATCH' })).appointment; },
    async cancelAppointment(id) { return (await request(`/api/staff/appointments/${encodeURIComponent(id)}/cancel`, { method: 'PATCH' })).appointment; },
    async getRecordSummary(patientId) { return (await request(`/api/staff/patients/${encodeURIComponent(patientId)}/record-summary`)).medical_record_summaries; },
    async getPwdVerifications(page = 1) { return (await request(`/api/staff/pwd-verifications?page=${encodeURIComponent(page)}&limit=10`)).pwd_verifications; },
    async getPwdVerification(id) { return (await request(`/api/staff/pwd-verifications/${encodeURIComponent(id)}`)).pwd_verification; },
    async getPwdVerificationDocument(id, side = 'legacy') { return client.download(`/api/staff/pwd-verifications/${encodeURIComponent(id)}/document${side === 'legacy' ? '' : `/${encodeURIComponent(side)}`}`); },
    async verifyPwdVerification(id) { return (await request(`/api/staff/pwd-verifications/${encodeURIComponent(id)}/verify`, { method: 'PATCH' })).pwd_verification; },
    async rejectPwdVerification(id, reason) { return (await request(`/api/staff/pwd-verifications/${encodeURIComponent(id)}/reject`, { method: 'PATCH', body: { reason } })).pwd_verification; },
  };
}

export const staffApiRepository = createStaffApiRepository();
