"""Coach, social, nutrition extras, consent, and subscription sections for DPDP data export."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import format_utc_iso
from app.modules.coach.models import CoachMemory, CoachMessage
from app.modules.health.models import UserHealthScreening
from app.modules.identity.models import UserConsent
from app.modules.nutrition.models import (
    Food,
    FoodErrorReport,
    MealPlan,
    NutritionChallengeLog,
    SupplementAndFastingLog,
    UserUtensilPreset,
)
from app.modules.platform.dpdp_export_fitness import build_fitness_recovery_export_sections
from app.modules.platform.models import Subscription
from app.modules.social.models import Follow, Post


def _build_nutrition_extra_sections(db: Session, user_id: str) -> dict[str, Any]:
    utensils = db.scalars(
        select(UserUtensilPreset).where(UserUtensilPreset.user_id == user_id)
    ).all()
    reports = db.scalars(
        select(FoodErrorReport).where(FoodErrorReport.reporter_user_id == user_id)
    ).all()
    plans = db.scalars(
        select(MealPlan)
        .options(selectinload(MealPlan.items))
        .where(MealPlan.user_id == user_id)
    ).all()
    challenges = db.scalars(
        select(NutritionChallengeLog).where(NutritionChallengeLog.user_id == user_id)
    ).all()
    supp_fast = db.scalars(
        select(SupplementAndFastingLog).where(SupplementAndFastingLog.user_id == user_id)
    ).all()
    custom_foods = db.scalars(
        select(Food)
        .options(selectinload(Food.nutrients))
        .where(Food.created_by_user_id == user_id)
    ).all()

    return {
        "utensil_presets": [
            {
                "id": u.id,
                "utensil_key": u.utensil_key,
                "label": u.label,
                "volume_ml": u.volume_ml,
                "is_default": u.is_default,
                "updated_at": format_utc_iso(u.updated_at),
            }
            for u in utensils
        ],
        "food_error_reports": [
            {
                "id": r.id,
                "food_id": r.food_id,
                "issue_type": r.issue_type,
                "description": r.description,
                "suggested_correction": r.suggested_correction,
                "status": r.status,
                "resolution_note": r.resolution_note,
                "created_at": format_utc_iso(r.created_at),
            }
            for r in reports
        ],
        "meal_plans": [
            {
                "id": mp.id,
                "week_start_date": str(mp.week_start_date),
                "dietary_pattern": mp.dietary_pattern,
                "budget_inr_per_day": mp.budget_inr_per_day,
                "max_prep_minutes": mp.max_prep_minutes,
                "preferences": mp.preferences,
                "created_at": format_utc_iso(mp.created_at),
                "items": [
                    {
                        "id": it.id,
                        "day_index": it.day_index,
                        "slot": it.slot,
                        "title": it.title,
                        "food_id": it.food_id,
                        "recipe_id": it.recipe_id,
                        "calories": it.calories,
                        "protein_g": it.protein_g,
                        "carbs_g": it.carbs_g,
                        "fat_g": it.fat_g,
                        "prep_minutes": it.prep_minutes,
                        "estimated_cost_inr": it.estimated_cost_inr,
                        "swapped_from": it.swapped_from,
                    }
                    for it in mp.items
                ],
            }
            for mp in plans
        ],
        "nutrition_challenge_logs": [
            {
                "id": ch.id,
                "challenge_code": ch.challenge_code,
                "log_date": str(ch.log_date),
                "completed": ch.completed,
                "note": ch.note,
                "created_at": format_utc_iso(ch.created_at),
            }
            for ch in challenges
        ],
        "supplement_and_fasting_logs": [
            {
                "id": sf.id,
                "entry_kind": sf.entry_kind,
                "name": sf.name,
                "dose_value": sf.dose_value,
                "dose_unit": sf.dose_unit,
                "nutrients_json": sf.nutrients_json,
                "tul_warning": sf.tul_warning,
                "logged_at": format_utc_iso(sf.logged_at),
            }
            for sf in supp_fast
        ],
        "custom_foods": [
            {
                "id": f.id,
                "canonical_name": f.canonical_name,
                "category": f.category,
                "nutrient_basis": f.nutrient_basis,
                "dietary_tags": f.dietary_tags,
                "allergens": f.allergens,
                "moderation_status": f.moderation_status,
                "verified": f.verified,
                "calories_per_100g": f.nutrients.calories_per_100g if f.nutrients else None,
            }
            for f in custom_foods
        ],
    }


def build_secondary_export_sections(db: Session, user_id: str) -> dict[str, Any]:
    """Serialize screening, coach, social, nutrition extras, consent, and subscription sections."""
    screening = db.scalar(
        select(UserHealthScreening).where(UserHealthScreening.user_id == user_id)
    )
    coach_memories = db.scalars(
        select(CoachMemory).where(CoachMemory.user_id == user_id)
    ).all()
    coach_messages = db.scalars(
        select(CoachMessage).where(CoachMessage.user_id == user_id)
    ).all()
    posts = db.scalars(select(Post).where(Post.user_id == user_id)).all()
    following = db.scalars(select(Follow).where(Follow.follower_id == user_id)).all()
    followers = db.scalars(select(Follow).where(Follow.followee_id == user_id)).all()
    consents = db.scalars(select(UserConsent).where(UserConsent.user_id == user_id)).all()
    sub = db.scalar(select(Subscription).where(Subscription.user_id == user_id))

    return {
        "health_screening": (
            {
                "parq_responses": screening.parq_responses,
                "parq_flagged": screening.parq_flagged,
                "conditions": screening.conditions,
                "medications": screening.medications,
                "pregnancy_or_breastfeeding": screening.pregnancy_or_breastfeeding,
                "injuries": screening.injuries,
                "ed_safeguard_flag": screening.ed_safeguard_flag,
                "conservative_mode": screening.conservative_mode,
                "conservative_reasons": screening.conservative_reasons,
                "updated_at": format_utc_iso(screening.updated_at),
            }
            if screening
            else None
        ),
        "coach_memories": [
            {
                "id": cm.id,
                "memory_key": cm.memory_key,
                "memory_value": cm.memory_value,
                "source": cm.source,
                "created_at": format_utc_iso(cm.created_at),
            }
            for cm in coach_memories
        ],
        "coach_messages": [
            {
                "id": msg.id,
                "role": msg.role,
                "content": msg.content,
                "created_at": format_utc_iso(msg.created_at),
            }
            for msg in coach_messages
        ],
        "social_posts": [
            {
                "id": p.id,
                "post_type": p.post_type,
                "caption": p.caption,
                "visibility": p.visibility,
                "created_at": format_utc_iso(p.created_at),
            }
            for p in posts
        ],
        "social_follows": {
            "following_user_ids": [f.followee_id for f in following],
            "follower_user_ids": [f.follower_id for f in followers],
        },
        "consents": [
            {
                "consent_type": c.consent_type,
                "policy_version": c.policy_version,
                "granted": c.granted,
                "granted_at": format_utc_iso(c.granted_at),
                "revoked_at": format_utc_iso(c.revoked_at),
            }
            for c in consents
        ],
        "subscription": (
            {
                "plan_code": sub.plan_code,
                "provider": sub.provider,
                "status": sub.status,
                "price_inr": sub.price_inr,
                "current_period_end": format_utc_iso(sub.current_period_end),
            }
            if sub
            else None
        ),
        **_build_nutrition_extra_sections(db, user_id),
        **build_fitness_recovery_export_sections(db, user_id),
    }
