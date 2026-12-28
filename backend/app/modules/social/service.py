"""Backward-compatible facade re-exporting modular Pulse Social v2 services."""

from app.modules.social.chat_transport import chat_manager, get_chat_transport_config
from app.modules.social.clip_provider import (
    get_clip_media_provider,
    handle_mux_webhook_event,
)
from app.modules.social.crews_service import (
    get_crew_sprint_leaderboard,
    get_or_start_crew_sprint,
    join_crew,
    leave_crew,
    list_crews,
    sync_crew_sprint_score,
)
from app.modules.social.feed_service import (
    create_post,
    delete_own_post,
    get_feed,
    get_post_detail,
    serialize_created_post,
)
from app.modules.social.graph_service import (
    block_user,
    follow_user,
    list_chasers_or_chasing,
    list_follow_requests,
    list_muted_users,
    mute_user,
    remove_chaser,
    request_or_accept_friendship,
    respond_follow_request,
    unfollow_user,
    unmute_user,
)
from app.modules.social.inbox_service import (
    create_or_get_conversation,
    list_conversations,
    list_messages,
    react_to_message,
    respond_to_conversation_request,
    send_message,
    toggle_mute_conversation,
)
from app.modules.social.invites_service import accept_social_invite, create_social_invite
from app.modules.social.moderation_service import (
    create_report,
    get_grievance_officer_info,
    list_my_moderation_status,
    serialize_report_response,
    submit_appeal,
)
from app.modules.social.post_interactions import (
    comment_on_post,
    delete_own_comment,
    list_post_comments,
    react_to_post,
    remove_reaction,
    toggle_save_post,
)
from app.modules.social.profile_service import (
    discover_users,
    get_social_user_profile,
    get_user_showcase,
    suggest_chasers,
)
from app.modules.social.seed_cold_start import ensure_cold_start_seeded, seed_communities
from app.modules.social.social_helpers import (
    _can_view_post,
    _get_blocked_ids,
    _get_chaser_ids,
    _get_chasing_ids,
    _get_friend_ids,
    _get_muted_ids,
    _is_coach_user,
    _resolve_default_visibility,
    extract_suspicious_links,
)
from app.modules.social.stories_service import (
    create_story,
    list_stories,
    list_story_views,
    record_story_view,
)

__all__ = [
    "_can_view_post", "_get_blocked_ids", "_get_chaser_ids", "_get_chasing_ids",
    "_get_friend_ids", "_get_muted_ids", "_is_coach_user", "_resolve_default_visibility",
    "accept_social_invite", "block_user", "chat_manager", "comment_on_post",
    "create_or_get_conversation", "create_post", "create_report", "create_social_invite",
    "create_story", "delete_own_comment", "delete_own_post", "discover_users",
    "ensure_cold_start_seeded", "extract_suspicious_links", "follow_user",
    "get_chat_transport_config", "get_clip_media_provider", "get_crew_sprint_leaderboard",
    "get_feed", "get_grievance_officer_info", "get_or_start_crew_sprint",
    "get_post_detail", "get_social_user_profile", "get_user_showcase",
    "handle_mux_webhook_event", "join_crew", "leave_crew", "list_chasers_or_chasing",
    "list_conversations", "list_crews", "list_follow_requests", "list_messages",
    "list_muted_users", "list_my_moderation_status", "list_post_comments", "list_stories",
    "list_story_views", "mute_user", "react_to_message", "react_to_post",
    "record_story_view", "remove_chaser", "remove_reaction", "request_or_accept_friendship",
    "respond_follow_request", "respond_to_conversation_request", "seed_communities",
    "send_message", "serialize_created_post", "serialize_report_response",
    "submit_appeal", "suggest_chasers", "sync_crew_sprint_score",
    "toggle_mute_conversation", "toggle_save_post", "unfollow_user", "unmute_user",
]
