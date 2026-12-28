"""Pydantic v2 request schemas for Pulse Social v2, Inbox, Crews, Media, Invites, and Moderation."""

from typing import Any, Literal

from pydantic import BaseModel, Field


class MediaAttachmentInput(BaseModel):
    storage_key: str = Field(min_length=3, max_length=255)
    media_type: Literal["image", "video", "caption_vtt"] = "image"
    storage_bucket: str | None = Field(default=None, max_length=64)
    thumbnail_key: str | None = Field(default=None, max_length=255)
    caption_vtt_key: str | None = Field(default=None, max_length=255)
    provider_asset_id: str | None = Field(default=None, max_length=120)
    duration_seconds: float | None = Field(default=None, ge=0.0, le=300.0)
    status: Literal["processing", "ready", "failed"] = "ready"


class PostCreateRequest(BaseModel):
    post_type: Literal[
        "flex", "workout", "meal", "milestone", "transformation", "progress_photo", "clip", "general"
    ] = "flex"
    caption: str = Field(min_length=1, max_length=2000)
    visibility: Literal["default", "public", "friends", "private"] = "default"
    community_id: str | None = None
    achievement_card: dict[str, Any] | None = None
    clip_metadata: dict[str, Any] | None = None
    macros_visible: bool | None = None
    blur_preview: bool | None = None
    media_keys: list[MediaAttachmentInput] | None = None


class StoryCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    card_payload: dict[str, Any] = Field(default_factory=dict)
    visibility: Literal["public", "friends", "private"] = "friends"
    media_key: str | None = Field(default=None, max_length=255)
    stickers: list[str] | None = None


class ReactionRequest(BaseModel):
    reaction_type: str = "like"


class CommentRequest(BaseModel):
    content: str = Field(min_length=1, max_length=1000)


class FriendshipActionRequest(BaseModel):
    target_user_id: str
    action: Literal["request", "accept"] = "request"


class FollowRespondRequest(BaseModel):
    action: Literal["accept", "reject"]


class ReportCreateRequest(BaseModel):
    target_type: Literal["post", "clip", "story", "comment", "message", "user"]
    target_id: str
    reason: str = Field(min_length=3, max_length=500)


class AppealCreateRequest(BaseModel):
    report_id: str | None = None
    target_type: Literal["post", "clip", "story", "comment", "message", "user"] = "post"
    target_id: str = ""
    reason: str = Field(min_length=5, max_length=500)


class ConversationCreateRequest(BaseModel):
    participant_user_ids: list[str] = Field(min_length=1)
    title: str | None = None
    community_id: str | None = None


class ConversationRespondRequest(BaseModel):
    action: Literal["accept", "decline", "block"]


class ConversationMuteRequest(BaseModel):
    muted: bool | None = None


class InboxMessageCreateRequest(BaseModel):
    message_type: Literal[
        "text", "shared_workout", "shared_meal", "shared_post", "shared_challenge", "shared_achievement"
    ] = "text"
    content: str = Field(default="", max_length=2000)
    attachment: dict[str, Any] | None = None


class MessageReactionRequest(BaseModel):
    reaction: str = Field(default="cheer", min_length=1, max_length=24)


class MediaUploadUrlRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=120)
    content_type: str = Field(default="video/mp4", max_length=64)
    media_type: Literal["image", "video", "caption_vtt"] = "video"


class MediaUploadBase64Request(BaseModel):
    storage_key: str = Field(min_length=3, max_length=255)
    upload_token: str | None = None
    content_base64: str = Field(min_length=4)


class SocialInviteCreateRequest(BaseModel):
    invite_type: Literal["crew", "chaser", "battle"] = "crew"
    target_id: str | None = None
    max_uses: int = Field(default=25, ge=1, le=500)
    expires_in_days: int = Field(default=14, ge=1, le=90)


class CrewJoinRequest(BaseModel):
    community_id: str | None = None
    invite_code: str | None = None
