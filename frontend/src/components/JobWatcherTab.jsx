import { useEffect, useState } from 'react';
import { api } from '../api';

export default function JobWatcherTab() {
  const [status, setStatus] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [running, setRunning] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const [s, j] = await Promise.all([api.watcherStatus(), api.watcherJobs()]);
      setStatus(s);
      setJobs(j);
    } catch (e) { /* ignore */ }
  }

  async function runNow() {
    setRunning(true);
    try {
      const r = await api.watcherRunNow();
      await load();
      alert(`Fetched ${r.fetched}, matched ${r.matched}, new ${r.new}` +
            (r.emailed_to ? `. Emailed ${r.emailed_to}` : ''));
    } catch (e) {
      alert('Run failed: ' + e.message);
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <div className="panel">
        <h2>Amazon / ServiceNow watcher</h2>
        {!status ? (
          <div className="muted">Loading…</div>
        ) : (
          <>
            <div className="grid-2">
              <div>
                <label>Keywords</label>
                <div>{status.keywords.join(', ') || <span className="muted">(none)</span>}</div>
              </div>
              <div>
                <label>Locations filter</label>
                <div>{status.locations.join(', ') || <span className="muted">(any)</span>}</div>
              </div>
              <div>
                <label>Poll interval</label>
                <div>{status.poll_minutes} minutes</div>
              </div>
              <div>
                <label>Max posting age</label>
                <div>
                  {status.max_age_days === 0
                    ? 'no limit'
                    : status.max_age_days === 1
                      ? 'today only'
                      : `${status.max_age_days} days`}
                </div>
              </div>
              <div>
                <label>Alert email</label>
                <div>{status.alert_email_to || <span className="muted">(unset)</span>}</div>
              </div>
              <div>
                <label>Last run</label>
                <div>{status.last_run ? new Date(status.last_run).toLocaleString() : '—'}</div>
              </div>
              <div>
                <label>Next run</label>
                <div>{status.next_run ? new Date(status.next_run).toLocaleString() : '—'}</div>
              </div>
            </div>
            <p className="muted" style={{ marginTop: 12 }}>
              Edit <code>backend/.env</code> to change keywords, locations, poll interval, or alert email.
            </p>
            <button onClick={runNow} disabled={running}>
              {running ? 'Checking…' : 'Check now'}
            </button>
          </>
        )}
      </div>

      <div className="panel">
        <h2>Recently discovered ({jobs.length})</h2>
        {jobs.length === 0 ? (
          <div className="empty">No jobs discovered yet. Click "Check now" or wait for the scheduler.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Source</th><th>Title</th><th>Location</th>
                <th>Seen</th><th>Alerted</th><th>Link</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map(j => (
                <tr key={j.id}>
                  <td>{j.source}</td>
                  <td>{j.title}</td>
                  <td>{j.location}</td>
                  <td className="muted">{new Date(j.seen_at).toLocaleString()}</td>
                  <td>{j.alerted ? '✓' : '—'}</td>
                  <td><a href={j.url} target="_blank" rel="noreferrer">open</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
