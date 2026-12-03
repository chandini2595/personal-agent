import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Icon, relTime } from '../utils.jsx';

export default function JobWatcherTab() {
  const [status, setStatus] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [running, setRunning] = useState(false);
  const [source, setSource] = useState('all');

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const [s, j] = await Promise.all([api.watcherStatus(), api.watcherJobs()]);
      setStatus(s);
      setJobs(j);
    } catch { /* ignore */ }
  }

  async function runNow() {
    setRunning(true);
    try {
      const r = await api.watcherRunNow();
      await load();
      const msg =
        `Fetched ${r.fetched}, matched ${r.matched}, new ${r.new}` +
        (r.emailed_to ? ` • emailed ${r.emailed_to}` : '') +
        (r.email_error ? ` • email error: ${r.email_error}` : '');
      alert(msg);
    } catch (e) {
      alert('Run failed: ' + e.message);
    } finally {
      setRunning(false);
    }
  }

  const sources = useMemo(() => {
    const set = new Set(jobs.map(j => j.source));
    return ['all', ...set];
  }, [jobs]);

  const visible = source === 'all' ? jobs : jobs.filter(j => j.source === source);
  const ageLabel = status
    ? status.max_age_days === 0 ? 'no limit'
      : status.max_age_days === 1 ? 'today only'
      : `${status.max_age_days} days`
    : '';

  return (
    <>
      {status && (
        <div className="stat-row">
          <div className="stat">
            <div className="stat-label">Discovered</div>
            <div className="stat-value">{jobs.length}</div>
          </div>
          <div className="stat">
            <div className="stat-label">Keywords</div>
            <div className="stat-value" style={{ fontSize: 14, fontWeight: 500 }}>
              {status.keywords.length
                ? status.keywords.join(', ')
                : <span className="muted">(none)</span>}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Max age</div>
            <div className="stat-value" style={{ fontSize: 14, fontWeight: 500 }}>
              {ageLabel}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Next run</div>
            <div className="stat-value" style={{ fontSize: 14, fontWeight: 500 }}>
              {status.next_run ? relTime(status.next_run) : '—'}
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title"><Icon name="radar" /> Watcher</h2>
            <p className="panel-sub">
              Polls careers pages every {status?.poll_minutes ?? 20} min. Alerts go to {status?.alert_email_to || '(unset)'}.
            </p>
          </div>
          <div className="actions">
            <button onClick={runNow} disabled={running}>
              {running ? <><span className="spinner" /> Checking…</> : <><Icon name="refresh" /> Check now</>}
            </button>
          </div>
        </div>

        <p className="muted" style={{ margin: 0 }}>
          Locations: {status?.locations.length
            ? status.locations.join(', ')
            : <span className="muted">(any)</span>}
          <span style={{ marginLeft: 12 }}>
            Last run: {status?.last_run ? relTime(status.last_run) : 'not yet'}
          </span>
          <span style={{ marginLeft: 12 }}>
            Edit <code>backend/.env</code> to change filters.
          </span>
        </p>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title"><Icon name="briefcase" /> Discovered jobs</h2>
            <p className="panel-sub">{visible.length} {source === 'all' ? 'total' : source}</p>
          </div>
          <div style={{ minWidth: 160 }}>
            <select value={source} onChange={e => setSource(e.target.value)}>
              {sources.map(s => <option key={s} value={s}>{s === 'all' ? 'All sources' : s}</option>)}
            </select>
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="empty">
            <span className="emoji">📡</span>
            No jobs yet
            <div className="hint">Click "Check now" or wait for the scheduler.</div>
          </div>
        ) : (
          <div className="list">
            {visible.map(j => (
              <div key={j.id} className="list-card">
                <div className="lc-top">
                  <span className={'pill source ' + j.source}>{j.source}</span>
                  <span className="lc-title">{j.title}</span>
                  {j.alerted ? (
                    <span className="pill low"><Icon name="check" size={11} /> alerted</span>
                  ) : null}
                </div>
                <div className="lc-meta" style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  {j.location && <span><Icon name="pin" size={12} /> {j.location}</span>}
                  {j.posted_at && <span><Icon name="clock" size={12} /> posted {j.posted_at}</span>}
                  <span><Icon name="radar" size={12} /> seen {relTime(j.seen_at)}</span>
                </div>
                <div className="lc-actions">
                  <a href={j.url} target="_blank" rel="noreferrer">
                    <button className="ghost sm">
                      <Icon name="external" size={13} /> Open listing
                    </button>
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
