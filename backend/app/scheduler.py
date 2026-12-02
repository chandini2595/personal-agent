"""Background scheduler for the job watcher."""
from __future__ import annotations

import logging
from datetime import datetime
from typing import Optional

from apscheduler.schedulers.background import BackgroundScheduler

from .config import get_settings
from .services import job_watcher

log = logging.getLogger("scheduler")

_scheduler: Optional[BackgroundScheduler] = None
_last_run: Optional[datetime] = None


def _job() -> None:
    global _last_run
    try:
        result = job_watcher.run_once()
        log.info("job_watcher.run_once -> %s", result)
    except Exception as e:
        log.exception("job_watcher.run_once failed: %s", e)
    finally:
        _last_run = datetime.utcnow()


def start() -> None:
    global _scheduler
    if _scheduler is not None:
        return
    settings = get_settings()
    _scheduler = BackgroundScheduler(daemon=True)
    _scheduler.add_job(
        _job,
        "interval",
        minutes=max(1, settings.job_poll_minutes),
        id="job_watcher",
        next_run_time=datetime.utcnow(),  # fire once at startup
        max_instances=1,
        coalesce=True,
    )
    _scheduler.start()
    log.info(
        "Scheduler started: polling every %s minutes", settings.job_poll_minutes
    )


def shutdown() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None


def status() -> dict:
    job = _scheduler.get_job("job_watcher") if _scheduler else None
    return {
        "running": _scheduler is not None and _scheduler.running if _scheduler else False,
        "last_run": _last_run,
        "next_run": job.next_run_time if job else None,
    }
