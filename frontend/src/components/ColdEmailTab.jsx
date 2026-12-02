import { useEffect, useState } from 'react';
import { api } from '../api';

export default function ColdEmailTab() {
  const [form, setForm] = useState({
    to_email: '',
    to_name: '',
    company: '',
    role: '',
    goal: 'Introduce myself and ask for a short 15-minute chat.',
    tone: 'friendly, concise, professional',
    extra_context: '',
  });
  const [draft, setDraft] = useState({ subject: '', body: '' });
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);
  const [contacts, setContacts] = useState([]);

  useEffect(() => { refresh(); }, []);

  async function refresh() {
    try {
      const [h, c] = await Promise.all([api.emailHistory(), api.listContacts()]);
      setHistory(h);
      setContacts(c);
    } catch (e) { /* ignore */ }
  }

  function set(k, v) { setForm({ ...form, [k]: v }); }

  async function doDraft() {
    if (!form.to_email) return alert('Recipient email is required');
    setDrafting(true);
    try {
      const d = await api.draftEmail(form);
      setDraft(d);
    } catch (e) {
      alert('Draft failed: ' + e.message);
    } finally {
      setDrafting(false);
    }
  }

  async function doSend() {
    if (!draft.subject || !draft.body) return alert('Draft is empty');
    setSending(true);
    try {
      await api.sendEmail({
        to_email: form.to_email,
        to_name: form.to_name,
        subject: draft.subject,
        body: draft.body,
      });
      setDraft({ subject: '', body: '' });
      await refresh();
      alert('Sent');
    } catch (e) {
      alert('Send failed: ' + e.message);
    } finally {
      setSending(false);
    }
  }

  async function addContact() {
    if (!form.to_email) return alert('Need an email first');
    try {
      await api.addContact({
        name: form.to_name, email: form.to_email,
        company: form.company, role: form.role,
      });
      await refresh();
    } catch (e) { alert(e.message); }
  }

  function loadContact(c) {
    setForm({
      ...form,
      to_email: c.email, to_name: c.name,
      company: c.company, role: c.role,
    });
  }

  return (
    <>
      <div className="panel">
        <h2>Draft cold email</h2>
        <div className="grid-2">
          <div>
            <label>To (email)</label>
            <input value={form.to_email} onChange={e => set('to_email', e.target.value)} />
          </div>
          <div>
            <label>To (name)</label>
            <input value={form.to_name} onChange={e => set('to_name', e.target.value)} />
          </div>
          <div>
            <label>Company</label>
            <input value={form.company} onChange={e => set('company', e.target.value)} />
          </div>
          <div>
            <label>Role</label>
            <input value={form.role} onChange={e => set('role', e.target.value)} />
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <label>Goal of the email</label>
          <input value={form.goal} onChange={e => set('goal', e.target.value)} />
        </div>
        <div style={{ marginTop: 12 }}>
          <label>Tone</label>
          <input value={form.tone} onChange={e => set('tone', e.target.value)} />
        </div>
        <div style={{ marginTop: 12 }}>
          <label>Extra context (project you admire, mutual connection, etc.)</label>
          <textarea
            value={form.extra_context}
            onChange={e => set('extra_context', e.target.value)}
          />
        </div>
        <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
          <button onClick={doDraft} disabled={drafting}>
            {drafting ? 'Drafting…' : 'Generate draft'}
          </button>
          <button className="ghost" onClick={addContact}>Save as contact</button>
        </div>
      </div>

      {draft.subject && (
        <div className="panel">
          <h2>Draft</h2>
          <label>Subject</label>
          <input
            value={draft.subject}
            onChange={e => setDraft({ ...draft, subject: e.target.value })}
          />
          <div style={{ marginTop: 12 }}>
            <label>Body</label>
            <textarea
              style={{ minHeight: 240 }}
              value={draft.body}
              onChange={e => setDraft({ ...draft, body: e.target.value })}
            />
          </div>
          <div style={{ marginTop: 12 }}>
            <button onClick={doSend} disabled={sending}>
              {sending ? 'Sending…' : 'Send via Gmail'}
            </button>
          </div>
        </div>
      )}

      <div className="panel">
        <h2>Contacts</h2>
        {contacts.length === 0 ? (
          <div className="empty">No contacts yet. Fill the form above and click "Save as contact".</div>
        ) : (
          <table>
            <thead>
              <tr><th>Name</th><th>Email</th><th>Company</th><th>Role</th><th></th></tr>
            </thead>
            <tbody>
              {contacts.map(c => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.email}</td>
                  <td>{c.company}</td>
                  <td>{c.role}</td>
                  <td>
                    <button className="ghost" onClick={() => loadContact(c)}>Use</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="panel">
        <h2>Sent history</h2>
        {history.length === 0 ? (
          <div className="empty">Nothing sent yet.</div>
        ) : (
          <table>
            <thead>
              <tr><th>When</th><th>To</th><th>Subject</th><th>Status</th></tr>
            </thead>
            <tbody>
              {history.map(h => (
                <tr key={h.id}>
                  <td>{new Date(h.sent_at || h.created_at).toLocaleString()}</td>
                  <td>{h.to_email}</td>
                  <td>{h.subject}</td>
                  <td>{h.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
