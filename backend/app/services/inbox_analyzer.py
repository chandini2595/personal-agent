"""Scan inbox and ask Claude to classify threads + recommend follow-ups."""
from __future__ import annotations

from ..schemas import InboxAnalysisRequest, InboxAnalysisResponse, ThreadRecommendation
from . import gmail, llm


SYSTEM_PROMPT = """You are a careful executive assistant reviewing the user's
inbox. For each email provided, classify the thread and recommend an action.

Categories (pick exactly one per thread):
- needs_reply: the user clearly owes someone a response.
- waiting_on_them: user has already replied; recipient hasn't.
- followup_suggested: no reply pending, but a polite nudge or re-engagement
  would help the user's goals (job search, networking, sales).
- fyi: informational; no action needed.

Priority: high | medium | low.

Return ONLY valid JSON with this shape:
{
  "summary": "2-3 sentence overview of the inbox state and top priorities.",
  "recommendations": [
    {
      "thread_id": "...",
      "subject": "...",
      "from_": "...",
      "snippet": "...",
      "last_received_at": "...",
      "category": "needs_reply|waiting_on_them|followup_suggested|fyi",
      "priority": "high|medium|low",
      "reason": "one sentence, concrete, cite a signal from the email",
      "suggested_action": "one sentence; if a reply/followup, give a draft opener"
    }
  ]
}

Include only threads with category in (needs_reply, waiting_on_them, followup_suggested).
Skip pure newsletters, receipts, OTPs, and automated notifications.
"""


def _build_user_prompt(messages: list[dict]) -> str:
    lines: list[str] = ["Analyze these emails and return the JSON described.\n"]
    for m in messages:
        body = (m.get("body") or m.get("snippet") or "").strip()
        if len(body) > 1200:
            body = body[:1200] + "... [truncated]"
        lines.append(
            "---\n"
            f"thread_id: {m.get('thread_id')}\n"
            f"subject: {m.get('subject')}\n"
            f"from: {m.get('from')}\n"
            f"date: {m.get('date')}\n"
            f"snippet: {m.get('snippet')}\n"
            f"body:\n{body}\n"
        )
    return "\n".join(lines)


def analyze(req: InboxAnalysisRequest) -> InboxAnalysisResponse:
    messages = gmail.fetch_recent(req.query, max_results=req.max_messages)
    if not messages:
        return InboxAnalysisResponse(
            summary="No messages found for the given query.",
            recommendations=[],
        )

    data = llm.complete_json(
        SYSTEM_PROMPT,
        _build_user_prompt(messages),
        max_tokens=6000,
        temperature=0.2,
    )

    recs: list[ThreadRecommendation] = []
    for r in data.get("recommendations", []):
        try:
            recs.append(
                ThreadRecommendation(
                    thread_id=str(r.get("thread_id", "")),
                    subject=str(r.get("subject", "")),
                    from_=str(r.get("from_") or r.get("from") or ""),
                    snippet=str(r.get("snippet", "")),
                    last_received_at=str(r.get("last_received_at", "")),
                    category=str(r.get("category", "fyi")),
                    priority=str(r.get("priority", "low")),
                    reason=str(r.get("reason", "")),
                    suggested_action=str(r.get("suggested_action", "")),
                )
            )
        except Exception:
            continue

    return InboxAnalysisResponse(
        summary=str(data.get("summary", "")),
        recommendations=recs,
    )


REPLY_SYSTEM_PROMPT = """You are drafting an email reply on behalf of the user.
Rules:
- Match the tone of the thread while staying professional.
- Reply ONLY to the most recent message from the other party.
- Keep it under 120 words unless the thread clearly warrants more.
- Do NOT quote the prior email; Gmail will handle threading.
- No greetings like "I hope this finds you well".
- End with the user's first name only.
- If the thread is ambiguous, ask ONE clarifying question.

Return ONLY valid JSON with keys: subject, body.
"""


def _thread_for_prompt(thread: dict) -> tuple[str, str, str, str, str]:
    """
    Pick the message we're replying TO (the most recent one not from the user),
    return (to_address, subject, in_reply_to, references, serialized_history).
    """
    from ..config import get_settings
    import re

    user_name = (get_settings().user_name or "").lower()
    messages = thread.get("messages", [])
    if not messages:
        raise ValueError("Thread is empty")

    # Find latest inbound message (From doesn't look like us).
    target = None
    for m in reversed(messages):
        frm = (m.get("from") or "").lower()
        if "me" in m.get("label_ids", []):
            continue
        if user_name and user_name in frm:
            continue
        target = m
        break
    if target is None:
        target = messages[-1]

    # Extract "foo@bar.com" from "Name <foo@bar.com>"
    def extract_email(raw: str) -> str:
        m = re.search(r"<([^>]+)>", raw or "")
        return (m.group(1) if m else (raw or "")).strip()

    to = extract_email(target.get("from", ""))
    subject = target.get("subject", "")
    in_reply_to = target.get("message_id", "")
    references = target.get("references", "")

    # Short history for context.
    history_parts = []
    for m in messages[-5:]:
        body = (m.get("body") or m.get("snippet") or "").strip()
        if len(body) > 800:
            body = body[:800] + "... [truncated]"
        history_parts.append(
            f"From: {m.get('from')}\nDate: {m.get('date')}\n{body}\n"
        )
    history = "\n---\n".join(history_parts)

    return to, subject, in_reply_to, references, history


def draft_reply(req: "ReplyDraftRequest") -> "ReplyDraft":
    from ..schemas import ReplyDraft, ReplyDraftRequest  # noqa: F401
    from ..config import get_settings

    thread = gmail.get_thread(req.thread_id)
    to, subject, in_reply_to, references, history = _thread_for_prompt(thread)
    settings = get_settings()

    user_prompt = f"""You are {settings.user_name}. Draft a reply.

INTENT: {req.intent}
TONE: {req.tone}

YOUR BACKGROUND (for occasional reference, don't dump it verbatim):
{settings.user_resume_summary}

CONVERSATION (oldest to newest):
{history}

Return JSON: {{"subject": "...", "body": "..."}}
"""
    data = llm.complete_json(REPLY_SYSTEM_PROMPT, user_prompt, max_tokens=1200)
    return ReplyDraft(
        thread_id=req.thread_id,
        to=to,
        subject=str(data.get("subject") or subject),
        body=str(data.get("body", "")).strip(),
        in_reply_to=in_reply_to,
        references=references,
    )
