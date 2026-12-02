const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    let detail;
    try { detail = (await res.json()).detail; } catch { detail = await res.text(); }
    throw new Error(detail || res.statusText);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  // Auth
  gmailStatus: () => request('/auth/gmail/status'),
  gmailAuthorize: () => request('/auth/gmail/authorize', { method: 'POST' }),

  // Cold emails
  listContacts: () => request('/emails/contacts'),
  addContact: (data) => request('/emails/contacts', { method: 'POST', body: JSON.stringify(data) }),
  deleteContact: (id) => request(`/emails/contacts/${id}`, { method: 'DELETE' }),
  draftEmail: (data) => request('/emails/draft', { method: 'POST', body: JSON.stringify(data) }),
  sendEmail: (data) => request('/emails/send', { method: 'POST', body: JSON.stringify(data) }),
  emailHistory: () => request('/emails/history'),

  // Inbox
  analyzeInbox: (data) => request('/inbox/analyze', { method: 'POST', body: JSON.stringify(data) }),
  draftReply: (data) => request('/inbox/draft-reply', { method: 'POST', body: JSON.stringify(data) }),
  sendReply: (data) => request('/inbox/send-reply', { method: 'POST', body: JSON.stringify(data) }),

  // Jobs (portal)
  listJobs: () => request('/jobs'),
  createJob: (data) => request('/jobs', { method: 'POST', body: JSON.stringify(data) }),
  updateJob: (id, data) => request(`/jobs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteJob: (id) => request(`/jobs/${id}`, { method: 'DELETE' }),

  // Watcher
  watcherStatus: () => request('/watcher/status'),
  watcherRunNow: () => request('/watcher/run-now', { method: 'POST' }),
  watcherJobs: () => request('/watcher/jobs'),
};
