"""API routes for Pulse Media Uploads, Inbox v2, Moderation, Trust, Crews/Invites, and Mux Webhooks."""

import base64
import binascii
from typing import Any

from fastapi import APIRouter, Depends, Header, Query, Request, status
from sqlalchemy.orm import Session
from starlette.datastructures import UploadFile

from app.core.database import get_db
from app.core.errors import VitalAppError
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.social import service
from app.modules.social.clip_provider import LocalClipMediaProvider
from app.modules.social.router_crews import social_crews_router
from app.modules.social.schemas import (
    AppealCreateRequest,
    ConversationCreateRequest,
    ConversationMuteRequest,
    ConversationRespondRequest,
    InboxMessageCreateRequest,
    MediaUploadBase64Request,
    MediaUploadUrlRequest,
    MessageReactionRequest,
    ReportCreateRequest,
)

social_v2_router = APIRouter(prefix="/social", tags=["social"])
social_v2_router.include_router(social_crews_router)
social_webhooks_router = APIRouter(prefix="/webhooks", tags=["webhooks"])


@social_v2_router.post("/media/upload-url")
def create_media_upload_url(
    payload: MediaUploadUrlRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    desc = service.get_clip_media_provider(db).create_upload_descriptor(
        user_id=user.id,
        filename=payload.filename,
        content_type=payload.content_type,
        media_type=payload.media_type,
    )
    return desc.to_dict()


@social_v2_router.post("/media/upload")
async def upload_media(
    request: Request,
    storage_key: str | None = Query(default=None),
    upload_token: str | None = Query(default=None),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    ctype = (request.headers.get("content-type") or "").lower()
    if ctype.startswith("multipart/form-data"):
        form = await request.form()
        uploaded = form.get("file")
        if not isinstance(uploaded, UploadFile):
            raise VitalAppError(status_code=400, error_code="missing_file", title="Missing File", detail="Multipart 'file' field is required")
        raw_bytes = await uploaded.read()
        key = str(form.get("storage_key") or storage_key or "")
        token = str(form.get("upload_token") or upload_token or "") or None
    else:
        body = MediaUploadBase64Request.model_validate(await request.json())
        try:
            raw_bytes = base64.b64decode(body.content_base64, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise VitalAppError(status_code=400, error_code="invalid_base64", title="Invalid Base64", detail="Invalid base64 media payload") from exc
        key = body.storage_key
        token = body.upload_token or upload_token
    return LocalClipMediaProvider().save_uploaded_bytes(
        user_id=user.id, storage_key=key, upload_token=token, data=raw_bytes
    )


@social_v2_router.get("/inbox/chat-config")
def chat_config(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_chat_transport_config(db, user)


@social_v2_router.get("/inbox/conversations")
def list_inbox(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.list_conversations(db, user)}


@social_v2_router.post("/inbox/conversations", status_code=status.HTTP_201_CREATED)
def start_conversation(
    payload: ConversationCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.create_or_get_conversation(
        db,
        user,
        participant_user_ids=payload.participant_user_ids,
        title=payload.title,
        community_id=payload.community_id,
    )


@social_v2_router.post("/inbox/conversations/{conv_id}/respond")
def respond_conversation_request(
    conv_id: str,
    payload: ConversationRespondRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.respond_to_conversation_request(db, user, conv_id, payload.action)


@social_v2_router.post("/inbox/conversations/{conv_id}/mute")
def mute_conversation(
    conv_id: str,
    payload: ConversationMuteRequest | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    muted = payload.muted if payload is not None else None
    return service.toggle_mute_conversation(db, user, conv_id, muted=muted)


@social_v2_router.get("/inbox/conversations/{conv_id}/messages")
def get_messages(
    conv_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return {"items": service.list_messages(db, user, conv_id)}


@social_v2_router.post("/inbox/conversations/{conv_id}/messages", status_code=status.HTTP_201_CREATED)
def post_message(
    conv_id: str,
    payload: InboxMessageCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.send_message(
        db,
        user,
        conv_id,
        message_type=payload.message_type,
        content=payload.content,
        attachment=payload.attachment,
    )


@social_v2_router.post("/inbox/messages/{message_id}/reaction")
def react_inbox_message(
    message_id: str,
    payload: MessageReactionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.react_to_message(db, user, message_id, payload.reaction)


@social_v2_router.post("/reports", status_code=status.HTTP_201_CREATED)
def report_content(
    payload: ReportCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rep = service.create_report(
        db, user, target_type=payload.target_type, target_id=payload.target_id, reason=payload.reason
    )
    return service.serialize_report_response(rep)


@social_v2_router.post("/appeals", status_code=status.HTTP_201_CREATED)
def submit_moderation_appeal(
    payload: AppealCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.submit_appeal(
        db,
        user,
        report_id=payload.report_id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        reason=payload.reason,
    )


@social_v2_router.get("/moderation/my-status")
def my_moderation_status(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.list_my_moderation_status(db, user)


@social_v2_router.get("/trust/grievance-officer")
def grievance_officer() -> dict[str, str]:
    return service.get_grievance_officer_info()


@social_webhooks_router.post("/mux")
async def mux_webhook(
    request: Request,
    mux_signature: str = Header(default="", alias="Mux-Signature"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    raw_body = await request.body()
    payload = await request.json()
    return service.handle_mux_webhook_event(
        db, raw_body=raw_body, signature_header=mux_signature, payload=payload
    )
