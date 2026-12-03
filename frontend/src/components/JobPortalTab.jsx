import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Icon, relTime } from '../utils.jsx';

const STATUSES = ['wishlist', 'applied', 'screening', 'interview', 'offer', 'rejected'];
const STATUS_TONE = {
  wishlist: '',
  applied: 'medium',
  screening: 'medium',
  interview: 'high',
  offer: 'low',
  rejected: '',
};

export default function JobPortalTab() {
  const [jobs, setJobs] = useState([]);
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState({
    company: '', role: '', link: '', status: 'applied', notes: '',
  });

  useEffect(() => { load(); }, []);
  async function load() {
    try { setJobs(await api.listJobs()); } catch { /* ignore */ }
  }

  async function create() {
    if (!form.company || !form.role) return alert('Company and role are required');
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

  const stats = useMemo(() => {
    const by = Object.fromEntries(STATUSES.map(s => [s, 0]));
    jobs.forEach(j => { by[j.status] = (by[j.status] || 0) + 1; });
    return by;
  }, [jobs]);

  const visible = filter === 'all' ? jobs : jobs.filter(j => j.status === filter);

  return (
    <>
      <div className="stat-row">
        <div className="stat">
          <div className="stat-label">Total</div>
          <div className="stat-value">{jobs.length}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Applied</div>
          <div className="stat-value">{stats.applied}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Interviewing</div>
          <div className="stat-value accent">{stats.interview}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Offers</div>
          <div className="stat-value ok">{stats.offer}</div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title"><Icon name="plus" /> Add application</h2>
            <p className="panel-sub">Log the company, role, and current status.</p>
          </div>
        </div>
        <div className="stack">
          <div className="grid-2">
            <div>
              <label>Company</label>
              <input value={form.company}
                     onChange={e => setForm({ ...form, company: e.target.value })} />
            </div>
            <div>
              <label>Role</label>
              <input value={form.role}
                     onChange={e => setForm({ ...form, role: e.target.value })} />
            </div>
            <div>
              <label>Link</label>
              <input placeholder="https://…"
                     value={form.link}
                     onChange={e => setForm({ ...form, link: e.target.value })} />
            </div>
            <div>
              <label>Status</label>
              <select value={form.status}
                      onChange={e => setForm({ ...form, status: e.target.value })}>
                {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label>Notes</label>
            <textarea style={{ minHeight: 80 }}
                      placeholder="Referrer, team, salary band, next step…"
                      value={form.notes}
                      onChange={e => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="actions">
            <button onClick={create}><Icon name="plus" /> Add application</button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title"><Icon name="briefcase" /> Your applications</h2>
            <p className="panel-sub">
              Showing {visible.length} of {jobs.length}
            </p>
          </div>
          <div style={{ minWidth: 160 }}>
            <select value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="all">All statuses</option>
              {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="empty">
            <span className="emoji">🗂️</span>
            {jobs.length === 0 ? 'No applications yet' : 'No applications with this status'}
          </div>
        ) : (
          <div className="list">
            {visible.map(j => (
              <div key={j.id} className="list-card">
                <div className="lc-top">
                  <span className="lc-title">{j.role}</span>
                  <span className="pill">{j.company}</span>
                  <span className={'pill status ' + (STATUS_TONE[j.status] || '')}>
                    {j.status}
                  </span>
                  <span className="lc-meta" style={{ marginLeft: 'auto' }}>
                    updated {relTime(j.updated_at)}
                  </span>
                </div>
                {j.notes && <div className="lc-reason">{j.notes}</div>}
                <div className="lc-actions">
                  <select value={j.status}
                          onChange={e => updateStatus(j, e.target.value)}
                          style={{ width: 160 }}>
                    {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  {j.link && (
                    <a href={j.link} target="_blank" rel="noreferrer">
                      <button className="ghost sm">
                        <Icon name="external" size={13} /> Open listing
                      </button>
                    </a>
                  )}
                  <button className="danger sm" onClick={() => remove(j.id)}>
                    <Icon name="trash" size={13} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
