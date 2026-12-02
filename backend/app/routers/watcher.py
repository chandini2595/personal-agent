from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import scheduler
from ..config import get_settings
from ..db import get_db
from ..models import SeenJob
from ..schemas import WatcherJob, WatcherStatus
from ..services import job_watcher

router = APIRouter(prefix="/watcher", tags=["job-watcher"])


@router.get("/status", response_model=WatcherStatus)
def status(db: Session = Depends(get_db)):
    settings = get_settings()
    sched = scheduler.status()
    total = db.query(SeenJob).count()
    return WatcherStatus(
        keywords=settings.keyword_list,
        locations=settings.location_list,
        poll_minutes=settings.job_poll_minutes,
        max_age_days=settings.job_max_age_days,
        alert_email_to=settings.alert_email_to,
        last_run=sched.get("last_run"),
        next_run=sched.get("next_run"),
        total_seen=total,
    )


@router.post("/run-now")
def run_now():
    try:
        return job_watcher.run_once()
    except Exception as e:
        raise HTTPException(500, f"run_once failed: {e}")


@router.get("/jobs", response_model=list[WatcherJob])
def list_seen(limit: int = 50, db: Session = Depends(get_db)):
    return (
        db.query(SeenJob)
        .order_by(SeenJob.seen_at.desc())
        .limit(limit)
        .all()
    )
