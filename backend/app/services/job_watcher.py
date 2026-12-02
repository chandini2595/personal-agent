"""Poll Amazon + ServiceNow careers pages, dedup, and email alerts on new matches."""
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Any

import httpx
from sqlalchemy import select

from ..config import get_settings
from ..db import SessionLocal
from ..models import SeenJob
from . import gmail

log = logging.getLogger("job_watcher")


@dataclass
class JobPosting:
    source: str
    external_id: str
    title: str
    location: str
    url: str
    posted_at: str = ""


# ---------- Source: Amazon Jobs ----------
# Public JSON endpoint used by amazon.jobs.
AMAZON_URL = "https://www.amazon.jobs/en/search.json"


def fetch_amazon(keyword: str, limit: int = 100) -> list[JobPosting]:
    params = {
        "result_limit": limit,
        "sort": "recent",
        "job_type": "Full-Time",
        "base_query": keyword,
    }
    headers = {"User-Agent": "PersonalAgent/1.0"}
    with httpx.Client(timeout=20.0, headers=headers) as c:
        r = c.get(AMAZON_URL, params=params)
        r.raise_for_status()
        data = r.json()
    jobs: list[JobPosting] = []
    for j in data.get("jobs", []):
        jobs.append(
            JobPosting(
                source="amazon",
                external_id=str(j.get("id_icims") or j.get("id") or j.get("job_path")),
                title=j.get("title", ""),
                location=j.get("normalized_location") or j.get("location", ""),
                url="https://www.amazon.jobs" + j.get("job_path", ""),
                posted_at=j.get("posted_date", ""),
            )
        )
    return jobs


# ---------- Source: ServiceNow Careers ----------
# The careers UI is behind Cloudflare, but the sitemap at /sitemap.xml is
# publicly reachable and lists every live posting with a URL slug that
# encodes the title and a <lastmod> timestamp. We parse that.
SERVICENOW_SITEMAP = "https://careers.servicenow.com/sitemap.xml"
_SN_BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "application/xml,text/xml,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


def _parse_sn_url(loc: str) -> tuple[str, str] | None:
    """
    From 'https://careers.servicenow.com/jobs/744000156132859/senior-staff-platform-engineer-kubernetes-federal/'
    return ('744000156132859', 'Senior Staff Platform Engineer Kubernetes Federal').
    Returns None if the URL isn't a job listing.
    """
    import re

    m = re.match(
        r"^https?://careers\.servicenow\.com/jobs/(\d+)(?:/([^/]+))?/?$",
        loc.strip(),
    )
    if not m:
        return None
    job_id, slug = m.group(1), m.group(2) or ""
    title = slug.replace("-", " ").strip().title()
    return job_id, title


def fetch_servicenow(keyword: str = "", limit: int = 500) -> list[JobPosting]:
    """
    Pull all job URLs from ServiceNow's sitemap and return them as JobPostings.
    Keyword filtering is applied by the caller via _matches(); we don't
    pre-filter here so one fetch serves every keyword.
    """
    try:
        with httpx.Client(timeout=30.0, headers=_SN_BROWSER_HEADERS) as c:
            r = c.get(SERVICENOW_SITEMAP)
            r.raise_for_status()
            xml_text = r.text
    except Exception as e:
        log.warning("ServiceNow sitemap fetch failed: %s", e)
        return []

    import xml.etree.ElementTree as ET

    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as e:
        log.warning("ServiceNow sitemap parse failed: %s", e)
        return []

    ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    jobs: list[JobPosting] = []
    for url_el in root.findall("sm:url", ns):
        loc_el = url_el.find("sm:loc", ns)
        if loc_el is None or not loc_el.text:
            continue
        parsed = _parse_sn_url(loc_el.text)
        if not parsed:
            continue
        job_id, title = parsed
        lastmod_el = url_el.find("sm:lastmod", ns)
        posted_at = lastmod_el.text if lastmod_el is not None else ""
        jobs.append(
            JobPosting(
                source="servicenow",
                external_id=job_id,
                title=title,
                location="",  # not available from sitemap
                url=loc_el.text.rstrip("/") + "/",
                posted_at=posted_at or "",
            )
        )
        if len(jobs) >= limit:
            break
    return jobs


# ---------- Matching + persistence ----------

def _parse_posted_date(raw: str) -> date | None:
    """Parse the various formats both sources return. Returns a date or None."""
    if not raw:
        return None
    s = raw.strip()
    # Amazon: "November 13, 2026"
    for fmt in ("%B %d, %Y", "%b %d, %Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    # ServiceNow sitemap: ISO 8601 like "2026-11-24T14:30:27.55Z"
    try:
        iso = s.replace("Z", "+00:00")
        return datetime.fromisoformat(iso).astimezone(timezone.utc).date()
    except ValueError:
        pass
    # Plain YYYY-MM-DD
    try:
        return datetime.strptime(s[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def _within_age_days(job: JobPosting, max_age_days: int) -> bool:
    """Return True if the posting is within max_age_days of today. 0 disables."""
    if max_age_days <= 0:
        return True
    posted = _parse_posted_date(job.posted_at)
    if posted is None:
        # No parseable date -> keep it rather than silently dropping new postings.
        return True
    today = datetime.now().date()
    return (today - posted) <= timedelta(days=max_age_days - 1)


def _matches(
    job: JobPosting,
    keywords: list[str],
    locations: list[str],
    max_age_days: int = 0,
) -> bool:
    title_lc = (job.title or "").lower()
    loc_lc = (job.location or "").lower()
    if keywords and not any(k in title_lc for k in keywords):
        return False
    # Location filter: only apply when the job actually has location data.
    # ServiceNow's sitemap doesn't include location, so those pass through.
    if locations and loc_lc and not any(l in loc_lc for l in locations):
        return False
    if not _within_age_days(job, max_age_days):
        return False
    return True


def _format_alert(new_jobs: list[JobPosting]) -> tuple[str, str]:
    subject = f"[Job Watcher] {len(new_jobs)} new posting(s)"
    lines = ["New job postings matching your filters:\n"]
    for j in new_jobs:
        lines.append(
            f"- [{j.source.upper()}] {j.title} ({j.location or 'n/a'})\n  {j.url}\n"
        )
    return subject, "\n".join(lines)


def run_once() -> dict[str, Any]:
    """Fetch from both sources, store new matches, email the user."""
    settings = get_settings()
    keywords = settings.keyword_list
    locations = settings.location_list

    all_jobs: list[JobPosting] = []

    # Amazon: query per keyword since its API supports a base_query.
    for kw in keywords or [""]:
        try:
            all_jobs.extend(fetch_amazon(kw))
        except Exception as e:
            log.warning("Amazon fetch failed for '%s': %s", kw, e)

    # ServiceNow: one sitemap call returns everything, filter via _matches().
    try:
        all_jobs.extend(fetch_servicenow())
    except Exception as e:
        log.warning("ServiceNow fetch failed: %s", e)

    # Dedup within this run by (source, external_id)
    unique: dict[tuple[str, str], JobPosting] = {}
    for j in all_jobs:
        unique[(j.source, j.external_id)] = j

    matched = [
        j for j in unique.values()
        if _matches(j, keywords, locations, settings.job_max_age_days)
    ]

    new_jobs: list[JobPosting] = []
    emailed = False
    email_error = ""
    with SessionLocal() as db:
        for j in matched:
            exists = db.scalar(
                select(SeenJob).where(
                    SeenJob.source == j.source,
                    SeenJob.external_id == j.external_id,
                )
            )
            if exists:
                continue
            db.add(
                SeenJob(
                    source=j.source,
                    external_id=j.external_id,
                    title=j.title,
                    location=j.location,
                    url=j.url,
                    posted_at=j.posted_at,
                    alerted=0,
                )
            )
            new_jobs.append(j)
        db.commit()

        if new_jobs and settings.alert_email_to:
            try:
                subject, body = _format_alert(new_jobs)
                gmail.send_email(settings.alert_email_to, subject, body)
                emailed = True
                for j in new_jobs:
                    row = db.scalar(
                        select(SeenJob).where(
                            SeenJob.source == j.source,
                            SeenJob.external_id == j.external_id,
                        )
                    )
                    if row:
                        row.alerted = 1
                db.commit()
            except Exception as e:
                email_error = str(e)
                log.error("Failed to send alert email: %s", e)

    return {
        "fetched": len(all_jobs),
        "unique": len(unique),
        "matched": len(matched),
        "new": len(new_jobs),
        "emailed_to": settings.alert_email_to if emailed else "",
        "email_error": email_error,
    }
