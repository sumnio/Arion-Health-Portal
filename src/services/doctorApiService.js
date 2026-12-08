import { apiErrorMessage } from './apiClient.js';
import { doctorApiRepository } from '../repositories/doctorApiRepository.js';
import { clinicDateTimeParts, clinicToday, formatSlot } from './dateTimeService.js';
import { appointmentDisplayStatus } from './appointmentDisplayStatus.js';

export const doctorWeekDays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const visitLabels = { general_consultation: 'General Consultation', follow_up: 'Follow-up', check_up: 'Check-up' };

export function isPendingCompletion(item) {
  return Boolean(item?.check_in_at && item?.medical_record_id && !['completed', 'cancelled', 'no_show'].includes(item.status));
}

export function normalizeDoctorAppointment(item) {
  const local = clinicDateTimeParts(item.appointment_at);
  const pendingCompletion = isPendingCompletion(item);
  return {
    ...item, pendingCompletion, displayStatus: item.display_status ?? (pendingCompletion ? 'Pending Completion' : appointmentDisplayStatus(item.status, item.check_in_at)), date: local.date, time: local.time, timeLabel: formatSlot(local.time),
    patient: item.patient ?? null, patientName: item.patient?.full_name ?? 'Patient unavailable',
    patientPath: item.patient?.id ? `/doctor/patients/${item.patient.id}` : null,
    visitLabel: visitLabels[item.visit_type] ?? item.visit_type,
  };
}

function normalizeDoctorHistory(result) {
  const limit = Number.isInteger(result.limit) && result.limit > 0 ? result.limit : 10;
  const total = Number.isInteger(result.total) && result.total >= 0 ? result.total : 0;
  return {
    items: (result.items ?? []).map(normalizeDoctorAppointment),
    page: Number.isInteger(result.page) && result.page > 0 ? result.page : 1,
    limit,
    total,
    pageCount: Number.isInteger(result.page_count) && result.page_count > 0
      ? result.page_count
      : Math.max(1, Math.ceil(total / limit)),
    range: result.range ?? null,
  };
}

function normalizeRecord(item) {
  return {
    ...item,
    doctor: item.doctor?.display_name ?? 'Doctor unavailable',
    doctorProfile: item.doctor ?? null,
    patient: item.patient ?? null,
    patientName: item.patient?.full_name ?? 'Patient unavailable',
    appointment_id: item.appointment?.id ?? null,
    prescriptions: item.prescriptions ?? [],
  };
}

function normalizePrescriptionHistory(result) {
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
}

function normalizeCertificate(item, patientName = '') {
  return {
    ...item, patientName,
    doctor: item.doctor?.display_name ?? 'Doctor unavailable',
    specialty: item.doctor?.specialty ?? '',
    license_number: item.doctor?.license_number ?? 'Not available',
    ptr_number: item.doctor?.ptr_number ?? 'Not available',
    signature_available: item.doctor?.signature_available === true,
  };
}

function normalizeDoctorCertificates(history, patientName = '') {
  const pagination = history.certificate_pagination ?? {};
  return {
    items: (history.medical_certificates ?? []).map((item) => normalizeCertificate(item, patientName)),
    filter: history.certificate_filter ?? 'all',
    pagination: {
      page: Number.isInteger(pagination.page) && pagination.page > 0 ? pagination.page : 1,
      pageSize: Number.isInteger(pagination.page_size) && pagination.page_size > 0 ? pagination.page_size : 5,
      total: Number.isInteger(pagination.total) && pagination.total >= 0 ? pagination.total : 0,
      pageCount: Number.isInteger(pagination.page_count) && pagination.page_count > 0 ? pagination.page_count : 1,
    },
  };
}

export function doctorApiErrorMessage(error, fallback = 'Unable to load Doctor data.') {
  return apiErrorMessage(error, { fallback, forbidden: 'You do not have access to this Doctor information.', notFound: fallback });
}

export function createDoctorApiService(repository = doctorApiRepository) {
  const service = {
    publicationWindow(now = new Date()) {
      const start = clinicToday(now); const date = new Date(`${start}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + 30);
      return { start, end: date.toISOString().slice(0, 10) };
    },
    async getAppointments(filters) { return (await repository.getAppointments(filters)).map(normalizeDoctorAppointment); },
    async getAppointmentHistory(filters) { return normalizeDoctorHistory(await repository.getAppointmentHistory(filters)); },
    async getRelatedPatients(now = new Date()) {
      const appointments = await service.getAppointments({ directory: true });
      const related = new Map();
      for (const appointment of appointments) {
        if (!appointment.patient?.id) continue;
        const current = related.get(appointment.patient.id) ?? { patient: appointment.patient, appointments: [] };
        current.appointments.push(appointment);
        related.set(appointment.patient.id, current);
      }
      return [...related.values()].map((entry) => {
        const ordered = [...entry.appointments].sort((left, right) => new Date(left.appointment_at) - new Date(right.appointment_at));
        const past = ordered.filter((item) => new Date(item.appointment_at) <= now);
        const upcoming = ordered.find((item) => ['pending', 'confirmed'].includes(item.status) && new Date(item.appointment_at) > now) ?? null;
        return { patient: entry.patient, mostRecentAppointment: past.at(-1) ?? null, upcomingAppointment: upcoming, relatedAppointment: upcoming ?? past.at(-1) ?? ordered.at(-1) };
      }).sort((left, right) => (left.patient.full_name ?? '').localeCompare(right.patient.full_name ?? ''));
    },
    async getDashboard() {
      const date = clinicToday(); const [appointments, allAppointments] = await Promise.all([service.getAppointments({ date }), service.getAppointments({})]);
      const upcoming = appointments.filter((item) => ['pending', 'confirmed'].includes(item.status) && new Date(item.appointment_at) >= new Date());
      const pendingCompletions = allAppointments.filter(isPendingCompletion).sort((left, right) => new Date(left.appointment_at) - new Date(right.appointment_at));
      return { date, appointments, upcoming, pendingCompletions, total: appointments.length, completed: appointments.filter((item) => item.status === 'completed').length, nextPatient: upcoming[0] ?? null };
    },
    async getAvailability() {
      const [recurring, published, blocked] = await Promise.all([repository.getRecurringAvailability(), repository.getPublishedAvailability(), repository.getBlockedTimes()]);
      return { recurring, published: published.map((item) => ({ ...item, date: item.availability_date })), blocked };
    },
    async getPatientContext(patientId, selection = {}) {
      const [appointments, history] = await Promise.all([service.getAppointments({ patientId }), repository.getPatientHistory(patientId)]);
      const appointment = (selection.appointmentId && appointments.find((item) => item.id === selection.appointmentId))
        || appointments.find((item) => ['confirmed', 'pending'].includes(item.status)) || appointments.at(-1);
      if (!appointment || appointment.patient?.id !== patientId) return null;
      const records = (history.medical_records ?? []).map(normalizeRecord);
      const certificateResult = normalizeDoctorCertificates(history, appointment.patient.full_name);
      const certificates = certificateResult.items;
      const existingRecord = records.find((item) => item.appointment_id === appointment.id) ?? null;
      const priorityHistory = await repository.getPriorityHistory(appointment.id);
      const canAddRecord = appointment.status === 'confirmed' && !existingRecord;
      const canComplete = appointment.status === 'confirmed' && Boolean(appointment.check_in_at) && Boolean(existingRecord);
      const consultationMessage = existingRecord && appointment.status === 'completed' ? 'Consultation completed. The saved medical record is read-only.'
        : existingRecord ? 'Medical record saved. Mark the consultation completed when it is finished.'
          : appointment.status === 'cancelled' ? 'This appointment was cancelled. Medical record creation is unavailable.'
            : appointment.status === 'no_show' ? 'The patient did not attend this appointment. Medical record creation is unavailable.'
              : ['pending', 'confirmed'].includes(appointment.status) && !appointment.check_in_at ? 'This appointment is Scheduled. Staff will confirm arrival at the clinic.'
                : canAddRecord ? 'Review the patient information before adding a medical record.' : 'This appointment is not eligible for a medical record.';
      return { patient: appointment.patient, appointment, records, certificates, certificateFilter: certificateResult.filter, certificatePagination: certificateResult.pagination, priorityHistory, existingRecord, canAddRecord, canComplete, consultationMessage };
    },
    async getPatientPrescriptions(patientId, { page = 1 } = {}) {
      return normalizePrescriptionHistory(await repository.getPatientPrescriptions(patientId, { page }));
    },
    async getPatientCertificates(patientId, options = {}, patientName = '') {
      return normalizeDoctorCertificates(await repository.getPatientHistory(patientId, options), patientName);
    },
    async createMedicalRecord(appointmentId, values) {
      const attachments = [];
      const payload = {
        diagnosis: values.diagnosis.trim(), notes: values.notes?.trim() || null, follow_up: values.follow_up?.trim() || null,
        follow_up_required: values.follow_up_required === true,
        follow_up_recommended_date: values.follow_up_required ? values.follow_up_recommended_date : null,
        follow_up_reason: values.follow_up_required ? values.follow_up_reason.trim() : null,
        prescriptions: (values.prescriptions ?? []).map(({ medicine, dosage, instructions, attachment }) => {
          const item = { medicine: medicine.trim() || null, dosage: dosage.trim() || null, instructions: instructions?.trim() || null };
          if (attachment) {
            item.attachment_index = attachments.length;
            attachments.push(attachment);
          }
          return item;
        }),
      };
      if (!attachments.length) return normalizeRecord(await repository.createMedicalRecord(appointmentId, payload));
      const formData = new FormData();
      formData.append('payload', JSON.stringify(payload));
      attachments.forEach((file) => formData.append('attachments', file, file.name));
      return normalizeRecord(await repository.createMedicalRecord(appointmentId, formData));
    },
    async getRecord(id) { return normalizeRecord(await repository.getRecord(id)); },
    downloadPrescriptionAttachment: (id, options) => repository.downloadPrescriptionAttachment(id, options),
    async issueCertificate(recordId, values, patientName = '') {
      const created = await repository.createCertificate(recordId, {
        purpose: values.purpose,
        ...(values.purpose === 'Other' ? { custom_purpose: values.custom_purpose.trim() } : {}),
        diagnosis_summary: values.diagnosis_summary.trim(), recommendation: values.recommendation.trim(),
        valid_until: values.valid_until,
      });
      return normalizeCertificate(await repository.getCertificate(created.id), patientName);
    },
    previewCertificatePdf(recordId, values, options) {
      return repository.previewCertificatePdf(recordId, {
        purpose: values.purpose,
        ...(values.purpose === 'Other' ? { custom_purpose: values.custom_purpose.trim() } : {}),
        diagnosis_summary: values.diagnosis_summary.trim(),
        recommendation: values.recommendation.trim(),
        valid_until: values.valid_until,
      }, options);
    },
    async getCertificate(id) { return normalizeCertificate(await repository.getCertificate(id)); },
    downloadCertificatePdf: (id, options) => repository.downloadCertificatePdf(id, options),
    completeAppointment: (id) => repository.completeAppointment(id),
  };
  return service;
}

export const doctorApiService = createDoctorApiService();
