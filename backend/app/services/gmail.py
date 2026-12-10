"""Gmail via IMAP + SMTP, authenticated with a Google App Password.

Public API (unchanged from the previous OAuth implementation):
  is_authorized() -> bool
  authorize() -> None               # here: tests the IMAP/SMTP login
  list_messages(query, max_results) -> list[{"id": uid}]
  get_message(message_id) -> dict
  fetch_recent(query, max_results) -> list[dict]
  get_thread(thread_id) -> dict
  send_email(to, subject, body, to_name="") -> message_id
  send_reply(thread_id, to, subject, body, in_reply_to, references="") -> message_id
"""
from __future__ import annotations

import email as emaillib
import imaplib
import logging
import re
import smtplib
from email.message import EmailMessage
from email.utils import formatdate, make_msgid, parseaddr
from typing import Any

from ..config import get_settings

log = logging.getLogger("gmail")

IMAP_HOST = "imap.gmail.com"
IMAP_PORT = 993
SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 587
SENT_FOLDER = '"[Gmail]/Sent Mail"'


def _creds() -> tuple[str, str]:
    s = get_settings()
    user = (s.gmail_address or "").strip()
    pw = (s.gmail_app_password or "").replace(" ", "").strip()
    if not user or not pw:
        raise RuntimeError(
            "Gmail is not configured. Set GMAIL_ADDRESS and GMAIL_APP_PASSWORD "
            "in backend/.env. Generate the password at "
            "https://myaccount.google.com/apppasswords."
        )
    return user, pw


# ---------- Connection helpers ----------

def _imap() -> imaplib.IMAP4_SSL:
    user, pw = _creds()
    m = imaplib.IMAP4_SSL(IMAP_HOST, IMAP_PORT)
    m.login(user, pw)
    return m


def _smtp() -> smtplib.SMTP:
    user, pw = _creds()
    s = smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=30)
    s.starttls()
    s.login(user, pw)
    return s


# ---------- Auth status ----------

def is_authorized() -> bool:
    """True when env has credentials AND an IMAP login succeeds."""
    try:
        _creds()
    except RuntimeError:
        return False
    try:
        m = _imap()
        m.logout()
        return True
    except Exception as e:
        log.warning("Gmail auth check failed: %s", e)
        return False


def authorize() -> None:
    """Explicit connection test. Raises on failure with a clear message."""
    # Credential check first so the user gets the "set env vars" message.
    _creds()
    try:
        m = _imap()
        m.logout()
    except imaplib.IMAP4.error as e:
        raise RuntimeError(
            f"IMAP login rejected by Gmail: {e}. "
            "Check that 2-Step Verification is on and that you used an "
            "App Password (not your regular Google password)."
        )
    try:
        s = _smtp()
        s.quit()
    except smtplib.SMTPAuthenticationError as e:
        raise RuntimeError(f"SMTP login rejected by Gmail: {e}")


# ---------- Read ----------

def _decode_header(raw: Any) -> str:
    if raw is None:
        return ""
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8", errors="replace")
    from email.header import decode_header, make_header

    try:
        return str(make_header(decode_header(raw)))
    except Exception:
        return raw


def _extract_body(msg: emaillib.message.Message) -> str:
    """Prefer text/plain; fall back to text/html stripped of tags."""
    if msg.is_multipart():
        # First pass: text/plain
        for part in msg.walk():
            if part.get_content_type() == "text/plain" and not part.get_filename():
                try:
                    return part.get_content()
                except Exception:
                    payload = part.get_payload(decode=True) or b""
                    return payload.decode(
                        part.get_content_charset() or "utf-8", errors="replace"
                    )
        # Fallback: text/html stripped
        for part in msg.walk():
            if part.get_content_type() == "text/html" and not part.get_filename():
                try:
                    html = part.get_content()
                except Exception:
                    payload = part.get_payload(decode=True) or b""
                    html = payload.decode(
                        part.get_content_charset() or "utf-8", errors="replace"
                    )
                return re.sub(r"<[^>]+>", " ", html)
        return ""
    # Single-part
    ctype = msg.get_content_type()
    try:
        text = msg.get_content()
    except Exception:
        payload = msg.get_payload(decode=True) or b""
        text = payload.decode(
            msg.get_content_charset() or "utf-8", errors="replace"
        )
    if ctype == "text/html":
        text = re.sub(r"<[^>]+>", " ", text)
    return text


def _snippet(body: str, n: int = 160) -> str:
    cleaned = re.sub(r"\s+", " ", body or "").strip()
    return cleaned[:n]


def _parse_fetch(uid: str, raw_msg: bytes, thrid: str | None) -> dict:
    msg = emaillib.message_from_bytes(raw_msg)
    body = _extract_body(msg)
    return {
        "id": uid,
        "thread_id": thrid or "",
        "snippet": _snippet(body),
        "subject": _decode_header(msg.get("Subject")),
        "from": _decode_header(msg.get("From")),
        "to": _decode_header(msg.get("To")),
        "cc": _decode_header(msg.get("Cc")),
        "date": _decode_header(msg.get("Date")),
        "message_id": (msg.get("Message-ID") or "").strip(),
        "references": (msg.get("References") or "").strip(),
        "in_reply_to": (msg.get("In-Reply-To") or "").strip(),
        "body": body,
        "label_ids": [],
        "internal_date": "",
    }


_THRID_RE = re.compile(rb"X-GM-THRID\s+(\d+)")


def _parse_thrid(fetch_response: Any) -> str | None:
    """Pull the X-GM-THRID value out of the raw IMAP FETCH response."""
    for piece in fetch_response or []:
        if isinstance(piece, tuple):
            for item in piece:
                if isinstance(item, bytes):
                    m = _THRID_RE.search(item)
                    if m:
                        return m.group(1).decode()
        elif isinstance(piece, bytes):
            m = _THRID_RE.search(piece)
            if m:
                return m.group(1).decode()
    return None


def list_messages(query: str, max_results: int = 30) -> list[dict[str, Any]]:
    """Return message refs matching a Gmail search query (X-GM-RAW)."""
    m = _imap()
    try:
        m.select("INBOX", readonly=True)
        # Gmail IMAP accepts X-GM-RAW with a quoted Gmail-syntax query.
        q = query.replace('"', '\\"')
        status, data = m.uid("SEARCH", "X-GM-RAW", f'"{q}"')
        if status != "OK" or not data or not data[0]:
            return []
        uids = data[0].split()
        # Most recent first.
        uids = list(reversed(uids))[:max_results]
        return [{"id": uid.decode()} for uid in uids]
    finally:
        try:
            m.logout()
        except Exception:
            pass


def get_message(message_id: str) -> dict[str, Any]:
    """Fetch a single message by UID. `message_id` here is the IMAP UID."""
    m = _imap()
    try:
        m.select("INBOX", readonly=True)
        status, data = m.uid("FETCH", message_id, "(RFC822 X-GM-THRID)")
        if status != "OK" or not data or not isinstance(data[0], tuple):
            raise RuntimeError(f"Message {message_id} not found")
        thrid = _parse_thrid(data)
        raw = data[0][1]
        return _parse_fetch(message_id, raw, thrid)
    finally:
        try:
            m.logout()
        except Exception:
            pass


def fetch_recent(query: str, max_results: int = 30) -> list[dict[str, Any]]:
    """List + hydrate messages matching a Gmail query (single IMAP session)."""
    m = _imap()
    out: list[dict[str, Any]] = []
    try:
        m.select("INBOX", readonly=True)
        q = query.replace('"', '\\"')
        status, data = m.uid("SEARCH", "X-GM-RAW", f'"{q}"')
        if status != "OK" or not data or not data[0]:
            return []
        uids = list(reversed(data[0].split()))[:max_results]
        for uid in uids:
            try:
                st, d = m.uid("FETCH", uid, "(RFC822 X-GM-THRID)")
                if st != "OK" or not d or not isinstance(d[0], tuple):
                    continue
                thrid = _parse_thrid(d)
                out.append(_parse_fetch(uid.decode(), d[0][1], thrid))
            except Exception as e:
                log.warning("skip uid %s: %s", uid, e)
                continue
    finally:
        try:
            m.logout()
        except Exception:
            pass
    return out


def get_thread(thread_id: str) -> dict[str, Any]:
    """Return every message in a Gmail thread via X-GM-THRID search."""
    m = _imap()
    try:
        # Threads can span folders, so search All Mail for completeness.
        m.select('"[Gmail]/All Mail"', readonly=True)
        status, data = m.uid("SEARCH", "X-GM-THRID", str(thread_id))
        if status != "OK" or not data or not data[0]:
            return {"id": thread_id, "messages": []}
        uids = data[0].split()
        messages: list[dict[str, Any]] = []
        for uid in uids:
            try:
                st, d = m.uid("FETCH", uid, "(RFC822 X-GM-THRID)")
                if st != "OK" or not d or not isinstance(d[0], tuple):
                    continue
                messages.append(_parse_fetch(uid.decode(), d[0][1], str(thread_id)))
            except Exception as e:
                log.warning("skip thread uid %s: %s", uid, e)
                continue
        # Sort by Date header ascending (oldest first). We normalize every
        # message to a UTC epoch float so the sort key is always comparable,
        # even when some Date headers are missing, unparseable, or mix
        # aware/naive timezones (e.g. a "-0000" header next to a normal one).
        from datetime import timezone
        from email.utils import parsedate_to_datetime

        def _ts(msg: dict) -> float:
            raw = msg.get("date") or ""
            if not raw:
                return 0.0
            try:
                dt = parsedate_to_datetime(raw)
            except (TypeError, ValueError):
                return 0.0
            if dt is None:
                return 0.0
            # Treat naive datetimes (RFC 5322 "-0000" = unknown zone) as UTC.
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            try:
                return dt.timestamp()
            except (OverflowError, OSError, ValueError):
                return 0.0

        # Tuple key: (float, str). Both types are internally consistent, so
        # Python never ends up comparing a datetime with a string.
        messages.sort(key=lambda x: (_ts(x), x.get("id") or ""))
        return {"id": thread_id, "messages": messages}
    finally:
        try:
            m.logout()
        except Exception:
            pass


# ---------- Send ----------

def _append_to_sent(raw: bytes) -> None:
    """Best-effort: save a copy of the outbound message to Gmail Sent."""
    try:
        m = _imap()
        try:
            m.append(SENT_FOLDER, r"\Seen", None, raw)
        finally:
            try:
                m.logout()
            except Exception:
                pass
    except Exception as e:
        log.warning("Could not append to Sent folder: %s", e)


def _build_message(
    from_addr: str,
    to: str,
    subject: str,
    body: str,
    to_name: str = "",
    in_reply_to: str = "",
    references: str = "",
) -> EmailMessage:
    msg = EmailMessage()
    msg["From"] = from_addr
    msg["To"] = f"{to_name} <{to}>" if to_name else to
    msg["Subject"] = subject
    msg["Date"] = formatdate(localtime=True)
    domain = from_addr.split("@", 1)[-1] if "@" in from_addr else "localhost"
    msg["Message-ID"] = make_msgid(domain=domain)
    if in_reply_to:
        msg["In-Reply-To"] = in_reply_to
        msg["References"] = (
            (references + " " + in_reply_to).strip() if references else in_reply_to
        )
    msg.set_content(body)
    return msg


def send_email(to: str, subject: str, body: str, to_name: str = "") -> str:
    user, _ = _creds()
    msg = _build_message(user, to, subject, body, to_name=to_name)
    s = _smtp()
    try:
        s.send_message(msg)
    finally:
        try:
            s.quit()
        except Exception:
            pass
    _append_to_sent(bytes(msg))
    return msg["Message-ID"]


def send_reply(
    thread_id: str,
    to: str,
    subject: str,
    body: str,
    in_reply_to: str,
    references: str = "",
) -> str:
    # thread_id is informational for IMAP — threading is enforced via headers.
    user, _ = _creds()
    if subject and not subject.lower().startswith("re:"):
        subject = "Re: " + subject
    msg = _build_message(
        user, to, subject, body,
        in_reply_to=in_reply_to, references=references,
    )
    s = _smtp()
    try:
        s.send_message(msg)
    finally:
        try:
            s.quit()
        except Exception:
            pass
    _append_to_sent(bytes(msg))
    return msg["Message-ID"]
