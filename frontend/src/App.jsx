import { useEffect, useState } from 'react';
import { api } from './api';
import { Icon } from './utils.jsx';
import ColdEmailTab from './components/ColdEmailTab.jsx';
import InboxTab from './components/InboxTab.jsx';
import JobPortalTab from './components/JobPortalTab.jsx';
import JobWatcherTab from './components/JobWatcherTab.jsx';

const TABS = [
  { id: 'cold', label: 'Cold Emails', icon: 'send' },
  { id: 'inbox', label: 'Inbox', icon: 'inbox' },
  { id: 'portal', label: 'Applications', icon: 'briefcase' },
  { id: 'watcher', label: 'Job Watcher', icon: 'radar' },
];

const TAB_IDS = ['cold', 'inbox', 'portal', 'watcher'];

function readHashTab() {
  const h = window.location.hash.replace('#', '');
  return TAB_IDS.includes(h) ? h : 'cold';
}

export default function App() {
  const [active, setActive] = useState(readHashTab);
  const [gmail, setGmail] = useState({ authorized: false });
  const [authing, setAuthing] = useState(false);

  useEffect(() => {
    api.gmailStatus().then(setGmail).catch(() => {});
    const onHash = () => setActive(readHashTab());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  function switchTab(id) {
    setActive(id);
    if (window.location.hash !== '#' + id) {
      history.replaceState(null, '', '#' + id);
    }
  }

  async function authorize() {
    setAuthing(true);
    try {
      await api.gmailAuthorize();
      const s = await api.gmailStatus();
      setGmail(s);
    } catch (e) {
      alert('Gmail connection failed: ' + e.message);
    } finally {
      setAuthing(false);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Icon name="sparkles" size={18} />
          </div>
          <div>
            <h1>Personal Agent</h1>
            <div className="brand-sub">Your AI job-search copilot</div>
          </div>
        </div>
        <div className={'auth-chip ' + (gmail.authorized ? 'ok' : '')}>
          <span className="dot" />
          <span>Gmail {gmail.authorized ? 'connected' : 'disconnected'}</span>
          {!gmail.authorized && (
            <button
              className="sm"
              style={{ marginLeft: 6 }}
              onClick={authorize}
              disabled={authing}
            >
              {authing ? 'Connecting…' : 'Connect'}
            </button>
          )}
        </div>
      </header>

      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={active === t.id}
            className={'tab ' + (active === t.id ? 'active' : '')}
            onClick={() => switchTab(t.id)}
          >
            <Icon name={t.icon} size={14} />
            {t.label}
          </button>
        ))}
      </nav>

      {active === 'cold' && <ColdEmailTab />}
      {active === 'inbox' && <InboxTab />}
      {active === 'portal' && <JobPortalTab />}
      {active === 'watcher' && <JobWatcherTab />}
    </div>
  );
}
