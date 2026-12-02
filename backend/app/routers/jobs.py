from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import JobApplication
from ..schemas import JobApplicationIn, JobApplicationOut

router = APIRouter(prefix="/jobs", tags=["job-portal"])


@router.get("", response_model=list[JobApplicationOut])
def list_jobs(db: Session = Depends(get_db)):
    return (
        db.query(JobApplication).order_by(JobApplication.updated_at.desc()).all()
    )


@router.post("", response_model=JobApplicationOut)
def create_job(payload: JobApplicationIn, db: Session = Depends(get_db)):
    row = JobApplication(**payload.model_dump())
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{job_id}", response_model=JobApplicationOut)
def update_job(
    job_id: int, payload: JobApplicationIn, db: Session = Depends(get_db)
):
    row = db.get(JobApplication, job_id)
    if not row:
        raise HTTPException(404, "Not found")
    for k, v in payload.model_dump().items():
        setattr(row, k, v)
    row.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{job_id}")
def delete_job(job_id: int, db: Session = Depends(get_db)):
    row = db.get(JobApplication, job_id)
    if not row:
        raise HTTPException(404, "Not found")
    db.delete(row)
    db.commit()
    return {"deleted": job_id}
