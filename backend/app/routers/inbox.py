from fastapi import APIRouter, HTTPException

from ..schemas import (
    InboxAnalysisRequest,
    InboxAnalysisResponse,
    ReplyDraft,
    ReplyDraftRequest,
    ReplySendRequest,
)
from ..services import gmail, inbox_analyzer

router = APIRouter(prefix="/inbox", tags=["inbox"])


@router.post("/analyze", response_model=InboxAnalysisResponse)
def analyze(req: InboxAnalysisRequest):
    try:
        return inbox_analyzer.analyze(req)
    except Exception as e:
        raise HTTPException(500, f"Analyze failed: {e}")


@router.post("/draft-reply", response_model=ReplyDraft)
def draft_reply(req: ReplyDraftRequest):
    try:
        return inbox_analyzer.draft_reply(req)
    except Exception as e:
        raise HTTPException(500, f"Draft reply failed: {e}")


@router.post("/send-reply")
def send_reply(req: ReplySendRequest):
    try:
        msg_id = gmail.send_reply(
            thread_id=req.thread_id,
            to=req.to,
            subject=req.subject,
            body=req.body,
            in_reply_to=req.in_reply_to,
            references=req.references,
        )
        return {"sent": True, "message_id": msg_id}
    except Exception as e:
        raise HTTPException(500, f"Send reply failed: {e}")
