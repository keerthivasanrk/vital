"""Adaptive notification dispatch engine and schedule preview service."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, time
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.feature_flags import is_enabled
from app.modules.identity.models import User, UserDevice
from app.modules.platform.models import Notification, NotificationDeliveryLog
from app.modules.platform.notification_preferences_service import get_or_create_notification_prefs
from app.modules.platform.notification_scheduler import _is_in_quiet_hours, _parse_hhmm
from app.modules.platform.notification_suppression import (
    count_delivered_today,
    evaluate_suppression,
    resolve_user_clock,
)
from app.modules.platform.notification_templates import (
    normalize_category,
    normalize_tone,
    resolve_notification_template,
)
from app.modules.platform.push_provider import get_push_provider


@dataclass(frozen=True, slots=True)
class DeliveryOutcome:
    """Result returned by adaptive notification dispatch."""

    delivered: bool
    status: str
    suppressed_reason: str | None
    notification_id: str | None
    channel: str
    push_status: str
    tone: str
    language: str
    title: str | None = None
    body: str | None = None
    deep_link: str | None = None
    action_buttons: list[dict[str, str]] | None = None


def dispatch_notification(
    db: Session,
    user: User,
    *,
    category: str,
    title_override: str | None = None,
    body_override: str | None = None,
    deep_link_override: str | None = None,
    now_utc: datetime | None = None,
    bypass_kill_switch: bool = False,
    commit: bool = True,
) -> DeliveryOutcome:
    """Evaluate suppression rules, render localized copy, dispatch push/in-app, and log outcome."""
    norm_cat = normalize_category(category)
    pref = get_or_create_notification_prefs(db, user.id)
    tone = normalize_tone(pref.preferred_tone)
    tz, ref_utc, ref_local, lang = resolve_user_clock(db, user.id, now_utc)

    suppressed = evaluate_suppression(
        db, user_id=user.id, norm_cat=norm_cat, pref=pref,
        ref_utc=ref_utc, ref_local=ref_local, tz=tz, bypass_kill_switch=bypass_kill_switch,
    )
    if suppressed is not None:
        status_code, reason = suppressed
        db.add(
            NotificationDeliveryLog(
                user_id=user.id, notification_id=None, category=norm_cat,
                channel="none", status=status_code, suppressed_reason=reason,
                tone=tone, created_at=ref_utc,
            )
        )
        if commit:
            db.commit()
        else:
            db.flush()
        return DeliveryOutcome(
            delivered=False, status=status_code, suppressed_reason=reason,
            notification_id=None, channel="none", push_status="skipped",
            tone=tone, language=lang,
        )

    rendered = resolve_notification_template(
        norm_cat, language=lang, tone=tone,
        title_override=title_override, body_override=body_override, deep_link_override=deep_link_override,
    )
    push_flag = is_enabled(db, "notifications_push_enabled", default=True)
    tokens = [
        tok for tok in db.scalars(
            select(UserDevice.push_token).where(
                UserDevice.user_id == user.id, UserDevice.push_token.is_not(None)
            )
        ).all() if tok and tok.strip()
    ]
    channel = "in_app"
    push_status = "disabled_by_flag" if not push_flag else "skipped"
    if pref.push_enabled and push_flag and tokens:
        push_res = get_push_provider().send(
            tokens=tokens, title=rendered.title, body=rendered.body,
            deep_link=rendered.deep_link, data={"category": norm_cat, "tone": tone},
        )
        push_status = push_res.status
        if push_res.status == "sent":
            channel = "push"

    notif = Notification(
        user_id=user.id, category=norm_cat, title=rendered.title, body=rendered.body,
        deep_link=rendered.deep_link, action_buttons=rendered.action_buttons,
        delivery_channel=channel, push_status=push_status, tone=tone, delivered_at=ref_utc,
    )
    db.add(notif)
    db.flush()
    db.add(
        NotificationDeliveryLog(
            user_id=user.id, notification_id=notif.id, category=norm_cat,
            channel=channel, status="delivered", suppressed_reason=None,
            tone=tone, created_at=ref_utc,
        )
    )
    if commit:
        db.commit()
    else:
        db.flush()
    return DeliveryOutcome(
        delivered=True, status="delivered", suppressed_reason=None,
        notification_id=notif.id, channel=channel, push_status=push_status,
        tone=tone, language=lang, title=rendered.title, body=rendered.body,
        deep_link=rendered.deep_link, action_buttons=rendered.action_buttons,
    )


def build_schedule_preview(
    db: Session, user: User, *, now_utc: datetime | None = None
) -> dict[str, Any]:
    """Return read-only adaptive schedule preview and per-category suppression state."""
    pref = get_or_create_notification_prefs(db, user.id)
    tone = normalize_tone(pref.preferred_tone)
    tz, ref_utc, ref_local, lang = resolve_user_clock(db, user.id, now_utc)
    q_start = _parse_hhmm(pref.quiet_hours_start, time(22, 30))
    q_end = _parse_hhmm(pref.quiet_hours_end, time(7, 0))
    hard_limit = max(1, get_settings().notifications_daily_cap_hard_limit)
    effective_cap = max(1, min(int(pref.daily_cap), hard_limit))
    delivered_today = count_delivered_today(db, user.id, ref_local, tz)
    kill_switch = is_enabled(db, "notifications_global_kill_switch", default=False)
    push_flag = is_enabled(db, "notifications_push_enabled", default=True)

    preview_items: list[dict[str, Any]] = []
    for cat in ("hydration", "meals", "workouts", "recovery", "daily_drop"):
        suppressed = evaluate_suppression(
            db, user_id=user.id, norm_cat=cat, pref=pref,
            ref_utc=ref_utc, ref_local=ref_local, tz=tz, bypass_kill_switch=False,
        )
        rendered = resolve_notification_template(cat, language=lang, tone=tone)
        preview_items.append({
            "category": cat, "title": rendered.title, "body": rendered.body,
            "deep_link": rendered.deep_link, "action_buttons": rendered.action_buttons,
            "would_deliver": suppressed is None,
            "suppression_status": suppressed[0] if suppressed else None,
            "suppression_reason": suppressed[1] if suppressed else None,
        })
    return {
        "timezone": tz.key,
        "local_time": ref_local.strftime("%H:%M"),
        "quiet_hours": {"start": q_start.strftime("%H:%M"), "end": q_end.strftime("%H:%M")},
        "quiet_hours_active": _is_in_quiet_hours(ref_local.time(), q_start, q_end),
        "daily_cap": effective_cap,
        "delivered_today": delivered_today,
        "remaining_today": max(0, effective_cap - delivered_today),
        "preferred_tone": tone,
        "language": lang,
        "smart_suppression_enabled": pref.smart_suppression_enabled,
        "global_kill_switch": kill_switch,
        "push_enabled": bool(pref.push_enabled and push_flag),
        "items": preview_items,
    }
