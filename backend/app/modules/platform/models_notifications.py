"""Phase 7 SQLAlchemy model for adaptive notification delivery and suppression logs."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, new_uuid, utcnow


class NotificationDeliveryLog(Base):
    """Audit log recording outbound notification deliveries and smart suppressions."""

    __tablename__ = "notification_delivery_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    notification_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    channel: Mapped[str] = mapped_column(String(24), nullable=False, default="in_app")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="delivered")
    suppressed_reason: Mapped[str | None] = mapped_column(String(64), nullable=True)
    tone: Mapped[str] = mapped_column(String(24), nullable=False, default="gentle")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
