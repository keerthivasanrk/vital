"""Truthful Photo Assist food recognition service with portion tiers and transient disposal."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event
from app.core.storage import storage
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.nutrition.calculator import compute_ingredient_nutrition
from app.modules.nutrition.catalog import search_foods, seed_food_catalog
from app.modules.nutrition.evidence_validation import validate_nutrition_evidence
from app.modules.nutrition.models import Food, UserFoodCorrection
from app.modules.nutrition.schemas import FoodRecognitionRequest
from app.modules.nutrition.utensils import get_user_utensil_volumes
from app.modules.verification.image_checks import guidance_for_quality_failure
from app.modules.verification.portion_tiers import (
    dispose_transient_evidence,
    estimate_portion_with_tier,
)
from app.modules.verification.providers import (
    DEMO_NOTICE_TEXT,
    RecognitionContext,
    get_food_recognition_provider,
)


def _recognition_response(
    *,
    req: FoodRecognitionRequest,
    status: str,
    is_demo: bool,
    provider_name: str,
    demo_notice: str | None,
    guidance: str,
    items: list[dict[str, Any]],
    assist_only: bool,
    transient_disposed: bool,
) -> dict[str, Any]:
    return {
        "evidence_id": req.evidence_id if req.save_evidence else None,
        "status": status,
        "mode": "photo_assist" if assist_only else "assisted_estimate",
        "mode_badge": "Photo Assist (Manual Confirm)",
        "manual_confirm_required": True,
        "requires_user_confirmation": True,
        "photo_retained": bool(req.save_evidence and req.evidence_id),
        "transient_disposed": transient_disposed,
        "is_estimated": True,
        "is_demo": is_demo,
        "provider_name": provider_name,
        "demo_notice": demo_notice,
        "guidance": guidance,
        "cooking_richness": req.cooking_richness,
        "items": items,
        "candidates": items,
    }


def _finalize_recognition(
    db: Session,
    *,
    user: User,
    req: FoodRecognitionRequest,
    status: str,
    is_demo: bool,
    provider_name: str,
    demo_notice: str | None,
    guidance: str,
    items: list[dict[str, Any]],
    assist_only: bool,
) -> dict[str, Any]:
    emit_event(
        db,
        event_type="MEAL_RECOGNISED",
        aggregate_type="food_recognition",
        aggregate_id=req.evidence_id or user.id,
        payload={"user_id": user.id, "candidate_count": len(items), "status": status},
    )
    disposed = False
    if req.evidence_id and not req.save_evidence:
        disposed = dispose_transient_evidence(db, user.id, req.evidence_id, commit=False)
    db.commit()
    return _recognition_response(
        req=req,
        status=status,
        is_demo=is_demo,
        provider_name=provider_name,
        demo_notice=demo_notice,
        guidance=guidance,
        items=items,
        assist_only=assist_only,
        transient_disposed=disposed,
    )


def recognize_food_candidates(
    db: Session, user: User, req: FoodRecognitionRequest
) -> dict[str, Any]:
    """Run Photo Assist food recognition on verified evidence/hints with transient disposal."""
    require_health_consent(db, user.id)
    seed_food_catalog(db)
    assist_only = is_enabled(db, "photo_food_assist_only", default=True)

    image_bytes: bytes | None = None
    ctx: RecognitionContext = {"cooking_richness": req.cooking_richness}
    if req.evidence_id:
        if not is_enabled(db, "photo_food_estimation", default=True):
            raise VitalAppError(
                status_code=403,
                error_code="feature_disabled",
                title="Photo Food Estimation Disabled",
                detail="Photo-based food estimation is disabled in this environment.",
            )
        ev = validate_nutrition_evidence(
            db,
            user_id=user.id,
            evidence_id=req.evidence_id,
            expected_kind="meal",
            require_accepted=False,
        )
        qm = ev.quality_metrics or {}
        quality_ok = bool(qm.get("quality_ok", False))
        if not quality_ok or ev.status in {"review_required", "rejected"}:
            guidance = (
                guidance_for_quality_failure(qm.get("failure_reason"))
                if not quality_ok
                else "Capture requires review before food recognition. Retake a clear, well-lit meal photo."
            )
            return _finalize_recognition(
                db,
                user=user,
                req=req,
                status="no_food_detected",
                is_demo=ev.is_demo,
                provider_name=ev.provider_name or "verification",
                demo_notice=DEMO_NOTICE_TEXT if ev.is_demo else None,
                guidance=guidance,
                items=[],
                assist_only=assist_only,
            )

        image_bytes = storage.read_bytes(bucket=ev.storage_bucket, key=ev.storage_key)
        ctx["quality_ok"] = True
        ctx["quality_score"] = float(qm.get("quality_score", 0.7))

    provider = get_food_recognition_provider(db, get_settings())
    outcome = provider.recognize(image_bytes, req.detected_hints, ctx)
    if outcome.status == "no_food_detected" or not outcome.items:
        return _finalize_recognition(
            db,
            user=user,
            req=req,
            status="no_food_detected",
            is_demo=outcome.is_demo,
            provider_name=outcome.provider_name,
            demo_notice=outcome.demo_notice,
            guidance=outcome.guidance,
            items=[],
            assist_only=assist_only,
        )

    custom_utensils = get_user_utensil_volumes(db, user.id)
    items: list[dict[str, Any]] = []
    for idx, rec_item in enumerate(outcome.items):
        hint = rec_item.label
        corr = db.scalar(
            select(UserFoodCorrection).where(
                UserFoodCorrection.user_id == user.id,
                UserFoodCorrection.detected_label == hint.lower(),
            )
        )
        food = db.get(Food, corr.corrected_food_id) if corr else None
        if not food:
            matches = search_foods(db, hint, limit=1, viewer_user_id=user.id)
            food = db.get(Food, matches[0]["id"]) if matches else None
        if not food or not food.nutrients:
            continue

        tier_est = estimate_portion_with_tier(
            density_g_per_ml=food.density_g_per_ml,
            utensil_preset=req.utensil_preset,
            fill_ratio=0.85,
            detected_tier=req.portion_tier,
            personalized_g=float(corr.preferred_portion_g) if corr else None,
            custom_utensils=custom_utensils,
        )
        nutr = compute_ingredient_nutrition(
            weight_g=tier_est.est_g,
            calories_per_100g=food.nutrients.calories_per_100g,
            protein_g_per_100g=food.nutrients.protein_g_per_100g,
            carbs_g_per_100g=food.nutrients.carbs_g_per_100g,
            fat_g_per_100g=food.nutrients.fat_g_per_100g,
            fibre_g_per_100g=food.nutrients.fibre_g_per_100g,
            cooking_richness=req.cooking_richness,
            nutrient_basis=food.nutrient_basis,
        )
        items.append(
            {
                "region_id": idx + 1,
                "detected_label": hint,
                "food_id": food.id,
                "canonical_name": food.canonical_name,
                "portion_tier": tier_est.tier_label,
                "estimated_quantity_g": tier_est.est_g,
                "confidence_low_g": tier_est.low_g,
                "confidence_high_g": tier_est.high_g,
                "confidence": rec_item.confidence,
                "calories": nutr["calories"],
                "protein_g": nutr["protein_g"],
                "carbs_g": nutr["carbs_g"],
                "fat_g": nutr["fat_g"],
                "personalized_from_history": corr is not None,
                "is_demo": outcome.is_demo,
                "provider_name": outcome.provider_name,
            }
        )

    final_status = "ok" if items else "no_food_detected"
    final_guidance = (
        outcome.guidance
        if items
        else "No matching catalog foods detected. Search and add foods manually."
    )
    return _finalize_recognition(
        db,
        user=user,
        req=req,
        status=final_status,
        is_demo=outcome.is_demo,
        provider_name=outcome.provider_name,
        demo_notice=outcome.demo_notice,
        guidance=final_guidance,
        items=items,
        assist_only=assist_only,
    )
