const approvalMessages = {
  pending_review: {
    tone: 'pending',
    title: 'Account Pending Review',
    message: 'Your account is currently under review. You can book appointments once your account has been approved.',
  },
  rejected: {
    tone: 'rejected',
    title: 'Account Application Rejected',
    message: 'Your account application was not approved. You cannot book appointments at this time. Please contact the clinic for further assistance.',
  },
};

export function isPatientBookingRestricted(status) {
  return status === 'pending_review' || status === 'rejected';
}

export default function PatientApprovalBanner({ status }) {
  const content = approvalMessages[status];
  if (!content) return null;
  return <section className={`patient-approval-banner patient-approval-banner-${content.tone}`} role="status">
    <strong>{content.title}</strong>
    <p>{content.message}</p>
  </section>;
}
