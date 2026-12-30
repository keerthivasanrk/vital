"""SQLAlchemy models for Notifications, Subscriptions/Billing, and DPDP Privacy Workflows."""

from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, JSONVariant, new_uuid, utcnow
from app.core.feature_flags import FeatureFlag  # noqa: F401 - re-export FeatureFlag model
from app.modules.platform.models_analytics import (  # noqa: F401
    ReleaseRolloutRecord,
    TelemetryEvent,
    WellbeingPulse,
)
from app.modules.platform.models_billing import Entitlement, PaymentEvent, Plan  # noqa: F401
from app.modules.platform.models_notifications import NotificationDeliveryLog  # noqa: F401


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    deep_link: Mapped[str | None] = mapped_column(String(255), nullable=True)
    action_buttons: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONVariant, nullable=False, default=list
    )
    delivery_channel: Mapped[str] = mapped_column(String(24), nullable=False, default="in_app")
    push_status: Mapped[str] = mapped_column(String(24), nullable=False, default="skipped")
    tone: Mapped[str] = mapped_column(String(24), nullable=False, default="gentle")
    delivered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    dismissed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    workout_reminders: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    meal_reminders: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    hydration_reminders: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    social_notifications: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    recovery_reminders: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    weekly_weighin_reminders: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    checkin_reminders: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    battle_notifications: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    coach_notifications: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    daily_drop_notifications: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    push_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    daily_cap: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    preferred_tone: Mapped[str] = mapped_column(String(24), nullable=False, default="gentle")
    smart_suppression_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    ignored_categories: Mapped[dict[str, Any]] = mapped_column(
        JSONVariant, nullable=False, default=dict
    )
    prime_prompt_shown: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    quiet_hours_start: Mapped[str] = mapped_column(String(16), nullable=False, default="22:30")
    quiet_hours_end: Mapped[str] = mapped_column(String(16), nullable=False, default="07:00")


class ScheduledTask(Base):
    __tablename__ = "scheduled_tasks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    task_type: Mapped[str] = mapped_column(String(48), nullable=False)
    scheduled_for: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    payload: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    plan_code: Mapped[str] = mapped_column(String(32), nullable=False, default="free")
    provider: Mapped[str] = mapped_column(String(32), nullable=False, default="internal")
    provider_subscription_id: Mapped[str | None] = mapped_column(
        String(128), nullable=True, index=True
    )
    provider_customer_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    billing_period: Mapped[str] = mapped_column(String(24), nullable=False, default="monthly")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="active")
    price_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    entitlements: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    cancel_at_period_end: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    trial_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    grace_period_end: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    current_period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class PaymentTransaction(Base):
    __tablename__ = "payment_transactions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    provider_payment_id: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    order_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    plan_code: Mapped[str] = mapped_column(String(32), nullable=False)
    amount_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    gross_amount_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tax_amount_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    net_amount_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reference_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    reference_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    meta_json: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class WebhookEvent(Base):
    __tablename__ = "webhook_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    external_event_id: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    processed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class DataExportJob(Base):
    __tablename__ = "data_export_jobs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="completed")
    export_format: Mapped[str] = mapped_column(String(24), nullable=False, default="json_csv")
    file_storage_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    download_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    export_payload: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class AccountDeletionJob(Base):
    __tablename__ = "account_deletion_jobs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="completed")
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    scheduled_purge_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    purged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    storage_objects_deleted: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    derived_records_purged: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    step_up_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

