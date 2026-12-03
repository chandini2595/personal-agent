import { useEffect, useState } from 'react';
import { api } from '../api';
import { Icon, relTime } from '../utils.jsx';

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
    } catch { /* ignore */ }
  }

  const set = (k, v) => setForm({ ...form, [k]: v });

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

  async function deleteContact(id) {
    if (!confirm('Delete this contact?')) return;
    try { await api.deleteContact(id); await refresh(); }
    catch (e) { alert(e.message); }
  }

  return (
    <>
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title"><Icon name="send" /> Draft a cold email</h2>
            <p className="panel-sub">Fill in the recipient, goal, and any context. The agent writes it.</p>
          </div>
        </div>

        <div className="stack">
          <div className="grid-2">
            <div>
              <label>Recipient email</label>
              <input placeholder="jane@company.com"
                     value={form.to_email}
                     onChange={e => set('to_email', e.target.value)} />
            </div>
            <div>
              <label>Recipient name</label>
              <input placeholder="Jane Doe"
                     value={form.to_name}
                     onChange={e => set('to_name', e.target.value)} />
            </div>
            <div>
              <label>Company</label>
              <input placeholder="Company name"
                     value={form.company}
                     onChange={e => set('company', e.target.value)} />
            </div>
            <div>
              <label>Role</label>
              <input placeholder="Hiring Manager, Platform Engineering"
                     value={form.role}
                     onChange={e => set('role', e.target.value)} />
            </div>
          </div>

          <div>
            <label>Goal of the email</label>
            <input value={form.goal} onChange={e => set('goal', e.target.value)} />
          </div>
          <div>
            <label>Tone</label>
            <input value={form.tone} onChange={e => set('tone', e.target.value)} />
          </div>
          <div>
            <label>Extra context <span style={{textTransform:'none',opacity:0.6}}>(mutual connection, recent post, etc.)</span></label>
            <textarea value={form.extra_context}
                      placeholder="Anything that helps the model personalize…"
                      onChange={e => set('extra_context', e.target.value)} />
          </div>

          <div className="actions">
            <button onClick={doDraft} disabled={drafting}>
              {drafting ? <><span className="spinner" /> Drafting…</> : <><Icon name="sparkles" /> Generate draft</>}
            </button>
            <button className="ghost" onClick={addContact}>
              <Icon name="plus" /> Save contact
            </button>
          </div>
        </div>
      </div>

      {draft.subject && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title"><Icon name="mail" /> Draft ready</h2>
            <button className="ghost sm" onClick={() => setDraft({ subject: '', body: '' })}>
              <Icon name="x" /> Discard
            </button>
          </div>
          <div className="stack">
            <div>
              <label>Subject</label>
              <input value={draft.subject}
                     onChange={e => setDraft({ ...draft, subject: e.target.value })} />
            </div>
            <div>
              <label>Body</label>
              <textarea style={{ minHeight: 240 }}
                        value={draft.body}
                        onChange={e => setDraft({ ...draft, body: e.target.value })} />
            </div>
            <div className="actions">
              <button onClick={doSend} disabled={sending}>
                {sending ? <><span className="spinner" /> Sending…</> : <><Icon name="send" /> Send via Gmail</>}
              </button>
              <span className="muted">to {form.to_email}</span>
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title"><Icon name="user" /> Contacts</h2>
            <p className="panel-sub">{contacts.length} saved</p>
          </div>
        </div>
        {contacts.length === 0 ? (
          <div className="empty">
            <span className="emoji">🪄</span>
            No contacts yet
            <div className="hint">Fill in a recipient above and hit "Save contact".</div>
          </div>
        ) : (
          <div className="list">
            {contacts.map(c => (
              <div key={c.id} className="list-card">
                <div className="lc-top">
                  <span className="lc-title">{c.name || c.email}</span>
                  <span className="pill">{c.company || 'no company'}</span>
                  <span className="pill">{c.role || 'no role'}</span>
                </div>
                <div className="lc-meta">{c.email}</div>
                <div className="lc-actions">
                  <button className="sm" onClick={() => loadContact(c)}>
                    <Icon name="sparkles" size={13} /> Use for draft
                  </button>
                  <button className="danger sm" onClick={() => deleteContact(c.id)}>
                    <Icon name="trash" size={13} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title"><Icon name="clock" /> Sent history</h2>
            <p className="panel-sub">{history.length} message{history.length === 1 ? '' : 's'}</p>
          </div>
        </div>
        {history.length === 0 ? (
          <div className="empty">
            <span className="emoji">✉️</span>
            Nothing sent yet
          </div>
        ) : (
          <div className="list">
            {history.map(h => (
              <div key={h.id} className="list-card">
                <div className="lc-top">
                  <span className="lc-title">{h.subject}</span>
                  <span className={'pill ' + (h.status === 'sent' ? 'low' : h.status === 'failed' ? 'high' : '')}>
                    {h.status}
                  </span>
                  <span className="lc-meta">{relTime(h.sent_at || h.created_at)}</span>
                </div>
                <div className="lc-meta">→ {h.to_email}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
