const TERMINAL_LABELS = Object.freeze({ completed: 'Completed', cancelled: 'Cancelled', no_show: 'No Show' });

export function appointmentDisplayStatus(status, checkInAt = null) {
  if (TERMINAL_LABELS[status]) return TERMINAL_LABELS[status];
  if (status === 'confirmed' && checkInAt) return 'Checked In';
  if (status === 'pending' || status === 'confirmed') return 'Scheduled';
  return status ?? 'Scheduled';
}

export const appointmentDisplayStatusClass = (status) => String(status ?? '').toLowerCase().replaceAll(' ', '-');
