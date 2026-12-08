import mongoose from 'mongoose';
import { AuthAccount, Patient, UserProfile } from '../models/index.js';

function safeProfile(profile) {
  if (!profile) return null;
  return {
    user_profile_id: String(profile._id),
    display_name: profile.display_name,
    role: profile.role,
    status: profile.status,
  };
}

function normalizedName(value) {
  return String(value ?? '').normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

async function createWithSession(data, session) {
  const [profile] = await UserProfile.create(
    [
      {
        display_name: data.display_name,
        role: 'patient',
        contact_number: data.contact_number,
        status: 'active',
      },
    ],
    { session },
  );
  const [patient] = await Patient.create(
    [
      {
        user_profile_id: profile._id,
        full_name: data.full_name,
        contact_number: data.contact_number,
        dob: data.dob,
        sex: data.sex,
        address: data.address,
        emergency_contact_name: data.emergency_contact_name,
        emergency_contact_number: data.emergency_contact_number,
        emergency_contact_relationship: data.emergency_contact_relationship,
        allergies: data.allergies,
        approval_status: data.approval_status,
        approval_reason_codes: data.approval_reason_codes,
        approval_submitted_at: data.approval_submitted_at,
      },
    ],
    { session },
  );
  const [account] = await AuthAccount.create(
    [
      {
        user_profile_id: profile._id,
        email: data.email,
        password_hash: data.password_hash,
        email_verification_required: data.email_verification_required ?? false,
        email_verified_at: data.email_verified_at ?? null,
      },
    ],
    { session },
  );
  return { account, profile, patient };
}

export const authRepository = {
  async findAccountByEmail(email) {
    return AuthAccount.findOne({ email }).select('+password_hash').lean();
  },

  async findAccountForMfa(userProfileId) {
    return AuthAccount.findOne({ user_profile_id: userProfileId })
      .select('+mfa_secret_encrypted +mfa_pending_secret_encrypted +mfa_challenge_hash +mfa_challenge_expires_at')
      .lean();
  },

  async setMfaChallenge(userProfileId, { challengeHash, expiresAt }) {
    const result = await AuthAccount.updateOne(
      { user_profile_id: userProfileId },
      { $set: { mfa_challenge_hash: challengeHash, mfa_challenge_expires_at: expiresAt } },
    );
    return result.matchedCount === 1;
  },

  async setPendingMfaSecret(userProfileId, challengeHash, encryptedSecret, now) {
    const result = await AuthAccount.updateOne(
      {
        user_profile_id: userProfileId,
        mfa_enabled: { $ne: true },
        mfa_challenge_hash: challengeHash,
        mfa_challenge_expires_at: { $gt: now },
      },
      { $set: { mfa_pending_secret_encrypted: encryptedSecret } },
    );
    return result.modifiedCount === 1;
  },

  async completeMfaEnrollment(userProfileId, challengeHash, pendingSecret, enrolledAt) {
    const result = await AuthAccount.updateOne(
      {
        user_profile_id: userProfileId,
        mfa_enabled: { $ne: true },
        mfa_pending_secret_encrypted: pendingSecret,
        mfa_challenge_hash: challengeHash,
        mfa_challenge_expires_at: { $gt: enrolledAt },
      },
      {
        $set: {
          mfa_enabled: true,
          mfa_secret_encrypted: pendingSecret,
          mfa_enrolled_at: enrolledAt,
        },
        $unset: {
          mfa_pending_secret_encrypted: 1,
          mfa_challenge_hash: 1,
          mfa_challenge_expires_at: 1,
        },
      },
    );
    return result.modifiedCount === 1;
  },

  async consumeMfaChallenge(userProfileId, challengeHash, now) {
    const result = await AuthAccount.updateOne(
      {
        user_profile_id: userProfileId,
        mfa_enabled: true,
        mfa_challenge_hash: challengeHash,
        mfa_challenge_expires_at: { $gt: now },
      },
      { $unset: { mfa_challenge_hash: 1, mfa_challenge_expires_at: 1 } },
    );
    return result.modifiedCount === 1;
  },

  async clearMfaChallenge(userProfileId) {
    await AuthAccount.updateOne(
      { user_profile_id: userProfileId },
      { $unset: { mfa_challenge_hash: 1, mfa_challenge_expires_at: 1 } },
    );
  },

  async findSafeProfileById(id) {
    const profile = await UserProfile.findById(id).lean();
    if (!profile) return null;
    const patient = profile.role === 'patient'
      ? await Patient.findOne({ user_profile_id: id }).select('approval_status').lean()
      : null;
    return { ...safeProfile(profile), approval_status: patient?.approval_status ?? 'approved' };
  },

  async findAuthenticationContextByProfileId(id) {
    const [profile, account] = await Promise.all([
      UserProfile.findById(id).lean(),
      AuthAccount.findOne({ user_profile_id: id }).select('auth_session_version').lean(),
    ]);
    if (!profile || !account) return null;
    const patient = profile.role === 'patient'
      ? await Patient.findOne({ user_profile_id: id }).select('approval_status').lean()
      : null;
    return {
      profile: { ...safeProfile(profile), approval_status: patient?.approval_status ?? 'approved' },
      sessionVersion: account.auth_session_version ?? 0,
    };
  },

  async findUnlinkedPatientCandidate({ contact_number, dob }) {
    return Patient.findOne({
      user_profile_id: null,
      contact_number,
      dob,
    })
      .select('_id')
      .lean();
  },

  async findPotentialDuplicatePatients({ full_name, contact_number, dob, excludeId = null }) {
    const candidates = await Patient.find({
      dob,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
      $or: [{ contact_number }, { user_profile_id: { $ne: null } }],
    }).select('_id full_name contact_number user_profile_id').lean();
    const name = normalizedName(full_name);
    return candidates.filter((candidate) =>
      candidate.contact_number === contact_number || normalizedName(candidate.full_name) === name,
    );
  },

  async autoApprovePatientAfterVerification(accountId) {
    const account = await AuthAccount.findById(accountId).select('user_profile_id').lean();
    if (!account) return null;
    const patient = await Patient.findOne({ user_profile_id: account.user_profile_id }).lean();
    if (!patient || patient.approval_status !== 'pending_review') return patient;
    const duplicates = await this.findPotentialDuplicatePatients({
      full_name: patient.full_name,
      contact_number: patient.contact_number,
      dob: patient.dob,
      excludeId: patient._id,
    });
    if (duplicates.length) return patient;
    return Patient.findOneAndUpdate(
      { _id: patient._id, approval_status: 'pending_review' },
      { $set: { approval_status: 'approved' }, $unset: { approval_reason_codes: 1 } },
      { new: true },
    ).lean();
  },

  async createPatientRegistration(data) {
    const session = await mongoose.startSession();
    let registration;
    try {
      await session.withTransaction(async () => {
        registration = await createWithSession(data, session);
      });
      return {
        account: registration.account.toObject(),
        profile: safeProfile(registration.profile),
        patient: registration.patient.toObject(),
      };
    } finally {
      await session.endSession();
    }
  },
};
