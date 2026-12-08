import { appointmentDisplayStatus } from '../../services/appointmentDisplayStatus.js';

const labels = { 'Scheduled': 'Scheduled', 'Checked In': 'Checked In', 'Completed': 'Completed', 'Cancelled': 'Cancelled', 'No Show': 'No Show', draft: 'Draft', issued: 'Issued', active: 'Active', expired: 'Expired', legacy: 'Legacy' };
export default function StatusBadge({ status }) {
  const display = appointmentDisplayStatus(status);
  return <span className={'badge dashboard-status status-' + String(display).toLowerCase().replaceAll(' ', '-')}>{labels[display] ?? display}</span>;
}

