"""Truthful food recognition service matching provider output to licensed foods and user corrections."""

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
from app.modules.nutrition.calculator import (
    compute_ingredient_nutrition,
    estimate_bowl_weight,
    estimate_portion_with_range,
)
from app.modules.nutrition.catalog import search_foods, seed_food_catalog
from app.modules.nutrition.evidence_validation import validate_nutrition_evidence
from app.modules.nutrition.models import Food, UserFoodCorrection
from app.modules.nutrition.schemas import FoodRecognitionRequest
from app.modules.verification.image_checks import guidance_for_quality_failure
from app.modules.verification.providers import (
    DEMO_NOTICE_TEXT,
    RecognitionContext,
    get_food_recognition_provider,
)


def recognize_food_candidates(
    db: Session, user: User, req: FoodRecognitionRequest
) -> dict[str, Any]:
    """Run provider-backed food recognition on verified evidence and/or hints without faking meals."""
    require_health_consent(db, user.id)
    seed_food_catalog(db)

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
            emit_event(
                db,
                event_type="MEAL_RECOGNISED",
                aggregate_type="food_recognition",
                aggregate_id=req.evidence_id,
                payload={"user_id": user.id, "candidate_count": 0, "status": "no_food_detected"},
            )
            db.commit()
            return {
                "evidence_id": req.evidence_id,
                "status": "no_food_detected",
                "is_demo": ev.is_demo,
                "provider_name": ev.provider_name or "verification",
                "demo_notice": DEMO_NOTICE_TEXT if ev.is_demo else None,
                "guidance": guidance,
                "cooking_richness": req.cooking_richness,
                "items": [],
                "candidates": [],
                "requires_user_confirmation": True,
            }

        image_bytes = storage.read_bytes(bucket=ev.storage_bucket, key=ev.storage_key)
        ctx["quality_ok"] = True
        ctx["quality_score"] = float(qm.get("quality_score", 0.7))

    provider = get_food_recognition_provider(db, get_settings())
    outcome = provider.recognize(image_bytes, req.detected_hints, ctx)

    if outcome.status == "no_food_detected" or not outcome.items:
        emit_event(
            db,
            event_type="MEAL_RECOGNISED",
            aggregate_type="food_recognition",
            aggregate_id=req.evidence_id or user.id,
            payload={"user_id": user.id, "candidate_count": 0, "status": "no_food_detected"},
        )
        db.commit()
        return {
            "evidence_id": req.evidence_id,
            "status": "no_food_detected",
            "is_demo": outcome.is_demo,
            "provider_name": outcome.provider_name,
            "demo_notice": outcome.demo_notice,
            "guidance": outcome.guidance,
            "cooking_richness": req.cooking_richness,
            "items": [],
            "candidates": [],
            "requires_user_confirmation": True,
        }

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
            matches = search_foods(db, hint, limit=1)
            food = db.get(Food, matches[0]["id"]) if matches else None

        if not food or not food.nutrients:
            continue

        if corr:
            qty = float(corr.preferred_portion_g)
            portion_range = estimate_portion_with_range(
                estimated_g=qty,
                method=req.bowl_mode,
                confidence=rec_item.confidence,
                personalized=True,
            )
        elif req.bowl_mode != "basic" or req.utensil_preset != "medium_bowl":
            bowl_est = estimate_bowl_weight(
                mode=req.bowl_mode,
                density_g_per_ml=food.density_g_per_ml,
                utensil_preset=req.utensil_preset,
            )
            qty = bowl_est.estimated_weight_g
            portion_range = estimate_portion_with_range(
                estimated_g=qty,
                method=req.bowl_mode,
                confidence=rec_item.confidence,
                personalized=False,
            )
        else:
            qty = float(food.default_serving_g)
            portion_range = estimate_portion_with_range(
                estimated_g=qty,
                method="catalog_default",
                confidence=rec_item.confidence,
                personalized=False,
            )

        nutr = compute_ingredient_nutrition(
            weight_g=portion_range.estimated_g,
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
                "estimated_quantity_g": portion_range.estimated_g,
                "confidence_low_g": portion_range.confidence_low_g,
                "confidence_high_g": portion_range.confidence_high_g,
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
    emit_event(
        db,
        event_type="MEAL_RECOGNISED",
        aggregate_type="food_recognition",
        aggregate_id=req.evidence_id or user.id,
        payload={"user_id": user.id, "candidate_count": len(items), "status": final_status},
    )
    db.commit()
    return {
        "evidence_id": req.evidence_id,
        "status": final_status,
        "is_demo": outcome.is_demo,
        "provider_name": outcome.provider_name,
        "demo_notice": outcome.demo_notice,
        "guidance": final_guidance,
        "cooking_richness": req.cooking_richness,
        "items": items,
        "candidates": items,
        "requires_user_confirmation": True,
    }
