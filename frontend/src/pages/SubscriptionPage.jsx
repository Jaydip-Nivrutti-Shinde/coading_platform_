import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Check, Clock3, Crown, Search } from 'lucide-react';
import AppNav from '../components/AppNav';
import { ErrorBox, Loading, Empty } from '../components/ArenaUI';
import { dateTime } from '../utils/dateTime';
import axiosClient from '../utils/axiosClient';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import AdminBackButton from '../components/AdminBackButton';
export default function SubscriptionPage() {
  const [plan, setPlan] = useState(null),
    [error, setError] = useState(''),
    [actionError, setActionError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [now, setNow] = useState(Date.now()),
    [serverClockOffset, setServerClockOffset] = useState(0);
  const load = useCallback(async ({ clearError = true } = {}) => {
    try {
      const { data } = await axiosClient.get('/subscriptions/me');
      setServerClockOffset(new Date(data.serverTime).getTime() - Date.now());
      setPlan(data);
      if (clearError) setError('');
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const refreshTimer = setInterval(load, 30000);
    const refreshOnFocus = () => load();
    window.addEventListener('focus', refreshOnFocus);
    return () => {
      clearInterval(timer);
      clearInterval(refreshTimer);
      window.removeEventListener('focus', refreshOnFocus);
    };
  }, [load]);
  async function requestPro() {
    setBusy(true);
    setError('');
    setActionError('');
    setMessage('');
    try {
      const { data } = await axiosClient.post('/subscriptions/requests');
      setMessage(data.message);
      await load();
    } catch (e) {
      setActionError(apiErrorMessage(e));
      await load({ clearError: false });
    } finally {
      setBusy(false);
    }
  }
  const cooldownRemaining = plan?.cooldown
    ? Math.max(0, new Date(plan.cooldown.availableAt).getTime() - (now + serverClockOffset))
    : 0;
  const cooldownText = (milliseconds) => {
    const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
    return `${Math.floor(seconds / 86400)}d ${Math.floor((seconds % 86400) / 3600)}h ${Math.floor((seconds % 3600) / 60)}m ${seconds % 60}s`;
  };
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main">
        <p className="arena-kicker">Learn from every attempt</p>
        <h1>Your learning plan</h1>
        <p className="arena-muted">
          Practice is free. Pro adds reference solutions and video explanations.
        </p>
        {(actionError || error) && <ErrorBox message={actionError || error} />}{' '}
        {message && <p className="arena-success space-top" role="status">{message}</p>}
        {!plan ? (
          !error && <Loading />
        ) : (
          <>
            <div className="arena-grid space-top">
              <section className="arena-card">
                <h2>Arena Free</h2>
                <p className="arena-muted space-top">
                  A strong foundation for your next breakthrough.
                </p>
                {[
                  'Practice problems and code submissions',
                  'Contests and shared rankings',
                  'Profiles and activity graphs',
                  'All ten brain games and saved progress',
                ].map((text) => (
                  <p className="plan-feature" key={text}>
                    <Check size={17} />
                    {text}
                  </p>
                ))}
                <Link className="arena-button secondary space-top" to="/">
                  Keep practicing
                </Link>
              </section>
              <section className="arena-card profile-banner">
                <div className="arena-card-head">
                  <h2>
                    <Crown
                      size={22}
                      style={{ display: 'inline', marginRight: 8 }}
                    />
                    Arena Pro
                  </h2>
                  <span
                    className={`arena-badge ${plan.active ? 'accepted' : ''}`}
                  >
                    {plan.active ? 'Active' : 'Not active'}
                  </span>
                </div>
                {[
                  'Everything in Free',
                  'Reference solutions in supported languages',
                  'Video editorials for problems with videos',
                ].map((text) => (
                  <p key={text} className="plan-feature">
                    <Check size={17} />
                    {text}
                  </p>
                ))}
                <p className="arena-muted space-top">
                  {plan.active
                    ? plan.expiresAt
                      ? `Your access is active until ${dateTime(plan.expiresAt)}.`
                      : 'Pro learning resources are included with your administrator account.'
                    : 'Request Pro access and an administrator will review it.'}
                </p>
                <p className="arena-muted space-top">
                  Subscriptions are activated by the platform admin. No online
                  payment is collected on this page.
                </p>
                {plan.active ? (
                  <p className="arena-notice space-top" role="status">Your Pro membership is active.</p>
                ) : plan.request?.status === 'PENDING' ? (
                  <p className="arena-notice space-top" role="status">Your Pro request is pending admin review.</p>
                ) : cooldownRemaining > 0 ? (
                  <div className="arena-notice space-top" role="status">
                    <p>Your Pro request was rejected. You can submit another request after 3 days.</p>
                    <p className="space-top"><Clock3 size={16} style={{ display: 'inline', marginRight: 6 }} />Time remaining: {cooldownText(cooldownRemaining)}</p>
                  </div>
                ) : (
                  <>
                    {plan.request?.status === 'REJECTED' && <p className="arena-notice space-top" role="status">Your previous rejection cooldown has ended. You can submit another request.</p>}
                    <button className="arena-button space-top" disabled={busy || !plan.canRequest} onClick={requestPro}>
                      {busy ? 'Submitting…' : 'Request Pro Membership'}
                    </button>
                  </>
                )}
              </section>
            </div>
            <p className="arena-notice">
              Contest mode is an exam environment. Solutions, video editorials
              and AI are unavailable during your live contest, including for Pro
              members. Resources for scheduled contest problems stay locked
              until the contest ends.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
export function AdminSubscriptions() {
  const [expiries, setExpiries] = useState({});
  const defaultExpiry = (user) => {
    const date = new Date(
      Math.max(
        Date.now(),
        new Date(user.subscription?.expiresAt || 0).getTime(),
      ) +
        30 * 86400000,
    );
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  };
  const [search, setSearch] = useState(''),
    [users, setUsers] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(''),
    [message, setMessage] = useState('');
  const [filter, setFilter] = useState('PENDING');
  const [requests, setRequests] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [requestPage, setRequestPage] = useState(1);
  const [requestPages, setRequestPages] = useState(1);
  const [requestBusy, setRequestBusy] = useState('');
  const [decisionError, setDecisionError] = useState('');
  const requestGeneration = useRef(0);
  const targetRequestId = new URLSearchParams(window.location.search).get('request');
  const load = useCallback(async () => {
    try {
      setUsers(
        (await axiosClient.get('/subscriptions/users', { params: { search } }))
          .data,
      );
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }, [search]);
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);
  const loadRequests = useCallback(async ({ clearError = true } = {}) => {
    const generation = ++requestGeneration.current;
    try {
      const { data } = await axiosClient.get('/subscriptions/requests', {
        params: { status: filter, page: requestPage },
      });
      if (generation !== requestGeneration.current) return;
      setRequests(data.requests);
      setPendingCount(data.pendingCount);
      setRequestPages(Math.max(1, data.pages));
      if (clearError) setError('');
    } catch (e) {
      if (generation !== requestGeneration.current) return;
      setError(apiErrorMessage(e));
    }
  }, [filter, requestPage]);
  useEffect(() => {
    loadRequests();
    const timer = setInterval(loadRequests, 30000);
    const refreshOnFocus = () => loadRequests();
    window.addEventListener('focus', refreshOnFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refreshOnFocus);
    };
  }, [loadRequests]);
  async function change(user, revoke = false) {
    setBusy(user._id);
    setMessage('');
    setError('');
    try {
      await axiosClient.put(
        `/subscriptions/users/${user._id}`,
        revoke
          ? { revoke: true }
          : {
              expiresAt: new Date(
                expiries[user._id] || defaultExpiry(user),
              ).toISOString(),
            },
      );
      setMessage(
        revoke
          ? 'Pro access revoked. The user has been notified.'
          : 'Pro access updated. The user has been notified.',
      );
      await load();
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy('');
    }
  }
  async function decide(requestId, status) {
    setRequestBusy(requestId);
    setDecisionError('');
    setError('');
    setMessage('');
    try {
      await axiosClient.put(`/subscriptions/requests/${requestId}/decision`, { status });
      setMessage(`Pro request ${status.toLowerCase()}. The user has been notified.`);
      await loadRequests();
      await load();
    } catch (e) {
      setDecisionError(apiErrorMessage(e));
      await loadRequests({ clearError: false });
    } finally {
      setRequestBusy('');
    }
  }
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main">
        <AdminBackButton className="mb-4" />
        <p className="arena-kicker">Admin workspace</p>
        <h1>Manage subscriptions</h1>
        <p className="arena-muted">
          Activate, extend or revoke Pro access. Every change is recorded in the
          subscription audit trail.
        </p>
        <section className="arena-card space-top">
          <div className="arena-card-head">
            <div>
              <h2>Pro membership requests</h2>
              <p className="arena-muted">{pendingCount} pending</p>
            </div>
            <select aria-label="Filter Pro requests" value={filter} onChange={(e) => { setFilter(e.target.value); setRequestPage(1); }}>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
          {!requests ? <Loading /> : !requests.length ? (
            <Empty title={`No ${filter.toLowerCase()} requests`} />
          ) : (
            <div className="arena-table-wrap">
              <table className="arena-table">
                <thead><tr><th>User</th><th>Requested</th><th>Status</th><th>Reviewed</th><th>Actions</th></tr></thead>
                <tbody>
                  {requests.map((request) => (
                    <tr key={request._id} id={`request-${request._id}`} className={String(request._id) === targetRequestId ? 'request-highlight' : ''}>
                      <td><strong>{request.userId?.firstName} {request.userId?.lastName}</strong><p className="arena-muted">{request.userId?.email}</p></td>
                      <td>{dateTime(request.createdAt)}</td>
                      <td><span className={`arena-badge ${request.status === 'APPROVED' ? 'accepted' : ''}`}>{request.status}</span></td>
                      <td>{request.moderatedAt ? dateTime(request.moderatedAt) : '—'}</td>
                      <td>{request.status === 'PENDING' ? <div className="row-actions">
                        <button className="arena-button" disabled={!!requestBusy} onClick={() => decide(request._id, 'APPROVED')}>{requestBusy === request._id ? 'Saving…' : 'Approve'}</button>
                        <button className="arena-button secondary" disabled={!!requestBusy} onClick={() => decide(request._id, 'REJECTED')}>Reject</button>
                      </div> : request.moderatedBy ? `${request.moderatedBy.firstName} ${request.moderatedBy.lastName || ''}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {requests?.length > 0 && requestPages > 1 && (
            <div className="row-actions space-top">
              <button className="arena-button secondary" disabled={requestPage <= 1} onClick={() => setRequestPage((page) => page - 1)}>Previous</button>
              <span className="arena-muted">Page {requestPage} of {requestPages}</span>
              <button className="arena-button secondary" disabled={requestPage >= requestPages} onClick={() => setRequestPage((page) => page + 1)}>Next</button>
            </div>
          )}
        </section>
        <label className="arena-search space-top">
          <Search size={18} />
          <input
            aria-label="Search subscription users"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a user by name or email…"
          />
        </label>
        {(decisionError || error) && <ErrorBox message={decisionError || error} />}{' '}
        {message && (
          <p role="status" className="arena-success space-top">
            {message}
          </p>
        )}
        {!users ? (
          !error && <Loading />
        ) : !users.length ? (
          <Empty title="No users found">
            Try another name or email address.
          </Empty>
        ) : (
          <section className="arena-card space-top">
            <div className="arena-table-wrap">
              <table className="arena-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Plan</th>
                    <th>Expires</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user._id}>
                      <td>
                        <strong>
                          {user.firstName} {user.lastName}
                        </strong>
                        <p className="arena-muted">{user.email}</p>
                      </td>
                      <td>
                        <span
                          className={`arena-badge ${user.active ? 'accepted' : ''}`}
                        >
                          {user.active ? 'Pro' : 'Free'}
                        </span>
                      </td>
                      <td>
                        {user.subscription?.expiresAt
                          ? dateTime(user.subscription.expiresAt)
                          : '—'}
                        <label className="arena-field space-top">
                          Set expiry
                          <input
                            type="datetime-local"
                            aria-label={`Expiry for ${user.firstName}`}
                            value={expiries[user._id] || defaultExpiry(user)}
                            onChange={(e) =>
                              setExpiries((dates) => ({
                                ...dates,
                                [user._id]: e.target.value,
                              }))
                            }
                          />
                          <small>Your local timezone</small>
                        </label>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="arena-button"
                            disabled={!!busy}
                            onClick={() => change(user)}
                          >
                            {user.active ? 'Update access' : 'Grant Pro'}
                          </button>
                          {user.active && (
                            <button
                              className="arena-button secondary"
                              disabled={!!busy}
                              onClick={() => change(user, true)}
                            >
                              Revoke access
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
