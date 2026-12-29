"""Verified-client marketplace reviews bound to active or completed enrollments."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.identity.models import User
from app.modules.marketplace.models import CoachProfile, Enrollment, Review


def create_verified_review(
    db: Session, user: User, *, enrollment_id: str, rating: int, comment: str
) -> dict[str, Any]:
    """Create a verified-client Review bound to an active/completed enrollment and refresh rating."""
    enrollment = db.get(Enrollment, enrollment_id)
    if (
        enrollment is None
        or enrollment.client_user_id != user.id
        or enrollment.coach_id is None
        or enrollment.status not in {"active", "completed"}
    ):
        raise VitalAppError(
            status_code=403,
            error_code="verified_enrollment_required",
            title="Verified Enrollment Required",
            detail="Only clients with an active or completed enrollment can submit a verified review.",
        )

    existing = db.scalar(
        select(Review).where(
            Review.enrollment_id == enrollment.id, Review.author_user_id == user.id
        )
    )
    if existing is not None:
        raise VitalAppError(
            status_code=409,
            error_code="review_already_submitted",
            title="Review Already Submitted",
            detail="You have already submitted a review for this enrollment.",
        )

    review = Review(
        coach_id=enrollment.coach_id,
        enrollment_id=enrollment.id,
        author_user_id=user.id,
        rating=rating,
        comment=comment.strip(),
        is_verified_client=True,
        moderation_status="published",
    )
    db.add(review)
    db.flush()

    published = db.scalars(
        select(Review).where(
            Review.coach_id == enrollment.coach_id, Review.moderation_status == "published"
        )
    ).all()
    coach = db.get(CoachProfile, enrollment.coach_id)
    if coach is not None:
        coach.review_count = len(published)
        coach.avg_rating = (
            round(sum(r.rating for r in published) / len(published), 2) if published else 0.0
        )

    record_audit(
        db,
        actor_user_id=user.id,
        action="MARKETPLACE_REVIEW_CREATED",
        target_type="review",
        target_id=review.id,
        details={"coach_id": enrollment.coach_id, "enrollment_id": enrollment.id, "rating": rating},
    )
    db.commit()
    db.refresh(review)
    return {
        "id": review.id,
        "coach_id": review.coach_id,
        "enrollment_id": review.enrollment_id,
        "rating": review.rating,
        "comment": review.comment,
        "is_verified_client": review.is_verified_client,
        "coach_avg_rating": coach.avg_rating if coach else float(rating),
        "coach_review_count": coach.review_count if coach else 1,
        "created_at": format_utc_iso(review.created_at),
    }
