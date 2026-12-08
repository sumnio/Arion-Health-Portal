import mongoose from 'mongoose';
import {
  Appointment,
  AppointmentPriorityAudit,
  Doctor,
  MedicalCertificate,
  MedicalRecord,
  Patient,
  Prescription,
} from '../models/index.js';

const doctorPopulation = {
  path: 'doctor_id',
  select: 'specialty license_number ptr_number signature_path user_profile_id',
  populate: { path: 'user_profile_id', select: 'display_name' },
};
const patientPopulation = {
  path: 'patient_id',
  select: 'full_name dob sex contact_number allergies address',
  populate: { path: 'pwd_verification', select: 'patient_id status' },
};
const recordPopulation = [doctorPopulation, patientPopulation, { path: 'appointment_id', select: 'appointment_at status visit_type reason check_in_at' }];
const certificatePopulation = [
  doctorPopulation,
  patientPopulation,
  { path: 'medical_record_id', select: 'appointment_id patient_id', populate: { path: 'appointment_id', select: 'appointment_at' } },
];

export const clinicalRepository = {
  async findDoctorByUserProfileId(userProfileId) {
    return Doctor.findOne({ user_profile_id: userProfileId })
      .populate({ path: 'user_profile_id', select: 'display_name' })
      .lean();
  },
  async findPatientByUserProfileId(userProfileId) {
    return Patient.findOne({ user_profile_id: userProfileId }).lean();
  },
  async findPatientById(patientId) {
    return Patient.findById(patientId)
      .populate({ path: 'pwd_verification', select: 'patient_id status' })
      .lean();
  },
  async findAppointmentById(id) { return Appointment.findById(id).lean(); },
  async listPriorityHistory(id) {
    return AppointmentPriorityAudit.find({ appointment_id: id })
      .sort({ created_at: 1, _id: 1 })
      .populate({ path: 'staff_actor_user_profile_id', select: 'display_name' })
      .lean();
  },
  async findRecordByAppointmentId(id) { return MedicalRecord.findOne({ appointment_id: id }).lean(); },
  async listAppointmentsForDoctor(doctorId, { start, end, patientId, directory = false } = {}) {
    const query = { doctor_id: doctorId };
    if (patientId) query.patient_id = patientId;
    if (directory) {
      const eligiblePatientIds = await Patient.find({ approval_status: { $nin: ['pending_review', 'rejected'] } }).distinct('_id');
      query.patient_id = { ...(patientId ? { $eq: patientId } : {}), $in: eligiblePatientIds };
    }
    if (start && end) query.appointment_at = { $gte: start, $lt: end };
    return Appointment.find(query).sort({ appointment_at: 1 }).populate(patientPopulation).lean();
  },
  async listDoctorAppointmentHistory(doctorId, { start, end, statuses, patientSearch, visitType, page, limit }) {
    const query = {
      doctor_id: doctorId,
      appointment_at: { $gte: start, $lt: end },
      status: { $in: statuses },
    };
    if (visitType) query.visit_type = visitType;
    if (patientSearch) {
      const escaped = patientSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const patientIds = await Patient.find({ full_name: { $regex: escaped, $options: 'i' } }).distinct('_id');
      query.patient_id = { $in: patientIds };
    }
    const [items, total] = await Promise.all([
      Appointment.find(query)
        .select('patient_id appointment_at status visit_type reason check_in_at')
        .sort({ appointment_at: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({ path: 'patient_id', select: 'full_name' })
        .lean(),
      Appointment.countDocuments(query),
    ]);
    return { items, total };
  },
  async listRecordAppointmentIds(appointmentIds) {
    return MedicalRecord.find({ appointment_id: { $in: appointmentIds } }).select('_id appointment_id').lean();
  },

  async createRecordWithPrescriptions(recordData, prescriptionInputs) {
    const session = await mongoose.startSession();
    try {
      let record;
      let prescriptions = [];
      try {
        await session.withTransaction(async () => {
          [record] = await MedicalRecord.create([recordData], { session });
          if (prescriptionInputs.length) {
            prescriptions = await Prescription.create(
              prescriptionInputs.map((item) => ({ ...item, medical_record_id: record._id })),
              { session },
            );
          }
        });
      } catch (error) {
        const transactionUnavailable = error?.code === 20 || /Transaction numbers are only allowed|replica set/i.test(error?.message ?? '');
        if (!transactionUnavailable) throw error;
        record = await MedicalRecord.create(recordData);
        try {
          if (prescriptionInputs.length) {
            prescriptions = await Prescription.create(
              prescriptionInputs.map((item) => ({ ...item, medical_record_id: record._id })),
            );
          }
        } catch (creationError) {
          await Prescription.deleteMany({ medical_record_id: record._id });
          await MedicalRecord.deleteOne({ _id: record._id });
          throw creationError;
        }
      }
      return { record: record.toObject(), prescriptions: prescriptions.map((item) => item.toObject()) };
    } finally {
      await session.endSession();
    }
  },

  async listRecordsForPatient(patientId) {
    return MedicalRecord.find({ patient_id: patientId }).sort({ encounter_at: -1 }).populate(recordPopulation).lean();
  },
  async findRecordForPatient(recordId, patientId) {
    return MedicalRecord.findOne({ _id: recordId, patient_id: patientId }).populate(recordPopulation).lean();
  },
  async listRecordsForDoctorPatient(doctorId, patientId) {
    return MedicalRecord.find({ doctor_id: doctorId, patient_id: patientId }).sort({ encounter_at: -1 }).populate(recordPopulation).lean();
  },
  async findRecordForDoctor(recordId, doctorId) {
    return MedicalRecord.findOne({ _id: recordId, doctor_id: doctorId }).populate(recordPopulation).lean();
  },
  async listPrescriptions(recordId) {
    return Prescription.find({ medical_record_id: recordId }).sort({ created_at: 1 }).lean();
  },
  async findPrescriptionWithRecord(prescriptionId) {
    return Prescription.findById(prescriptionId)
      .select('+attachment_storage_file_id +attachment_sha256')
      .populate({ path: 'medical_record_id', select: 'patient_id doctor_id appointment_id' })
      .lean();
  },
  async listPrescriptionsForDoctorPatient(doctorId, patientId, { page, limit }) {
    const recordIds = await MedicalRecord.find({ doctor_id: doctorId, patient_id: patientId }).distinct('_id');
    const query = { medical_record_id: { $in: recordIds } };
    const [items, total] = await Promise.all([
      Prescription.find(query)
        .sort({ created_at: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({
          path: 'medical_record_id',
          select: 'patient_id doctor_id appointment_id encounter_at',
          populate: { path: 'appointment_id', select: 'appointment_at status visit_type' },
        })
        .lean(),
      Prescription.countDocuments(query),
    ]);
    return { items, total };
  },
  async listPrescriptionsForPatient(patientId, { page, limit }) {
    const recordIds = await MedicalRecord.find({ patient_id: patientId }).distinct('_id');
    const query = { medical_record_id: { $in: recordIds } };
    const [items, total] = await Promise.all([
      Prescription.find(query)
        .sort({ created_at: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({
          path: 'medical_record_id',
          select: 'patient_id doctor_id appointment_id encounter_at',
          populate: [
            { path: 'doctor_id', select: 'specialty user_profile_id', populate: { path: 'user_profile_id', select: 'display_name' } },
            { path: 'appointment_id', select: 'appointment_at status visit_type' },
          ],
        })
        .lean(),
      Prescription.countDocuments(query),
    ]);
    return { items, total };
  },
  async findLatestLinkedFollowUp(recordId) {
    return Appointment.findOne({ source_medical_record_id: recordId })
      .select('appointment_at status visit_type reason check_in_at source_medical_record_id')
      .sort({ created_at: -1, _id: -1 })
      .lean();
  },

  async createCertificate(data) { return (await MedicalCertificate.create(data)).toObject(); },
  async listIssuedCertificatesForPatient(patientId, { view, boundary, page, limit }) {
    const validity = view === 'archived'
      ? { valid_until: { $ne: null, $lt: boundary } }
      : { $or: [{ valid_until: null }, { valid_until: { $gte: boundary } }] };
    const query = { patient_id: patientId, status: 'issued', ...validity };
    const [items, total] = await Promise.all([
      MedicalCertificate.find(query)
        .sort({ date_issued: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate(certificatePopulation)
        .lean(),
      MedicalCertificate.countDocuments(query),
    ]);
    return { items, total };
  },
  async findIssuedCertificateForPatient(id, patientId) {
    return MedicalCertificate.findOne({ _id: id, patient_id: patientId, status: 'issued' }).populate(certificatePopulation).lean();
  },
  async findCertificateForDoctor(id, doctorId) {
    return MedicalCertificate.findOne({ _id: id, doctor_id: doctorId }).populate(certificatePopulation).lean();
  },
  async listIssuedCertificatesForDoctorPatient(doctorId, patientId, { status, boundary, page, limit }) {
    const validity = status === 'active' ? { valid_until: { $gte: boundary } }
      : status === 'expired' ? { valid_until: { $ne: null, $lt: boundary } }
        : status === 'legacy' ? { valid_until: null }
          : {};
    const query = { doctor_id: doctorId, patient_id: patientId, status: 'issued', ...validity };
    const [items, total] = await Promise.all([
      MedicalCertificate.find(query)
        .sort({ date_issued: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate(certificatePopulation)
        .lean(),
      MedicalCertificate.countDocuments(query),
    ]);
    return { items, total };
  },

  async completeConfirmedCheckedIn(id, doctorId) {
    return Appointment.findOneAndUpdate(
      { _id: id, doctor_id: doctorId, status: 'confirmed', check_in_at: { $ne: null } },
      { $set: { status: 'completed' } },
      { new: true, runValidators: true },
    ).lean();
  },
};
