from fastapi import APIRouter, HTTPException

from ..services import gmail

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/gmail/status")
def gmail_status() -> dict:
    return {"authorized": gmail.is_authorized()}


@router.post("/gmail/authorize")
def gmail_authorize() -> dict:
    """Test the IMAP + SMTP login with credentials from .env."""
    try:
        gmail.authorize()
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"authorized": True}
