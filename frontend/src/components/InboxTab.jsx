import { useState } from 'react';
import { api } from '../api';
import { Icon } from '../utils.jsx';

const CATEGORY_LABELS = {
  needs_reply: 'Needs reply',
  waiting_on_them: 'Waiting on them',
  followup_suggested: 'Follow-up suggested',
  fyi: 'FYI',
};

export default function InboxTab() {
  const [query, setQuery] = useState('newer_than:14d -category:promotions -category:social');
  const [max, setMax] = useState(30);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const [replyFor, setReplyFor] = useState(null);
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [reply, setReply] = useState(null);

  async function run() {
    setLoading(true);
    try {
      const r = await api.analyzeInbox({ query, max_messages: Number(max) });
      setResult(r);
    } catch (e) {
      alert('Analyze failed: ' + e.message);
    } finally {
      setLoading(false);
    }
  }

  async function startDraft(rec) {
    setReplyFor(rec.thread_id);
    setReply(null);
    setDrafting(true);
    try {
      const d = await api.draftReply({
        thread_id: rec.thread_id,
        intent: rec.suggested_action || 'Write a helpful, context-aware reply.',
        tone: 'warm, concise, professional',
      });
      setReply(d);
    } catch (e) {
      alert('Draft failed: ' + e.message);
      setReplyFor(null);
    } finally {
      setDrafting(false);
    }
  }

  async function sendReplyNow() {
    if (!reply) return;
    setSending(true);
    try {
      await api.sendReply(reply);
      setReply(null);
      setReplyFor(null);
    } catch (e) {
      alert('Send failed: ' + e.message);
    } finally {
      setSending(false);
    }
  }

  const stats = result ? {
    total: result.recommendations.length,
    high: result.recommendations.filter(r => r.priority === 'high').length,
    reply: result.recommendations.filter(r => r.category === 'needs_reply').length,
    followup: result.recommendations.filter(r => r.category === 'followup_suggested').length,
  } : null;

  return (
    <>
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title"><Icon name="search" /> Scan your inbox</h2>
            <p className="panel-sub">
              Uses Gmail search syntax. The agent classifies threads and suggests next actions.
            </p>
          </div>
        </div>
        <div className="stack">
          <div className="row">
            <div style={{ flex: 3 }}>
              <label>Gmail query</label>
              <input value={query} onChange={e => setQuery(e.target.value)} />
            </div>
            <div style={{ flex: 1, maxWidth: 140 }}>
              <label>Max messages</label>
              <input type="number" value={max} onChange={e => setMax(e.target.value)} />
            </div>
          </div>
          <div className="actions">
            <button onClick={run} disabled={loading}>
              {loading ? <><span className="spinner" /> Analyzing…</> : <><Icon name="sparkles" /> Analyze</>}
            </button>
          </div>
        </div>
      </div>

      {stats && (
        <div className="stat-row">
          <div className="stat">
            <div className="stat-label">Items</div>
            <div className="stat-value">{stats.total}</div>
          </div>
          <div className="stat">
            <div className="stat-label">High priority</div>
            <div className="stat-value accent">{stats.high}</div>
          </div>
          <div className="stat">
            <div className="stat-label">Need your reply</div>
            <div className="stat-value">{stats.reply}</div>
          </div>
          <div className="stat">
            <div className="stat-label">Follow-ups</div>
            <div className="stat-value">{stats.followup}</div>
          </div>
        </div>
      )}

      {result && (
        <>
          {result.summary && (
            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title"><Icon name="sparkles" /> Summary</h2>
              </div>
              <p style={{ margin: 0, color: 'var(--text)' }}>{result.summary}</p>
            </div>
          )}

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title"><Icon name="inbox" /> Recommendations</h2>
                <p className="panel-sub">{result.recommendations.length} thread{result.recommendations.length === 1 ? '' : 's'}</p>
              </div>
            </div>
            {result.recommendations.length === 0 ? (
              <div className="empty">
                <span className="emoji">🌿</span>
                Nothing needs your attention right now
                <div className="hint">Enjoy the quiet, or try a wider query.</div>
              </div>
            ) : (
              <div className="list">
                {result.recommendations.map((r) => {
                  const isActive = replyFor === r.thread_id;
                  const canReply = r.category === 'needs_reply' || r.category === 'followup_suggested';
                  return (
                    <div key={r.thread_id} className="list-card">
                      <div className="lc-top">
                        <span className={'pill ' + r.priority}>{r.priority}</span>
                        <span className="pill cat">{CATEGORY_LABELS[r.category] || r.category}</span>
                        <span className="lc-title truncate" style={{ minWidth: 0 }}>{r.subject}</span>
                      </div>
                      <div className="lc-meta">From {r.from_}</div>
                      <div className="lc-detail"><strong>Why:</strong> <span className="muted">{r.reason}</span></div>
                      <div className="lc-detail"><strong>Suggested:</strong> {r.suggested_action}</div>

                      {canReply && !isActive && (
                        <div className="lc-actions">
                          <button className="sm" onClick={() => startDraft(r)}>
                            <Icon name="reply" size={13} /> Draft reply
                          </button>
                        </div>
                      )}

                      {isActive && drafting && (
                        <div className="draft-box">
                          <span className="spinner" /> <span className="muted">Drafting reply…</span>
                        </div>
                      )}

                      {isActive && reply && (
                        <div className="draft-box">
                          <div className="muted" style={{ marginBottom: 8 }}>To: {reply.to}</div>
                          <label>Subject</label>
                          <input value={reply.subject}
                                 onChange={e => setReply({ ...reply, subject: e.target.value })} />
                          <div style={{ marginTop: 10 }}>
                            <label>Body</label>
                            <textarea style={{ minHeight: 180 }}
                                      value={reply.body}
                                      onChange={e => setReply({ ...reply, body: e.target.value })} />
                          </div>
                          <div className="actions mt-3">
                            <button onClick={sendReplyNow} disabled={sending}>
                              {sending ? <><span className="spinner" /> Sending…</> : <><Icon name="send" /> Send reply</>}
                            </button>
                            <button className="ghost" onClick={() => { setReply(null); setReplyFor(null); }}>
                              <Icon name="x" /> Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
