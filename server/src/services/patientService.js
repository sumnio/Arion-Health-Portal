import { httpError } from '../utils/httpError.js';
import { validatePatientProfilePatch } from '../validation/patientValidation.js';

function isoDate(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : null;
}

function presentPatient(patient) {
  return {
    id: String(patient._id ?? patient.id),
    user_profile_id: patient.user_profile_id ? String(patient.user_profile_id) : null,
    full_name: patient.full_name,
    dob: isoDate(patient.dob),
    sex: patient.sex,
    contact_number: patient.contact_number,
    address: patient.address ?? null,
    emergency_contact_name: patient.emergency_contact_name ?? null,
    emergency_contact_number: patient.emergency_contact_number ?? null,
    emergency_contact_relationship: patient.emergency_contact_relationship ?? null,
    allergies: [...(patient.allergies ?? [])],
    approval_status: patient.approval_status ?? 'approved',
  };
}

export function createPatientService({ repository }) {
  async function resolveOwn(userProfileId) {
    const patient = await repository.findByUserProfileId(userProfileId);
    if (!patient) {
      throw httpError(404, 'PATIENT_PROFILE_NOT_FOUND', 'Patient profile was not found.');
    }
    return patient;
  }

  return {
    async getOwnProfile(userProfileId) {
      return presentPatient(await resolveOwn(userProfileId));
    },

    async updateOwnProfile(userProfileId, body) {
      const patient = await resolveOwn(userProfileId);
      if (['pending_review', 'rejected'].includes(patient.approval_status)) {
        throw httpError(403, 'ACCOUNT_APPROVAL_REQUIRED', 'Profile details cannot be changed until the account is approved.');
      }
      const updates = validatePatientProfilePatch(body);
      const updatedPatient = await repository.updateByUserProfileId(userProfileId, updates);
      if (!updatedPatient) {
        throw httpError(404, 'PATIENT_PROFILE_NOT_FOUND', 'Patient profile was not found.');
      }
      return presentPatient(updatedPatient);
    },

    async resolveOwnPatient(userProfileId) {
      return resolveOwn(userProfileId);
    },
  };
}
