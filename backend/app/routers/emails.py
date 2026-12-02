from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import ColdEmail, Contact
from ..schemas import (
    ColdEmailDraft,
    ColdEmailDraftRequest,
    ColdEmailOut,
    ColdEmailSendRequest,
    ContactIn,
    ContactOut,
)
from ..services import cold_email, gmail

router = APIRouter(prefix="/emails", tags=["cold-emails"])


# ---- Contacts ----
@router.get("/contacts", response_model=list[ContactOut])
def list_contacts(db: Session = Depends(get_db)):
    return db.query(Contact).order_by(Contact.created_at.desc()).all()


@router.post("/contacts", response_model=ContactOut)
def add_contact(payload: ContactIn, db: Session = Depends(get_db)):
    existing = db.query(Contact).filter(Contact.email == payload.email).first()
    if existing:
        raise HTTPException(409, "Contact with that email already exists")
    c = Contact(**payload.model_dump())
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


@router.delete("/contacts/{contact_id}")
def delete_contact(contact_id: int, db: Session = Depends(get_db)):
    c = db.get(Contact, contact_id)
    if not c:
        raise HTTPException(404, "Not found")
    db.delete(c)
    db.commit()
    return {"deleted": contact_id}


# ---- Drafting ----
@router.post("/draft", response_model=ColdEmailDraft)
def draft(req: ColdEmailDraftRequest):
    try:
        return cold_email.draft(req)
    except Exception as e:
        raise HTTPException(500, f"Draft failed: {e}")


# ---- Sending ----
@router.post("/send", response_model=ColdEmailOut)
def send(req: ColdEmailSendRequest, db: Session = Depends(get_db)):
    row = ColdEmail(
        contact_id=req.contact_id,
        to_email=req.to_email,
        to_name=req.to_name,
        subject=req.subject,
        body=req.body,
        status="draft",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    try:
        msg_id = gmail.send_email(req.to_email, req.subject, req.body, req.to_name)
        row.status = "sent"
        row.gmail_message_id = msg_id
        row.sent_at = datetime.utcnow()
    except Exception as e:
        row.status = "failed"
        row.error = str(e)
    db.commit()
    db.refresh(row)
    if row.status == "failed":
        raise HTTPException(500, f"Send failed: {row.error}")
    return row


@router.get("/history", response_model=list[ColdEmailOut])
def history(limit: int = 50, db: Session = Depends(get_db)):
    return (
        db.query(ColdEmail)
        .order_by(ColdEmail.created_at.desc())
        .limit(limit)
        .all()
    )
