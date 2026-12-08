import { apiClient } from '../services/apiClient.js';

export function createDoctorApiRepository(client = apiClient) {
  const request = (path, options) => client.request(path, options);
  return {
    async getAppointments(filters = {}) {
      const query = new URLSearchParams();
      if (filters.date) query.set('date', filters.date);
      if (filters.patientId) query.set('patient_id', filters.patientId);
      if (filters.directory) query.set('directory', 'true');
      const suffix = query.size ? `?${query}` : '';
      return (await request(`/api/doctor/appointments${suffix}`)).appointments;
    },
    async getAppointmentHistory(filters = {}) {
      const query = new URLSearchParams({
        range: filters.range ?? 'last_30_days',
        status: filters.status ?? 'all',
        visit_type: filters.visitType ?? 'all',
        page: String(filters.page ?? 1),
      });
      if (filters.patientSearch) query.set('patient_search', filters.patientSearch);
      if (filters.range === 'custom') {
        if (filters.from) query.set('from', filters.from);
        if (filters.to) query.set('to', filters.to);
      }
      return (await request(`/api/doctor/appointments/history?${query}`)).history;
    },
    async getPriorityHistory(appointmentId) { return (await request(`/api/doctor/appointments/${encodeURIComponent(appointmentId)}/priority-history`)).priority_history; },
    async getRecurringAvailability() { return (await request('/api/doctor/availability')).availability; },
    async getPublishedAvailability() { return (await request('/api/doctor/published-availability')).published_availability; },
    async getBlockedTimes() { return (await request('/api/doctor/blocked-times')).blocked_times; },
    async getSignatureStatus() { return (await request('/api/doctor/profile/signature/status')).signature; },
    async getSignatureImage() { return client.download('/api/doctor/profile/signature'); },
    async uploadSignature(formData) { return (await client.upload('/api/doctor/profile/signature', formData, { method: 'POST' })).signature; },
    async getPatientHistory(patientId, { certificateStatus = 'all', certificatePage = 1 } = {}) {
      const query = new URLSearchParams({ certificate_status: certificateStatus, certificate_page: String(certificatePage) });
      return request(`/api/doctor/patients/${encodeURIComponent(patientId)}/records?${query}`);
    },
    async getPatientPrescriptions(patientId, { page = 1 } = {}) {
      return request(`/api/doctor/patients/${encodeURIComponent(patientId)}/prescriptions?page=${encodeURIComponent(page)}`);
    },
    async listSupportingDocuments(appointmentId) {
      return (await request(`/api/doctor/appointments/${encodeURIComponent(appointmentId)}/supporting-documents`)).supporting_documents;
    },
    async downloadSupportingDocument(appointmentId, documentId) {
      return client.download(`/api/doctor/appointments/${encodeURIComponent(appointmentId)}/supporting-documents/${encodeURIComponent(documentId)}`);
    },
    async getRecord(recordId) { return (await request(`/api/doctor/records/${encodeURIComponent(recordId)}`)).medical_record; },
    async downloadPrescriptionAttachment(prescriptionId, { inline = false } = {}) {
      const suffix = inline ? '?disposition=inline' : '';
      return client.download(`/api/doctor/prescriptions/${encodeURIComponent(prescriptionId)}/attachment${suffix}`);
    },
    async createMedicalRecord(appointmentId, payload) {
      const path = `/api/doctor/appointments/${encodeURIComponent(appointmentId)}/medical-record`;
      const response = payload instanceof FormData
        ? await client.upload(path, payload, { method: 'POST' })
        : await request(path, { method: 'POST', body: payload });
      return response.medical_record;
    },
    async createCertificate(recordId, payload) { return (await request(`/api/doctor/records/${encodeURIComponent(recordId)}/certificates`, { method: 'POST', body: payload })).medical_certificate; },
    async previewCertificatePdf(recordId, payload, options = {}) { return client.download(`/api/doctor/records/${encodeURIComponent(recordId)}/certificates/preview`, { ...options, method: 'POST', body: payload }); },
    async getCertificate(certificateId) { return (await request(`/api/doctor/certificates/${encodeURIComponent(certificateId)}`)).medical_certificate; },
    async downloadCertificatePdf(certificateId, options = {}) { return client.download(`/api/doctor/certificates/${encodeURIComponent(certificateId)}/pdf`, options); },
    async completeAppointment(appointmentId) { return (await request(`/api/doctor/appointments/${encodeURIComponent(appointmentId)}/complete`, { method: 'PATCH' })).appointment; },
  };
}

export const doctorApiRepository = createDoctorApiRepository();
