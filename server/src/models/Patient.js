import mongoose from 'mongoose';
import { modelOptions } from './modelOptions.js';

const patientSchema = new mongoose.Schema(
  {
    user_profile_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'UserProfile',
      default: null,
    },
    full_name: { type: String, required: true, trim: true },
    contact_number: { type: String, required: true, trim: true },
    portal_email: { type: String, default: null, trim: true, lowercase: true },
    portal_invitation_expires_at: { type: Date, default: null },
    // New portal registrations are held for duplicate review until identity
    // signals are cleared. Legacy records without this field remain usable.
    approval_status: {
      type: String,
      enum: ['pending_review', 'approved', 'rejected'],
      default: undefined,
    },
    approval_reason_codes: { type: [String], default: undefined },
    approval_submitted_at: { type: Date, default: undefined },
    approval_reviewed_at: { type: Date, default: undefined },
    approval_reviewed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'UserProfile', default: undefined },
    approval_decision_reason: { type: String, default: undefined, trim: true, maxlength: 240 },
    dob: { type: Date, required: true },
    sex: { type: String, required: true, trim: true },
    // Structured PSGC address for new records; legacy string addresses remain readable.
    address: { type: mongoose.Schema.Types.Mixed, default: null },
    emergency_contact_name: { type: String, default: null, trim: true },
    emergency_contact_number: { type: String, default: null, trim: true },
    emergency_contact_relationship: { type: String, default: null, trim: true },
    allergies: { type: [String], default: [] },
    is_pwd: { type: Boolean, default: false },
  },
  modelOptions,
);

patientSchema.index(
  { user_profile_id: 1 },
  {
    unique: true,
    partialFilterExpression: { user_profile_id: { $type: 'objectId' } },
    name: 'unique_patient_portal_profile',
  },
);
patientSchema.index({ contact_number: 1 }, { name: 'patient_contact_lookup' });
patientSchema.index({ approval_status: 1, created_at: -1 }, { name: 'patient_approval_queue' });
patientSchema.index(
  { portal_email: 1 },
  {
    unique: true,
    partialFilterExpression: { portal_email: { $type: 'string' } },
    name: 'unique_patient_portal_email',
  },
);
patientSchema.virtual('pwd_verification', {
  ref: 'PwdVerification',
  localField: '_id',
  foreignField: 'patient_id',
  justOne: true,
});

export const Patient =
  mongoose.models.Patient ?? mongoose.model('Patient', patientSchema, 'patients');
