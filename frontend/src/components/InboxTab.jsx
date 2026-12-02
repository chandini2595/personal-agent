import { useState } from 'react';
import { api } from '../api';

export default function InboxTab() {
  const [query, setQuery] = useState('newer_than:14d -category:promotions -category:social');
  const [max, setMax] = useState(30);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  // Reply drafting state (one open at a time).
  const [replyFor, setReplyFor] = useState(null);   // thread_id currently drafting
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [reply, setReply] = useState(null);         // ReplyDraft object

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
      alert('Reply sent');
      setReply(null);
      setReplyFor(null);
    } catch (e) {
      alert('Send failed: ' + e.message);
    } finally {
      setSending(false);
    }
  }

  function cancel() {
    setReply(null);
    setReplyFor(null);
  }

  return (
    <>
      <div className="panel">
        <h2>Analyze inbox</h2>
        <p className="muted">
          Uses Gmail search syntax. Default scans the last 14 days excluding Promotions and Social.
        </p>
        <div className="row">
          <div style={{ flex: 3 }}>
            <label>Gmail query</label>
            <input value={query} onChange={e => setQuery(e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <label>Max messages</label>
            <input type="number" value={max} onChange={e => setMax(e.target.value)} />
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <button onClick={run} disabled={loading}>
            {loading ? 'Analyzing…' : 'Analyze'}
          </button>
        </div>
      </div>

      {result && (
        <>
          <div className="panel">
            <h2>Summary</h2>
            <p>{result.summary || <span className="muted">No summary.</span>}</p>
          </div>

          <div className="panel">
            <h2>Recommendations ({result.recommendations.length})</h2>
            {result.recommendations.length === 0 ? (
              <div className="empty">Nothing needs attention right now.</div>
            ) : (
              result.recommendations.map((r) => {
                const isActive = replyFor === r.thread_id;
                const canReply = r.category === 'needs_reply' || r.category === 'followup_suggested';
                return (
                  <div
                    key={r.thread_id}
                    style={{
                      padding: '14px 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className={'pill ' + r.priority}>{r.priority}</span>
                      <span className="pill">{r.category}</span>
                      <strong>{r.subject}</strong>
                    </div>
                    <div className="muted" style={{ marginTop: 4 }}>From: {r.from_}</div>
                    <div style={{ marginTop: 6 }}><em>Why:</em> {r.reason}</div>
                    <div style={{ marginTop: 6 }}><em>Action:</em> {r.suggested_action}</div>

                    {canReply && !isActive && (
                      <div style={{ marginTop: 10 }}>
                        <button onClick={() => startDraft(r)}>Draft reply</button>
                      </div>
                    )}

                    {isActive && drafting && (
                      <div className="muted" style={{ marginTop: 10 }}>Drafting reply…</div>
                    )}

                    {isActive && reply && (
                      <div style={{ marginTop: 12, padding: 12, background: '#0b0d11', borderRadius: 8 }}>
                        <div className="muted" style={{ marginBottom: 6 }}>To: {reply.to}</div>
                        <label>Subject</label>
                        <input
                          value={reply.subject}
                          onChange={e => setReply({ ...reply, subject: e.target.value })}
                        />
                        <div style={{ marginTop: 8 }}>
                          <label>Body</label>
                          <textarea
                            style={{ minHeight: 180 }}
                            value={reply.body}
                            onChange={e => setReply({ ...reply, body: e.target.value })}
                          />
                        </div>
                        <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                          <button onClick={sendReplyNow} disabled={sending}>
                            {sending ? 'Sending…' : 'Send reply'}
                          </button>
                          <button className="ghost" onClick={cancel}>Cancel</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </>
  );
}
