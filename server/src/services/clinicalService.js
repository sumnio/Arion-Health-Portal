import { createHash } from 'node:crypto';
import { generateCertificateNumber } from '../utils/certificateNumber.js';
import { httpError } from '../utils/httpError.js';
import {
  validateCertificateCreate,
  validateDoctorAppointmentHistoryQuery,
  validateDoctorAppointmentQuery,
  validateDoctorCertificateQuery,
  validateClinicalObjectId,
  validateMedicalRecordCreate,
  validatePatientCertificateQuery,
  validatePrescriptionHistoryQuery,
} from '../validation/clinicalValidation.js';
import { addDays, clinicDate, dateOnlyToUtc, isValidDateOnly, zonedDateTimeToUtc } from '../utils/schedulingTime.js';
import { appointmentHistoryDateRange } from '../utils/appointmentHistory.js';
import { buildCertificateStatement, certificatePurposeDisplay } from './certificateContent.js';
import { certificateValidityStatus } from './certificateValidity.js';
import { invokeNotificationTrigger } from './notificationTriggerService.js';
import { invokeSmsReminderWorkflow } from './smsReminderWorkflow.js';
import { CERTIFICATE_PDF_RENDER_VERSION, buildCertificatePdf } from './certificatePdfService.js';
import { validatePrescriptionAttachmentFiles } from '../validation/prescriptionAttachmentValidation.js';

function id(value) {
  const resolved = value?._id ?? value?.id ?? value;
  return resolved == null ? null : String(resolved);
}
function duplicateKey(error) { return error?.code === 11000; }
function iso(value) { return value ? new Date(value).toISOString() : null; }
function date(value) { return value ? new Date(value).toISOString().slice(0, 10) : null; }
async function streamBuffer(stream, maximum = 2 * 1024 * 1024) {
  const chunks = []; let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > maximum) throw httpError(422, 'DOCTOR_SIGNATURE_INVALID', 'The configured Doctor signature cannot be used.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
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

function doctorView(doctor, signatureAvailable = Boolean(doctor?.signature_path)) {
  return {
    id: id(doctor),
    display_name: doctor?.user_profile_id?.display_name ?? null,
    specialty: doctor?.specialty ?? null,
    license_number: doctor?.license_number ?? null,
    ptr_number: doctor?.ptr_number ?? null,
    signature_available: signatureAvailable,
  };
}

function patientView(patient) {
  return {
    id: id(patient), full_name: patient?.full_name ?? null,
    dob: patient?.dob ? new Date(patient.dob).toISOString().slice(0, 10) : null,
    sex: patient?.sex ?? null, contact_number: patient?.contact_number ?? null,
    allergies: patient?.allergies ?? [], is_pwd: patient?.pwd_verification?.status === 'verified',
    city_municipality: patient?.address && typeof patient.address === 'object' ? patient.address.city_municipality_name ?? null : null,
  };
}

function appointmentView(appointment) {
  if (!appointment) return null;
  return {
    id: id(appointment), appointment_at: iso(appointment.appointment_at), status: appointment.status,
    visit_type: appointment.visit_type, reason: appointment.reason, check_in_at: iso(appointment.check_in_at),
  };
}

export const doctorHistoryDateRange = appointmentHistoryDateRange;

function prescriptionView(item) {
  return {
    id: id(item),
    medicine: item.medicine ?? null,
    dosage: item.dosage ?? null,
    instructions: item.instructions ?? null,
    attachment_available: Boolean(item.attachment_storage_file_id || item.attachment_uploaded_at),
    attachment: item.attachment_uploaded_at ? {
      filename: item.attachment_original_filename,
      mime_type: item.attachment_mime_type,
      size: item.attachment_file_size,
    } : null,
  };
}

function prescriptionHistoryView(item) {
  const record = item.medical_record_id;
  return {
    ...prescriptionView(item),
    issued_at: iso(item.created_at),
    status: 'issued',
    doctor: doctorView(record?.doctor_id),
    medical_record: record ? {
      id: id(record),
      encounter_at: iso(record.encounter_at),
      appointment: appointmentView(record.appointment_id),
    } : null,
  };
}

async function presentRecord(repository, record, suppliedPrescriptions) {
  const prescriptions = suppliedPrescriptions ?? await repository.listPrescriptions(id(record));
  const linkedFollowUp = repository.findLatestLinkedFollowUp
    ? await repository.findLatestLinkedFollowUp(id(record))
    : null;
  return {
    id: id(record), patient: patientView(record.patient_id), doctor: doctorView(record.doctor_id),
    appointment: appointmentView(record.appointment_id), encounter_at: iso(record.encounter_at),
    diagnosis: record.diagnosis, notes: record.notes ?? null, follow_up: record.follow_up ?? null,
    follow_up_required: record.follow_up_required === true,
    follow_up_recommended_date: date(record.follow_up_recommended_date),
    follow_up_reason: record.follow_up_reason ?? null,
    follow_up_appointment: appointmentView(linkedFollowUp),
    prescriptions: prescriptions.map(prescriptionView), created_at: iso(record.created_at), updated_at: iso(record.updated_at),
  };
}

function presentCertificate(item, clinic, currentTime) {
  const medicalRecord = item.medical_record_id;
  const appointment = medicalRecord?.appointment_id;
  const timeZone = clinic.timeZone ?? 'Asia/Manila';
  const purpose = certificatePurposeDisplay({ purposeCode: item.purpose_code, customPurpose: item.custom_purpose, legacyPurpose: item.purpose });
  return {
    id: id(item), medical_certificate_number: item.medical_certificate_number,
    patient_id: id(item.patient_id), doctor: doctorView(item.doctor_id, Boolean(item.pdf_storage_file_id) || Boolean(item.doctor_id?.signature_path)), medical_record_id: id(item.medical_record_id),
    date_issued: date(item.date_issued), purpose, purpose_code: item.purpose_code ?? null,
    custom_purpose: item.custom_purpose ?? null, diagnosis_summary: item.diagnosis_summary,
    recommendation: item.recommendation ?? null,
    statement: buildCertificateStatement({ purposeCode: item.purpose_code, customPurpose: item.custom_purpose, legacyPurpose: item.purpose }),
    consultation_date: appointment?.appointment_at ? clinicDate(new Date(appointment.appointment_at), timeZone) : null,
    valid_until: date(item.valid_until), status: item.status,
    validity_status: certificateValidityStatus(item.valid_until, { now: currentTime, timeZone }),
    clinic,
    pdf_available: Boolean(item.pdf_storage_file_id), legacy_pdf: !item.pdf_storage_file_id,
    created_at: iso(item.created_at), updated_at: iso(item.updated_at),
  };
}

function presentPatientCertificateMetadata(item, clinic, currentTime) {
  return {
    id: id(item),
    medical_certificate_number: item.medical_certificate_number,
    purpose: certificatePurposeDisplay({ purposeCode: item.purpose_code, customPurpose: item.custom_purpose, legacyPurpose: item.purpose }),
    doctor: { display_name: item.doctor_id?.user_profile_id?.display_name ?? null },
    date_issued: date(item.date_issued),
    valid_until: date(item.valid_until),
    validity_status: certificateValidityStatus(item.valid_until, { now: currentTime, timeZone: clinic.timeZone ?? 'Asia/Manila' }),
  };
}

function certificatePdfData(item, clinic) {
  const record = item.medical_record_id;
  const appointment = record?.appointment_id;
  const patient = item.patient_id ?? record?.patient_id;
  const doctor = item.doctor_id;
  return {
    medical_certificate_number: item.medical_certificate_number,
    date_issued: date(item.date_issued),
    consultation_date: appointment?.appointment_at ? clinicDate(new Date(appointment.appointment_at), clinic.timeZone ?? 'Asia/Manila') : null,
    valid_until: date(item.valid_until),
    patient_name: patient?.full_name ?? 'Patient', patient_dob: date(patient?.dob), patient_sex: patient?.sex ?? null,
    purpose: certificatePurposeDisplay({ purposeCode: item.purpose_code, customPurpose: item.custom_purpose, legacyPurpose: item.purpose }),
    statement: buildCertificateStatement({ purposeCode: item.purpose_code, customPurpose: item.custom_purpose, legacyPurpose: item.purpose }),
    diagnosis_summary: item.diagnosis_summary, recommendation: item.recommendation,
    doctor_name: doctor?.user_profile_id?.display_name ?? 'Issuing Doctor', doctor_specialty: doctor?.specialty ?? 'Not available',
    license_number: doctor?.license_number ?? 'Not available', ptr_number: doctor?.ptr_number ?? 'Not available', clinic,
  };
}

export function createClinicalService({ repository, clinic, notificationTriggers, smsReminders, doctorSignatureService, certificateArtifactStorage, prescriptionAttachmentStorage, pdfRenderer = buildCertificatePdf, now = () => new Date(), numberGenerator = generateCertificateNumber, certificateIssuanceEnabled = true }) {
  async function doctorFor(profileId) {
    const doctor = await repository.findDoctorByUserProfileId(profileId);
    if (!doctor) throw httpError(403, 'DOCTOR_PROFILE_REQUIRED', 'An active Doctor profile is required.');
    return doctor;
  }
  async function patientFor(profileId) {
    const patient = await repository.findPatientByUserProfileId(profileId);
    if (!patient) throw httpError(404, 'PATIENT_PROFILE_NOT_FOUND', 'Patient profile was not found.');
    return patient;
  }
  async function prescriptionAttachmentFor(prescriptionId, ownerField, ownerId) {
    validateClinicalObjectId(prescriptionId, 'prescriptionId');
    const prescription = await repository.findPrescriptionWithRecord(prescriptionId);
    const record = prescription?.medical_record_id;
    if (!prescription || !record || id(record[ownerField]) !== id(ownerId)) {
      throw httpError(404, 'PRESCRIPTION_ATTACHMENT_NOT_FOUND', 'Prescription attachment was not found.');
    }
    if (!prescription.attachment_storage_file_id) {
      throw httpError(404, 'PRESCRIPTION_ATTACHMENT_NOT_FOUND', 'Prescription attachment was not found.');
    }
    try {
      return {
        filename: prescription.attachment_original_filename,
        mimeType: prescription.attachment_mime_type,
        size: prescription.attachment_file_size,
        sha256: prescription.attachment_sha256,
        stream: prescriptionAttachmentStorage.openDownload(prescription.attachment_storage_file_id),
      };
    } catch {
      throw httpError(503, 'PRESCRIPTION_ATTACHMENT_UNAVAILABLE', 'The prescription attachment is temporarily unavailable.');
    }
  }

  return {
    async listDoctorAppointments(profileId, filters = {}) {
      filters = validateDoctorAppointmentQuery(filters);
      const doctor = await doctorFor(profileId);
      let start;
      let end;
      if (filters.date != null) {
        if (!isValidDateOnly(filters.date)) throw httpError(400, 'VALIDATION_ERROR', 'date must use YYYY-MM-DD.');
        start = zonedDateTimeToUtc(filters.date, '00:00', clinic.timeZone);
        end = zonedDateTimeToUtc(addDays(filters.date, 1), '00:00', clinic.timeZone);
      }
      if (filters.patient_id != null) validateClinicalObjectId(filters.patient_id, 'patient_id');
      const appointments = await repository.listAppointmentsForDoctor(id(doctor), { start, end, patientId: filters.patient_id, directory: filters.directory });
      const records = await repository.listRecordAppointmentIds(appointments.map((item) => item._id ?? item.id));
      const recordByAppointment = new Map(records.map((record) => [id(record.appointment_id), id(record)]));
      return appointments.map((appointment) => ({
        ...appointmentView(appointment), patient: patientView(appointment.patient_id),
        priority: appointment.priority, medical_record_id: recordByAppointment.get(id(appointment)) ?? null,
      }));
    },
    async listDoctorAppointmentHistory(profileId, query = {}) {
      const filters = validateDoctorAppointmentHistoryQuery(query);
      const doctor = await doctorFor(profileId);
      const current = now();
      const range = doctorHistoryDateRange(filters, current, clinic.timeZone);
      const statuses = filters.status === 'all' ? ['completed', 'cancelled', 'no_show'] : [filters.status];
      const result = range.start < range.end
        ? await repository.listDoctorAppointmentHistory(id(doctor), {
          start: range.start,
          end: range.end,
          statuses,
          patientSearch: filters.patient_search,
          visitType: filters.visit_type === 'all' ? null : filters.visit_type,
          page: filters.page,
          limit: filters.limit,
        })
        : { items: [], total: 0 };
      const records = await repository.listRecordAppointmentIds(result.items.map((item) => item._id ?? item.id));
      const recordByAppointment = new Map(records.map((record) => [id(record.appointment_id), id(record)]));
      return {
        items: result.items.map((appointment) => ({
          ...appointmentView(appointment),
          patient: { id: id(appointment.patient_id), full_name: appointment.patient_id?.full_name ?? null },
          medical_record_id: recordByAppointment.get(id(appointment)) ?? null,
        })),
        page: filters.page,
        limit: filters.limit,
        total: result.total,
        page_count: Math.max(1, Math.ceil(result.total / filters.limit)),
        range: { preset: filters.range, from: range.from, to: range.to, time_zone: clinic.timeZone },
      };
    },
    async priorityHistoryForDoctor(profileId, appointmentId) {
      validateClinicalObjectId(appointmentId, 'appointmentId');
      const doctor = await doctorFor(profileId);
      const appointment = await repository.findAppointmentById(appointmentId);
      if (!appointment) throw httpError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
      if (id(appointment.doctor_id) !== id(doctor)) throw httpError(403, 'FORBIDDEN', 'This appointment is assigned to another Doctor.');
      return (await repository.listPriorityHistory(appointmentId)).map(priorityAuditView);
    },
    async createRecord(profileId, appointmentId, body, files = []) {
      validateClinicalObjectId(appointmentId, 'appointmentId');
      const input = validateMedicalRecordCreate(body, { attachmentCount: files.length });
      const doctor = await doctorFor(profileId);
      const appointment = await repository.findAppointmentById(appointmentId);
      if (!appointment) throw httpError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
      if (id(appointment.doctor_id) !== id(doctor)) throw httpError(403, 'FORBIDDEN', 'This appointment is assigned to another Doctor.');
      if (appointment.status !== 'confirmed') throw httpError(409, 'APPOINTMENT_NOT_ELIGIBLE', 'Only a confirmed appointment can receive a medical record.');
      const consultationDate = clinicDate(new Date(appointment.appointment_at), clinic.timeZone ?? 'Asia/Manila');
      if (input.follow_up_required && input.follow_up_recommended_date < consultationDate) {
        throw httpError(400, 'FOLLOW_UP_DATE_BEFORE_CONSULTATION', 'The recommended follow-up date cannot be before the consultation date.');
      }
      if (await repository.findRecordByAppointmentId(appointmentId)) throw httpError(409, 'MEDICAL_RECORD_EXISTS', 'This appointment already has a medical record.');
      const validatedFiles = validatePrescriptionAttachmentFiles(files);
      const storedFileIds = [];
      let created;
      try {
        const prescriptions = [];
        for (const item of input.prescriptions) {
          const { attachment_index: attachmentIndex, ...structured } = item;
          if (attachmentIndex == null) {
            prescriptions.push(structured);
            continue;
          }
          const file = validatedFiles[attachmentIndex];
          let stored;
          try { stored = await prescriptionAttachmentStorage.upload(file); }
          catch { throw httpError(503, 'PRESCRIPTION_ATTACHMENT_STORAGE_UNAVAILABLE', 'The prescription attachment could not be stored securely.'); }
          storedFileIds.push(stored.storageFileId);
          prescriptions.push({
            ...structured,
            attachment_storage_file_id: stored.storageFileId,
            attachment_mime_type: file.mimeType,
            attachment_file_size: file.size,
            attachment_original_filename: file.originalFilename,
            attachment_sha256: createHash('sha256').update(file.buffer).digest('hex'),
            attachment_uploaded_at: now(),
          });
        }
        created = await repository.createRecordWithPrescriptions({
          patient_id: appointment.patient_id, doctor_id: doctor._id ?? doctor.id,
          appointment_id: appointment._id ?? appointment.id, encounter_at: now(),
          diagnosis: input.diagnosis, notes: input.notes, follow_up: input.follow_up,
          follow_up_required: input.follow_up_required,
          follow_up_recommended_date: input.follow_up_recommended_date
            ? dateOnlyToUtc(input.follow_up_recommended_date)
            : null,
          follow_up_reason: input.follow_up_reason,
        }, prescriptions);
      } catch (error) {
        await Promise.allSettled(storedFileIds.map((storageFileId) => prescriptionAttachmentStorage.delete(storageFileId)));
        if (duplicateKey(error)) throw httpError(409, 'MEDICAL_RECORD_EXISTS', 'This appointment already has a medical record.');
        throw error;
      }
      created.record.patient_id = await repository.findPatientById(id(appointment.patient_id));
      created.record.doctor_id = doctor;
      created.record.appointment_id = appointment;
      return presentRecord(repository, created.record, created.prescriptions);
    },

    async listDoctorPatientRecords(profileId, patientId) {
      validateClinicalObjectId(patientId, 'patientId');
      const doctor = await doctorFor(profileId);
      return Promise.all((await repository.listRecordsForDoctorPatient(id(doctor), patientId)).map((item) => presentRecord(repository, item)));
    },
    async listDoctorPatientCertificates(profileId, patientId, query = {}) {
      validateClinicalObjectId(patientId, 'patientId');
      const filters = validateDoctorCertificateQuery(query);
      const doctor = await doctorFor(profileId);
      const currentTime = now();
      const boundary = dateOnlyToUtc(clinicDate(currentTime, clinic.timeZone ?? 'Asia/Manila'));
      const result = repository.listIssuedCertificatesForDoctorPatient
        ? await repository.listIssuedCertificatesForDoctorPatient(id(doctor), patientId, { ...filters, boundary })
        : { items: [], total: 0 };
      return {
        items: result.items.map((item) => presentCertificate(item, clinic, currentTime)),
        status: filters.status,
        page: filters.page,
        page_size: filters.limit,
        total: result.total,
        page_count: Math.max(1, Math.ceil(result.total / filters.limit)),
      };
    },
    async getDoctorRecord(profileId, recordId) {
      validateClinicalObjectId(recordId, 'recordId');
      const doctor = await doctorFor(profileId);
      const record = await repository.findRecordForDoctor(recordId, id(doctor));
      if (!record) throw httpError(404, 'MEDICAL_RECORD_NOT_FOUND', 'Medical record was not found.');
      return presentRecord(repository, record);
    },
    async getDoctorPrescriptionAttachment(profileId, prescriptionId) {
      const doctor = await doctorFor(profileId);
      return prescriptionAttachmentFor(prescriptionId, 'doctor_id', doctor);
    },
    async listDoctorPatientPrescriptions(profileId, patientId, query = {}) {
      validateClinicalObjectId(patientId, 'patientId');
      const filters = validatePrescriptionHistoryQuery(query);
      const doctor = await doctorFor(profileId);
      const result = await repository.listPrescriptionsForDoctorPatient(id(doctor), patientId, filters);
      return {
        items: result.items.map(prescriptionHistoryView),
        page: filters.page,
        page_size: filters.limit,
        total: result.total,
        page_count: Math.max(1, Math.ceil(result.total / filters.limit)),
      };
    },
    async listPatientRecords(profileId) {
      const patient = await patientFor(profileId);
      return Promise.all((await repository.listRecordsForPatient(id(patient))).map((item) => presentRecord(repository, item)));
    },
    async getPatientRecord(profileId, recordId) {
      validateClinicalObjectId(recordId, 'recordId');
      const patient = await patientFor(profileId);
      const record = await repository.findRecordForPatient(recordId, id(patient));
      if (!record) throw httpError(404, 'MEDICAL_RECORD_NOT_FOUND', 'Medical record was not found.');
      return presentRecord(repository, record);
    },
    async getPatientPrescriptionAttachment(profileId, prescriptionId) {
      const patient = await patientFor(profileId);
      return prescriptionAttachmentFor(prescriptionId, 'patient_id', patient);
    },
    async listPatientPrescriptions(profileId, query = {}) {
      const filters = validatePrescriptionHistoryQuery(query);
      const patient = await patientFor(profileId);
      const result = await repository.listPrescriptionsForPatient(id(patient), filters);
      return {
        items: result.items.map(prescriptionHistoryView),
        page: filters.page,
        page_size: filters.limit,
        total: result.total,
        page_count: Math.max(1, Math.ceil(result.total / filters.limit)),
      };
    },

    async previewCertificate(profileId, recordId, body) {
      if (!certificateIssuanceEnabled) {
        throw httpError(503, 'CERTIFICATE_ISSUANCE_DISABLED', 'Medical certificate issuance is temporarily unavailable.');
      }
      validateClinicalObjectId(recordId, 'recordId');
      const issueDate = dateOnlyToUtc(clinicDate(now(), clinic.timeZone ?? 'Asia/Manila'));
      const input = validateCertificateCreate(body, { dateIssued: issueDate });
      const doctor = await doctorFor(profileId);
      const record = await repository.findRecordForDoctor(recordId, id(doctor));
      if (!record) throw httpError(404, 'MEDICAL_RECORD_NOT_FOUND', 'Medical record was not found.');
      const signature = await doctorSignatureService?.getDoctorSignatureForCertificate(id(doctor));
      let signatureBuffer = null;
      if (signature) {
        try { signatureBuffer = await streamBuffer(signature.stream); }
        catch (error) { if (error?.status) throw error; throw httpError(422, 'DOCTOR_SIGNATURE_INVALID', 'The configured Doctor signature cannot be used.'); }
      }
      const preview = {
        ...input,
        medical_certificate_number: 'DRAFT PREVIEW',
        patient_id: record.patient_id,
        doctor_id: doctor,
        medical_record_id: record,
      };
      const buffer = pdfRenderer(certificatePdfData(preview, clinic), {
        signatureBuffer,
        signatureMissingText: 'Signature not configured - preview only',
      });
      return {
        filename: 'Medical-Certificate-Draft-Preview.pdf',
        buffer,
        sha256: createHash('sha256').update(buffer).digest('hex'),
        size: buffer.length,
      };
    },

    async createCertificate(profileId, recordId, body) {
      if (!certificateIssuanceEnabled) {
        throw httpError(503, 'CERTIFICATE_ISSUANCE_DISABLED', 'Medical certificate issuance is temporarily unavailable.');
      }
      validateClinicalObjectId(recordId, 'recordId');
      const issueDate = dateOnlyToUtc(clinicDate(now(), clinic.timeZone ?? 'Asia/Manila'));
      const input = validateCertificateCreate(body, { dateIssued: issueDate });
      const doctor = await doctorFor(profileId);
      const record = await repository.findRecordForDoctor(recordId, id(doctor));
      if (!record) throw httpError(404, 'MEDICAL_RECORD_NOT_FOUND', 'Medical record was not found.');
      const signature = await doctorSignatureService?.getDoctorSignatureForCertificate(id(doctor));
      if (!signature) throw httpError(409, 'DOCTOR_SIGNATURE_REQUIRED', 'Configure your Doctor signature before issuing a medical certificate.');
      let signatureBuffer;
      try { signatureBuffer = await streamBuffer(signature.stream); }
      catch (error) { if (error?.status) throw error; throw httpError(422, 'DOCTOR_SIGNATURE_INVALID', 'The configured Doctor signature cannot be used.'); }
      for (let attempt = 0; attempt < 3; attempt += 1) {
        let storedArtifact = null;
        try {
          const medicalCertificateNumber = numberGenerator(input.date_issued);
          const pending = {
            ...input, medical_certificate_number: medicalCertificateNumber,
            patient_id: record.patient_id?._id ?? record.patient_id,
            doctor_id: doctor._id ?? doctor.id, medical_record_id: record._id ?? record.id, status: 'issued',
          };
          const pdf = pdfRenderer(certificatePdfData({ ...pending, patient_id: record.patient_id, doctor_id: doctor, medical_record_id: record }, clinic), { signatureBuffer });
          const sha256 = createHash('sha256').update(pdf).digest('hex');
          try { storedArtifact = await certificateArtifactStorage.upload(pdf); }
          catch { throw httpError(503, 'CERTIFICATE_PDF_UNAVAILABLE', 'The certificate PDF could not be stored securely.'); }
          const created = await repository.createCertificate({ ...pending,
            pdf_storage_file_id: storedArtifact.storageFileId, pdf_sha256: sha256, pdf_file_size: pdf.length,
            pdf_render_version: CERTIFICATE_PDF_RENDER_VERSION, pdf_generated_at: now(),
          });
          created.doctor_id = doctor;
          created.patient_id = record.patient_id;
          created.medical_record_id = record;
          return presentCertificate(created, clinic, now());
        } catch (error) {
          if (storedArtifact?.storageFileId) await certificateArtifactStorage.delete(storedArtifact.storageFileId).catch(() => {});
          if (!duplicateKey(error)) throw error;
        }
      }
      throw httpError(409, 'CERTIFICATE_NUMBER_CONFLICT', 'A unique certificate number could not be generated.');
    },
    async getDoctorCertificate(profileId, certificateId) {
      validateClinicalObjectId(certificateId, 'certificateId');
      const doctor = await doctorFor(profileId);
      const certificate = await repository.findCertificateForDoctor(certificateId, id(doctor));
      if (!certificate) throw httpError(404, 'CERTIFICATE_NOT_FOUND', 'Medical certificate was not found.');
      return presentCertificate(certificate, clinic, now());
    },
    async listPatientCertificates(profileId, query = {}) {
      const filters = validatePatientCertificateQuery(query);
      const patient = await patientFor(profileId);
      const currentTime = now();
      const boundary = dateOnlyToUtc(clinicDate(currentTime, clinic.timeZone ?? 'Asia/Manila'));
      const result = await repository.listIssuedCertificatesForPatient(id(patient), { ...filters, boundary });
      return {
        items: result.items.map((item) => {
          const metadata = presentPatientCertificateMetadata(item, clinic, currentTime);
          return filters.view === 'active' ? { ...metadata, medical_record_id: id(item.medical_record_id) } : metadata;
        }),
        view: filters.view,
        page: filters.page,
        page_size: filters.limit,
        total: result.total,
        page_count: Math.max(1, Math.ceil(result.total / filters.limit)),
      };
    },
    async getPatientCertificate(profileId, certificateId) {
      validateClinicalObjectId(certificateId, 'certificateId');
      const patient = await patientFor(profileId);
      const certificate = await repository.findIssuedCertificateForPatient(certificateId, id(patient));
      if (!certificate) throw httpError(404, 'CERTIFICATE_NOT_FOUND', 'Medical certificate was not found.');
      const currentTime = now();
      if (certificateValidityStatus(certificate.valid_until, { now: currentTime, timeZone: clinic.timeZone ?? 'Asia/Manila' }) === 'expired') {
        return presentPatientCertificateMetadata(certificate, clinic, currentTime);
      }
      return presentCertificate(certificate, clinic, currentTime);
    },
    async getDoctorCertificatePdf(profileId, certificateId) {
      validateClinicalObjectId(certificateId, 'certificateId');
      const doctor = await doctorFor(profileId);
      const certificate = await repository.findCertificateForDoctor(certificateId, id(doctor));
      if (!certificate) throw httpError(404, 'CERTIFICATE_NOT_FOUND', 'Medical certificate was not found.');
      return certificatePdf(certificate);
    },
    async getPatientCertificatePdf(profileId, certificateId) {
      validateClinicalObjectId(certificateId, 'certificateId');
      const patient = await patientFor(profileId);
      const certificate = await repository.findIssuedCertificateForPatient(certificateId, id(patient));
      if (!certificate) throw httpError(404, 'CERTIFICATE_NOT_FOUND', 'Medical certificate was not found.');
      const currentTime = now();
      if (certificateValidityStatus(certificate.valid_until, { now: currentTime, timeZone: clinic.timeZone ?? 'Asia/Manila' }) === 'expired') {
        throw httpError(403, 'CERTIFICATE_EXPIRED', 'Expired certificates are archived and their PDF is no longer available to Patients.');
      }
      return certificatePdf(certificate);
    },

    async completeConsultation(profileId, appointmentId) {
      validateClinicalObjectId(appointmentId, 'appointmentId');
      const doctor = await doctorFor(profileId);
      const appointment = await repository.findAppointmentById(appointmentId);
      if (!appointment) throw httpError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
      if (id(appointment.doctor_id) !== id(doctor)) throw httpError(403, 'FORBIDDEN', 'This appointment is assigned to another Doctor.');
      if (appointment.status !== 'confirmed') throw httpError(409, 'APPOINTMENT_NOT_ELIGIBLE', 'Only a confirmed appointment can be completed.');
      if (!appointment.check_in_at) throw httpError(409, 'PATIENT_NOT_CHECKED_IN', 'The patient must be checked in before completion.');
      if (!(await repository.findRecordByAppointmentId(appointmentId))) throw httpError(409, 'MEDICAL_RECORD_REQUIRED', 'Save the medical record before completing the consultation.');
      const completed = await repository.completeConfirmedCheckedIn(appointmentId, id(doctor));
      if (!completed) throw httpError(409, 'APPOINTMENT_NOT_ELIGIBLE', 'The appointment can no longer be completed.');
      await invokeNotificationTrigger(notificationTriggers, 'appointmentCompleted', {
        appointmentId: completed._id ?? completed.id,
        patientId: completed.patient_id?._id ?? completed.patient_id,
      });
      await invokeSmsReminderWorkflow(smsReminders, 'appointmentCompleted', {
        appointmentId: completed._id ?? completed.id,
      });
      return { id: id(completed), status: completed.status, medical_record_preserved: true };
    },
  };

  function certificatePdf(certificate) {
    const filename = `Medical-Certificate-${plainCertificateNumber(certificate.medical_certificate_number)}.pdf`;
    if (certificate.pdf_storage_file_id) return {
      filename, stream: certificateArtifactStorage.openDownload(certificate.pdf_storage_file_id),
      sha256: certificate.pdf_sha256, size: certificate.pdf_file_size, legacy: false,
    };
    const buffer = pdfRenderer(certificatePdfData(certificate, clinic), { signatureBuffer: null });
    return { filename, buffer, sha256: createHash('sha256').update(buffer).digest('hex'), size: buffer.length, legacy: true };
  }
}

function plainCertificateNumber(value) { return String(value ?? 'certificate').replace(/[^A-Za-z0-9._-]+/g, '-'); }
