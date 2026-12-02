"""Cold-email drafting via Claude."""
from __future__ import annotations

from ..config import get_settings
from ..schemas import ColdEmailDraft, ColdEmailDraftRequest
from . import llm


SYSTEM_PROMPT = """You are an expert outreach writer helping a job-seeker send
concise, high-signal cold emails. Your emails:

- Are under 130 words.
- Have a specific, non-generic subject line (no clickbait, no "quick question").
- Open with one sentence that references the recipient's company or role
  (never "I hope this finds you well").
- State who the sender is in one sentence.
- Make ONE clear, low-friction ask (usually: 15-minute chat, referral, or advice).
- Close politely with the sender's name.
- Sound like a real person, not a template. No emojis.

Return ONLY valid JSON with keys "subject" and "body". No prose outside the JSON.
"""


def draft(req: ColdEmailDraftRequest) -> ColdEmailDraft:
    settings = get_settings()

    user_prompt = f"""Draft a cold email.

SENDER PROFILE
Name: {settings.user_name}
Headline: {settings.user_headline}
LinkedIn: {settings.user_linkedin}
Pitch: {settings.user_resume_summary}

RECIPIENT
Name: {req.to_name or "(unknown)"}
Email: {req.to_email}
Company: {req.company or "(unknown)"}
Role: {req.role or "(unknown)"}

GOAL
{req.goal}

TONE
{req.tone}

EXTRA CONTEXT (may be empty)
{req.extra_context}

Return JSON: {{"subject": "...", "body": "..."}}
"""
    data = llm.complete_json(SYSTEM_PROMPT, user_prompt, max_tokens=1200)
    return ColdEmailDraft(
        subject=str(data.get("subject", "")).strip(),
        body=str(data.get("body", "")).strip(),
    )
