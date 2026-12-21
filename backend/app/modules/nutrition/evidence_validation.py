"""Shared evidence validation helper for meal logging, recognition, and hydration."""

from typing import Literal, assert_never

from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.verification.models import ActivityEvidence


def _matches_expected_kind(activity_type: str, expected_kind: Literal["hydration", "meal"]) -> bool:
    match expected_kind:
        case "hydration":
            return activity_type == "drinking_water"
        case "meal":
            return activity_type.startswith("eating_") or activity_type == "cooking"
        case unreachable:
            assert_never(unreachable)


def validate_nutrition_evidence(
    db: Session,
    *,
    user_id: str,
    evidence_id: str,
    expected_kind: Literal["hydration", "meal"],
    require_accepted: bool = True,
) -> ActivityEvidence:
    """Validate linked ActivityEvidence ownership, activity compatibility, and acceptance state."""
    ev = db.get(ActivityEvidence, evidence_id)
    if not ev:
        raise VitalAppError(
            status_code=404,
            error_code="evidence_not_found",
            title="Evidence Not Found",
            detail="Referenced activity evidence was not found.",
        )
    if ev.user_id != user_id:
        raise VitalAppError(
            status_code=403,
            error_code="evidence_forbidden",
            title="Evidence Access Denied",
            detail="Activity evidence does not belong to the authenticated user.",
        )
    if not _matches_expected_kind(ev.activity_type, expected_kind):
        raise VitalAppError(
            status_code=400,
            error_code="evidence_activity_mismatch",
            title="Activity Type Mismatch",
            detail=f"Evidence activity_type '{ev.activity_type}' cannot be used for {expected_kind}.",
        )
    if require_accepted and ev.status != "evidence_accepted":
        raise VitalAppError(
            status_code=400,
            error_code="evidence_not_accepted",
            title="Evidence Not Accepted",
            detail="Activity evidence must have status 'evidence_accepted' before logging.",
        )
    return ev
