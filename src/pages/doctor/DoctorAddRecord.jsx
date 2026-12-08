import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import RecordSection from '../../components/records/RecordSection.jsx';
import StatusBadge from '../../components/dashboard/StatusBadge.jsx';
import SupportingDocumentList from '../../components/documents/SupportingDocumentList.jsx';
import { doctorApiErrorMessage, doctorApiService } from '../../services/doctorApiService.js';
import { doctorSupportingDocumentService } from '../../services/doctorSupportingDocumentApiService.js';
import { patientAge } from '../../services/patientApiService.js';
import { formatBookingDate } from '../../services/dateTimeService.js';
import { certificateIssuanceEnabled } from '../../config/featureConfig.js';
import '../../styles/doctor-record.css';

function Field({ label, name, value, onChange, error, required, type }) { const props = { id: name, name, value, onChange: event => onChange(event.target.value), required, 'aria-invalid': !!error, 'aria-describedby': error ? `${name}-error` : undefined }; return <div className="clinical-field"><label htmlFor={name}>{label}{required ? ' *' : ' (optional)'}</label>{type ? <input type={type} {...props} /> : <textarea rows={3} {...props} />}{error && <p id={`${name}-error`} className="field-error">{error}</p>}</div>; }

const attachmentTypes = new Map([
  ['application/pdf', ['pdf']],
  ['image/jpeg', ['jpg', 'jpeg']],
  ['image/png', ['png']],
]);
const attachmentMaximum = 5 * 1024 * 1024;

function attachmentError(file) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!attachmentTypes.has(file.type) || !attachmentTypes.get(file.type).includes(extension)) return 'Choose a JPG, JPEG, PNG, or PDF file.';
  if (!file.size) return 'The attachment cannot be empty.';
  if (file.size > attachmentMaximum) return 'The attachment must not exceed 5 MB.';
  return '';
}

function PrescriptionAttachment({ index, file, error, onChange, onError }) {
  const [previewUrl, setPreviewUrl] = useState('');
  useEffect(() => {
    if (!file) { setPreviewUrl(''); return undefined; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function selectFile(event) {
    const selected = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!selected) return;
    const message = attachmentError(selected);
    onError(message);
    if (!message) onChange(selected);
  }
  return <div className="prescription-attachment">
    <label htmlFor={`prescription-attachment-${index}`}>Prescription attachment (optional)</label>
    <p>Attach one clear JPG, PNG, or PDF file up to 5 MB. The saved file becomes read-only.</p>
    <input id={`prescription-attachment-${index}`} type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" onChange={selectFile} aria-invalid={!!error} aria-describedby={error ? `attachment-${index}-error` : undefined} />
    {error && <p id={`attachment-${index}-error`} className="field-error">{error}</p>}
    {file && <div className="prescription-attachment-selection">
      <p><strong>{file.name}</strong><br />{file.type} · {(file.size / 1024).toFixed(1)} KB</p>
      {previewUrl && (file.type === 'application/pdf'
        ? <iframe className="prescription-attachment-preview" src={previewUrl} title={`Preview of ${file.name}`} />
        : <img className="prescription-attachment-preview" src={previewUrl} alt={`Preview of ${file.name}`} />)}
      <button type="button" className="action-link" onClick={() => { onChange(null); onError(''); }}>Remove attachment</button>
    </div>}
  </div>;
}

export default function DoctorAddRecord() {
  const { id } = useParams(); const { state: selection } = useLocation(); const [context, setContext] = useState(null); const [loadingError, setLoadingError] = useState(''); const [loading, setLoading] = useState(true);
  const [values, setValues] = useState({ diagnosis: '', notes: '', follow_up: '', follow_up_required: false, follow_up_recommended_date: '', follow_up_reason: '', prescriptions: [] }); const [errors, setErrors] = useState({}); const [saved, setSaved] = useState(null); const [submitting, setSubmitting] = useState(false);
  useEffect(() => { let active = true; doctorApiService.getPatientContext(id, selection ?? {}).then((detail) => { if (!active) return; if (!detail) setLoadingError('Patient or appointment not found.'); else if (!detail.canAddRecord) setLoadingError(detail.consultationMessage); else setContext(detail); }).catch((error) => active && setLoadingError(doctorApiErrorMessage(error, 'Unable to load this consultation.'))).finally(() => active && setLoading(false)); return () => { active = false; }; }, [id, selection?.appointmentId]);
  const effectiveSelection = context ? { appointmentId: context.appointment.id, date: context.appointment.date, tab: 'consultation' } : { ...selection, tab: 'consultation' }; const back = <Link className="action-link" to={`/doctor/patients/${id}`} state={effectiveSelection}>Back to Patient Details</Link>; const update = (name, value) => setValues(previous => ({ ...previous, [name]: value }));
  async function submit(event) { event.preventDefault(); const nextErrors = {}; if (!values.diagnosis.trim()) nextErrors.diagnosis = 'Enter a diagnosis.'; if (values.follow_up_required) { if (!values.follow_up_recommended_date) nextErrors.follow_up_recommended_date = 'Choose a recommended follow-up date.'; else if (values.follow_up_recommended_date < context.appointment.date) nextErrors.follow_up_recommended_date = 'The follow-up date cannot be before the consultation date.'; if (!values.follow_up_reason.trim()) nextErrors.follow_up_reason = 'Enter a short reason for the follow-up.'; } values.prescriptions.forEach((row, index) => { const medicine = row.medicine.trim(); const dosage = row.dosage.trim(); if (!row.attachment && (!medicine || !dosage)) { if (!medicine) nextErrors[`medicine-${index}`] = 'Enter a medicine, attach a prescription, or remove this row.'; if (!dosage) nextErrors[`dosage-${index}`] = 'Enter a dosage, attach a prescription, or remove this row.'; } else if ((medicine && !dosage) || (!medicine && dosage)) { if (!medicine) nextErrors[`medicine-${index}`] = 'Enter the medicine when using digital details.'; if (!dosage) nextErrors[`dosage-${index}`] = 'Enter the dosage when using digital details.'; } if (row.attachment) { const message = attachmentError(row.attachment); if (message) nextErrors[`attachment-${index}`] = message; } }); if (Object.keys(nextErrors).length) { setErrors(nextErrors); return; } setSubmitting(true); setErrors({}); try { setSaved(await doctorApiService.createMedicalRecord(context.appointment.id, values)); } catch (error) { setErrors({ form: doctorApiErrorMessage(error, 'Unable to save this medical record. Your selected attachments remain available for another attempt.') }); } finally { setSubmitting(false); } }
  if (loading) return <div className="doctor-record-page"><h1>Add Medical Record</h1><p role="status">Loading consultation…</p></div>;
  if (loadingError || !context) return <div className="doctor-record-page"><h1>Medical Record Unavailable</h1><RecordSection title="Unable to create a record"><p role="alert">{loadingError}</p>{back}<Link className="action-link" to="/doctor/schedule">Back to Schedule</Link></RecordSection></div>;
  if (saved) return <div className="doctor-record-page"><h1>Medical Record Saved</h1><RecordSection title="Consultation recorded"><p role="status">The medical record and {saved.prescriptions.length} prescription(s) were saved. The record is now read-only.</p><p><strong>{saved.diagnosis}</strong></p>{saved.follow_up_required ? <div className="record-callout"><strong>Follow-up recommended for {formatBookingDate(saved.follow_up_recommended_date)}</strong><p>{saved.follow_up_reason}</p><p>The Patient or Staff can schedule this from the Doctor’s available slots.</p></div> : <p>No follow-up recommended.</p>}<div className="record-actions">{back}{certificateIssuanceEnabled && <Link className="action-link primary-action" to={`/doctor/records/${saved.id}/certificate/new`}>Issue Medical Certificate</Link>}</div>{!certificateIssuanceEnabled && <p role="note">Medical certificate issuance is disabled in this environment.</p>}</RecordSection></div>;
  return <div className="doctor-record-page"><h1>Add Medical Record</h1><p>Record the details of this consultation. Fields marked * are required.</p><div className="record-form-layout"><form onSubmit={submit} noValidate>{errors.form && <p role="alert" className="field-error">{errors.form}</p>}
    <RecordSection title="Consultation Details"><p>{formatBookingDate(context.appointment.date)} · {context.appointment.timeLabel} · Philippine time</p><p>{context.appointment.visitLabel} · {context.appointment.reason}</p><p>Encounter time is recorded by the server when saved.</p><StatusBadge status={context.appointment.displayStatus ?? context.appointment.status} /></RecordSection>
    <RecordSection title="Supporting Documents for this Consultation"><SupportingDocumentList appointmentId={context.appointment.id} documentService={doctorSupportingDocumentService} emptyMessage="No supporting documents were uploaded for this consultation." loadErrorMessage="Supporting documents could not be loaded." /></RecordSection>
    <RecordSection title="Clinical Information">{[['diagnosis', 'Diagnosis'], ['notes', 'Doctor’s notes']].map(([name, label]) => <Field key={name} name={name} label={label} value={values[name]} onChange={value => update(name, value)} required={name === 'diagnosis'} error={errors[name]} />)}<fieldset className="follow-up-fields"><legend>Follow-up recommendation</legend><label><input type="checkbox" checked={values.follow_up_required} onChange={event => setValues(current => ({ ...current, follow_up_required: event.target.checked, ...(!event.target.checked ? { follow_up_recommended_date: '', follow_up_reason: '' } : {}) }))} /> Follow-up required</label>{values.follow_up_required && <><Field type="date" name="follow_up_recommended_date" label="Recommended date" value={values.follow_up_recommended_date} onChange={value => update('follow_up_recommended_date', value)} required error={errors.follow_up_recommended_date} /><Field name="follow_up_reason" label="Follow-up reason" value={values.follow_up_reason} onChange={value => update('follow_up_reason', value)} required error={errors.follow_up_reason} /><p>Maximum 500 characters. This clinical recommendation becomes read-only when saved.</p></>}</fieldset></RecordSection>
    <RecordSection title="Prescriptions"><p>Optional. Add a prescription, then enter digital details, attach a file, or use both.</p>{values.prescriptions.map((row, index) => <fieldset key={row.key}><legend>Prescription {index + 1}</legend>{[['medicine', 'Medicine'], ['dosage', 'Dosage'], ['instructions', 'Instructions']].map(([name, label]) => <Field key={name} type="text" name={`${name}-${index}`} label={label} required={!row.attachment && name !== 'instructions'} value={row[name]} error={errors[`${name}-${index}`]} onChange={value => update('prescriptions', values.prescriptions.map(item => item.key === row.key ? { ...item, [name]: value } : item))} />)}<PrescriptionAttachment index={index} file={row.attachment} error={errors[`attachment-${index}`]} onChange={attachment => update('prescriptions', values.prescriptions.map(item => item.key === row.key ? { ...item, attachment } : item))} onError={message => setErrors(current => ({ ...current, [`attachment-${index}`]: message }))} /><button type="button" className="action-link" onClick={() => update('prescriptions', values.prescriptions.filter(item => item.key !== row.key))}>Remove Prescription {index + 1}</button></fieldset>)}<button type="button" className="action-link" onClick={() => update('prescriptions', [...values.prescriptions, { key: crypto.randomUUID(), medicine: '', dosage: '', instructions: '', attachment: null }])}>Add Prescription</button></RecordSection>
    <div className="record-actions"><Link className="action-link" to={`/doctor/patients/${id}`} state={effectiveSelection}>Cancel</Link><button disabled={submitting} type="submit" className="action-link primary-action">{submitting ? 'Saving…' : 'Save Medical Record'}</button></div></form>
    <aside><RecordSection title="Patient Information"><h3>{context.patient.full_name}</h3><p>{patientAge(context.patient.dob) ?? 'Age unavailable'} years old · {context.patient.sex}</p><p>{context.patient.contact_number}</p><p>Allergies: {context.patient.allergies?.join(', ') || 'None reported'}</p><p>{context.patient.is_pwd ? 'PWD verified' : 'PWD not verified'}</p></RecordSection></aside></div></div>;
}
