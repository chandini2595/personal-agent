import { useEffect, useState } from 'react';
import { api } from '../api';

const STATUSES = ['wishlist', 'applied', 'screening', 'interview', 'offer', 'rejected'];

export default function JobPortalTab() {
  const [jobs, setJobs] = useState([]);
  const [form, setForm] = useState({
    company: '', role: '', link: '', status: 'applied', notes: '',
  });

  useEffect(() => { load(); }, []);

  async function load() {
    try { setJobs(await api.listJobs()); } catch (e) { /* ignore */ }
  }

  async function create() {
    if (!form.company || !form.role) return alert('Company and role required');
    try {
      await api.createJob(form);
      setForm({ company: '', role: '', link: '', status: 'applied', notes: '' });
      load();
    } catch (e) { alert(e.message); }
  }

  async function updateStatus(j, status) {
    try {
      await api.updateJob(j.id, { ...j, status });
      load();
    } catch (e) { alert(e.message); }
  }

  async function remove(id) {
    if (!confirm('Delete this application?')) return;
    await api.deleteJob(id);
    load();
  }

  return (
    <>
      <div className="panel">
        <h2>Add application</h2>
        <div className="grid-2">
          <div>
            <label>Company</label>
            <input value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} />
          </div>
          <div>
            <label>Role</label>
            <input value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} />
          </div>
          <div>
            <label>Link</label>
            <input value={form.link} onChange={e => setForm({ ...form, link: e.target.value })} />
          </div>
          <div>
            <label>Status</label>
            <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
              {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <label>Notes</label>
          <textarea
            style={{ minHeight: 80 }}
            value={form.notes}
            onChange={e => setForm({ ...form, notes: e.target.value })}
          />
        </div>
        <div style={{ marginTop: 12 }}>
          <button onClick={create}>Add</button>
        </div>
      </div>

      <div className="panel">
        <h2>Your applications</h2>
        {jobs.length === 0 ? (
          <div className="empty">No applications tracked yet.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Company</th><th>Role</th><th>Status</th><th>Link</th>
                <th>Updated</th><th></th>
              </tr>
            </thead>
            <tbody>
              {jobs.map(j => (
                <tr key={j.id}>
                  <td>{j.company}</td>
                  <td>{j.role}</td>
                  <td>
                    <select value={j.status} onChange={e => updateStatus(j, e.target.value)}>
                      {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td>
                    {j.link
                      ? <a href={j.link} target="_blank" rel="noreferrer">open</a>
                      : <span className="muted">—</span>}
                  </td>
                  <td className="muted">{new Date(j.updated_at).toLocaleDateString()}</td>
                  <td>
                    <button className="danger" onClick={() => remove(j.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
