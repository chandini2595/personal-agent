import { useEffect, useState } from 'react';
import { api } from './api';
import ColdEmailTab from './components/ColdEmailTab.jsx';
import InboxTab from './components/InboxTab.jsx';
import JobPortalTab from './components/JobPortalTab.jsx';
import JobWatcherTab from './components/JobWatcherTab.jsx';

const TABS = [
  { id: 'cold', label: 'Cold Emails' },
  { id: 'inbox', label: 'Inbox Analyzer' },
  { id: 'portal', label: 'Job Portal' },
  { id: 'watcher', label: 'Amazon / ServiceNow' },
];

export default function App() {
  const [active, setActive] = useState('cold');
  const [gmail, setGmail] = useState({ authorized: false });
  const [authing, setAuthing] = useState(false);

  useEffect(() => {
    api.gmailStatus().then(setGmail).catch(() => {});
  }, []);

  async function authorize() {
    setAuthing(true);
    try {
      await api.gmailAuthorize();
      const s = await api.gmailStatus();
      setGmail(s);
    } catch (e) {
      alert('Gmail auth failed: ' + e.message);
    } finally {
      setAuthing(false);
    }
  }

  return (
    <div className="app">
      <header>
        <h1>Personal Agent</h1>
        <div>
          <span className={'status-dot ' + (gmail.authorized ? 'ok' : 'bad')} />
          <span className="muted">
            Gmail {gmail.authorized ? 'connected' : 'not connected'}
          </span>
          {!gmail.authorized && (
            <button
              style={{ marginLeft: 12 }}
              onClick={authorize}
              disabled={authing}
            >
              {authing ? 'Opening browser…' : 'Connect Gmail'}
            </button>
          )}
        </div>
      </header>

      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={'tab ' + (active === t.id ? 'active' : '')}
            onClick={() => setActive(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {active === 'cold' && <ColdEmailTab />}
      {active === 'inbox' && <InboxTab />}
      {active === 'portal' && <JobPortalTab />}
      {active === 'watcher' && <JobWatcherTab />}
    </div>
  );
}
