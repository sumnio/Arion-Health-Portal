import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { staffApiErrorMessage, staffApiService, portalInvitationStatusLabels } from '../../services/staffApiService.js';
import '../../styles/staff-portal-invitations.css';

const statuses = ['all', 'not_sent', 'sent', 'claimed', 'expired', 'failed', 'unknown'];
const dateTime = (value) => value ? new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';
const actionLabel = { send: 'Send', resend: 'Resend', retry: 'Retry' };

export default function StaffPortalInvitations() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState(null);
  const [pending, setPending] = useState(null);
  const [notice, setNotice] = useState(null);
  const [state, setState] = useState({ loading: true, error: '', items: [], total: 0, pageCount: 1, summary: {} });

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  async function load() {
    setState(old => ({ ...old, loading: true, error: '' }));
    try { setState({ loading: false, error: '', ...(await staffApiService.getPortalInvitations({ search, status, page })) }); }
    catch (error) { setState(old => ({ ...old, loading: false, error: staffApiErrorMessage(error, 'Unable to load portal invitations.') })); }
  }
  useEffect(() => { load(); }, [search, status, page]);

  function chooseStatus(value) { setStatus(value); setPage(1); }
  function requestAction(item, action) { setNotice(null); setConfirm({ item, action }); }
  async function performAction() {
    if (!confirm || pending) return;
    const { item, action } = confirm; setPending(`${action}:${item.patient_id}`); setConfirm(null); setNotice(null);
    try {
      const actionResult = action === 'send' ? await staffApiService.sendPortalInvitation(item.patient_id) : action === 'retry' ? await staffApiService.retryPortalInvitation(item.patient_id) : await staffApiService.resendPortalInvitationFromList(item.patient_id);
      setNotice({ type: 'success', text: `${actionLabel[action]} invitation accepted for ${actionResult.masked_email ?? item.masked_email ?? 'the recorded email'}.` });
      await load();
    } catch (error) { setNotice({ type: 'error', text: staffApiErrorMessage(error, `Unable to ${action.toLowerCase()} the invitation.`) }); }
    finally { setPending(null); }
  }

  return <div className="staff-portal-invitations">
    <header className="spi-heading"><div><h1>Portal Invitations</h1><p>Monitor and manage walk-in patient portal invitations.</p></div></header>
    <section className="spi-summary" aria-label="Invitation summary"><div><strong>{state.summary.total_eligible ?? 0}</strong><span>Total eligible</span></div><div><strong>{state.summary.pending ?? 0}</strong><span>Pending invitations</span></div><div><strong>{state.summary.claimed ?? 0}</strong><span>Claimed accounts</span></div><div><strong>{state.summary.needing_action ?? 0}</strong><span>Needs action</span></div></section>
    <section className="spi-panel" aria-label="Portal invitation filters"><div className="spi-filters"><label>Search patients<input type="search" value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder="Search by patient name" /></label><label>Status<select value={status} onChange={event => chooseStatus(event.target.value)}>{statuses.map(value => <option key={value} value={value}>{value === 'all' ? 'All statuses' : portalInvitationStatusLabels[value]}</option>)}</select></label></div></section>
    {notice && <p className={`spi-notice spi-notice-${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
    {confirm && <section className="spi-confirm" role="alertdialog" aria-labelledby="spi-confirm-title"><h2 id="spi-confirm-title">{actionLabel[confirm.action]} portal invitation?</h2><p>Send to {confirm.item.masked_email ?? 'the recorded email'} for {confirm.item.patient_name}?</p><div><button type="button" className="action-link" onClick={() => setConfirm(null)}>Cancel</button><button type="button" className="action-link primary-action" onClick={performAction}>Confirm {actionLabel[confirm.action]}</button></div></section>}
    <section className="spi-panel spi-results" aria-label="Portal invitation list">
      {state.loading && <p role="status">Loading portal invitations…</p>}
      {!state.loading && state.error && <><p role="alert">{state.error}</p><button type="button" className="action-link" onClick={load}>Try again</button></>}
      {!state.loading && !state.error && !state.items.length && <div className="spi-empty"><h2>No portal invitations found</h2><p>Walk-in Patients with an invitation email or invitation history will appear here.</p></div>}
      {!state.loading && !state.error && state.items.length > 0 && <><div className="spi-table-wrap"><table><caption>{state.total} eligible {state.total === 1 ? 'Patient' : 'Patients'}</caption><thead><tr><th>Patient</th><th>Invitation email</th><th>Status</th><th>Latest sent</th><th>Expires</th><th>Actions</th></tr></thead><tbody>{state.items.map(item => <tr key={item.patient_id}><td><strong>{item.patient_name}</strong><Link to={`/staff/patients/${item.patient_id}`}>View Patient</Link></td><td>{item.masked_email ?? '—'}</td><td><span className={`spi-status spi-status-${item.status}`}>{portalInvitationStatusLabels[item.status]}</span>{item.portal_account_status !== 'not_created' && <small>Portal: {item.portal_account_status}</small>}</td><td>{dateTime(item.latest_sent_at)}</td><td>{dateTime(item.expires_at)}</td><td><div className="spi-actions">{item.actions.send && <button type="button" className="action-link" disabled={Boolean(pending)} onClick={() => requestAction(item, 'send')}>{pending === `send:${item.patient_id}` ? 'Sending…' : 'Send'}</button>}{item.actions.resend && <button type="button" className="action-link" disabled={Boolean(pending)} onClick={() => requestAction(item, 'resend')}>{pending === `resend:${item.patient_id}` ? 'Resending…' : 'Resend'}</button>}{item.actions.retry && <button type="button" className="action-link" disabled={Boolean(pending)} onClick={() => requestAction(item, 'retry')}>{pending === `retry:${item.patient_id}` ? 'Retrying…' : 'Retry'}</button>}</div></td></tr>)}</tbody></table></div><nav className="spi-pagination" aria-label="Portal invitation pages"><button type="button" className="action-link" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {state.pageCount}</span><button type="button" className="action-link" disabled={page >= state.pageCount} onClick={() => setPage(page + 1)}>Next</button></nav></>}
    </section>
  </div>;
}
