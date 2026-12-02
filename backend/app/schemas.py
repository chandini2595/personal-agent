from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr


# ---------- Contacts ----------
class ContactIn(BaseModel):
    name: str
    email: EmailStr
    company: str = ""
    role: str = ""
    notes: str = ""


class ContactOut(ContactIn):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime


# ---------- Cold Emails ----------
class ColdEmailDraftRequest(BaseModel):
    to_email: EmailStr
    to_name: str = ""
    company: str = ""
    role: str = ""
    goal: str = "Introduce myself and ask for a short chat about opportunities."
    tone: str = "friendly, concise, professional"
    extra_context: str = ""


class ColdEmailDraft(BaseModel):
    subject: str
    body: str


class ColdEmailSendRequest(BaseModel):
    to_email: EmailStr
    to_name: str = ""
    subject: str
    body: str
    contact_id: Optional[int] = None


class ColdEmailOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    to_email: str
    to_name: str
    subject: str
    body: str
    status: str
    error: str
    created_at: datetime
    sent_at: Optional[datetime]


# ---------- Inbox Analysis ----------
class InboxAnalysisRequest(BaseModel):
    max_messages: int = 30
    query: str = "newer_than:14d -category:promotions -category:social"


class ThreadRecommendation(BaseModel):
    thread_id: str
    subject: str
    from_: str
    snippet: str
    last_received_at: str
    category: str  # needs_reply | waiting_on_them | followup_suggested | fyi
    priority: str  # high | medium | low
    reason: str
    suggested_action: str


class InboxAnalysisResponse(BaseModel):
    summary: str
    recommendations: list[ThreadRecommendation]


class ReplyDraftRequest(BaseModel):
    thread_id: str
    intent: str = "Write a helpful, context-aware reply."
    tone: str = "warm, concise, professional"


class ReplyDraft(BaseModel):
    thread_id: str
    to: str
    subject: str
    body: str
    in_reply_to: str
    references: str


class ReplySendRequest(BaseModel):
    thread_id: str
    to: str
    subject: str
    body: str
    in_reply_to: str
    references: str = ""


# ---------- Job Applications ----------
class JobApplicationIn(BaseModel):
    company: str
    role: str
    link: str = ""
    status: str = "applied"
    applied_at: Optional[datetime] = None
    notes: str = ""


class JobApplicationOut(JobApplicationIn):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime


# ---------- Job Watcher ----------
class WatcherJob(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    source: str
    external_id: str
    title: str
    location: str
    url: str
    posted_at: str
    alerted: int
    seen_at: datetime


class WatcherStatus(BaseModel):
    keywords: list[str]
    locations: list[str]
    poll_minutes: int
    max_age_days: int
    alert_email_to: str
    last_run: Optional[datetime]
    next_run: Optional[datetime]
    total_seen: int
