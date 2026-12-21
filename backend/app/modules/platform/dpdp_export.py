"""DPDP Act 2023 portable data export compilation across all user-owned domains."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.core.outbox import record_audit
from app.modules.coach.models import CoachMemory, CoachMessage
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.gamification.models import XpLedger
from app.modules.health.models import HealthMeasurement, HealthTarget, ProgressRecord, UserGoal
from app.modules.identity.models import User, UserConsent, UserProfile
from app.modules.nutrition.models import Meal, Recipe
from app.modules.platform.models import DataExportJob, Subscription
from app.modules.social.models import Follow, Post


def export_user_data(db: Session, user: User) -> dict[str, Any]:
    """Compile comprehensive DPDP portable data export for the authenticated user."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    measurements = db.scalars(
        select(HealthMeasurement).where(HealthMeasurement.user_id == user.id)
    ).all()
    goals = db.scalars(select(UserGoal).where(UserGoal.user_id == user.id)).all()
    targets = db.scalars(select(HealthTarget).where(HealthTarget.user_id == user.id)).all()
    progress = db.scalars(select(ProgressRecord).where(ProgressRecord.user_id == user.id)).all()
    meals = db.scalars(select(Meal).where(Meal.user_id == user.id)).all()
    recipes = db.scalars(select(Recipe).where(Recipe.user_id == user.id)).all()
    workouts = db.scalars(select(WorkoutSession).where(WorkoutSession.user_id == user.id)).all()
    activities = db.scalars(
        select(ActivitySession).where(ActivitySession.user_id == user.id)
    ).all()
    xp_rows = db.scalars(select(XpLedger).where(XpLedger.user_id == user.id)).all()
    coach_memories = db.scalars(select(CoachMemory).where(CoachMemory.user_id == user.id)).all()
    coach_messages = db.scalars(select(CoachMessage).where(CoachMessage.user_id == user.id)).all()
    posts = db.scalars(select(Post).where(Post.user_id == user.id)).all()
    following = db.scalars(select(Follow).where(Follow.follower_id == user.id)).all()
    followers = db.scalars(select(Follow).where(Follow.followee_id == user.id)).all()
    consents = db.scalars(select(UserConsent).where(UserConsent.user_id == user.id)).all()
    sub = db.scalar(select(Subscription).where(Subscription.user_id == user.id))

    bundle: dict[str, Any] = {
        "user": {
            "id": user.id,
            "email": user.email,
            "phone": user.phone,
            "created_at": format_utc_iso(user.created_at),
        },
        "profile": (
            {
                "display_name": profile.display_name,
                "username": profile.username,
                "date_of_birth": str(profile.date_of_birth) if profile.date_of_birth else None,
                "biological_sex": profile.biological_sex,
                "height_cm": profile.height_cm,
                "country": profile.country,
                "location_city": profile.location_city,
                "preferred_language": profile.preferred_language,
                "timezone": profile.timezone,
                "bio": profile.bio,
                "fitness_interests": profile.fitness_interests,
                "highlighted_achievements": profile.highlighted_achievements,
            }
            if profile
            else None
        ),
        "measurements": [
            {
                "id": m.id,
                "weight_kg": m.weight_kg,
                "height_cm": m.height_cm,
                "waist_cm": m.waist_cm,
                "body_fat_pct": m.body_fat_pct,
                "muscle_mass_kg": m.muscle_mass_kg,
                "activity_level": m.activity_level,
                "measurement_source": m.measurement_source,
                "recorded_at": format_utc_iso(m.recorded_at),
            }
            for m in measurements
        ],
        "goals": [
            {
                "id": g.id,
                "primary_objective": g.primary_objective,
                "secondary_objectives": g.secondary_objectives,
                "goal_weight_kg": g.goal_weight_kg,
                "experience_level": g.experience_level,
                "is_active": g.is_active,
                "created_at": format_utc_iso(g.created_at),
            }
            for g in goals
        ],
        "health_targets": [
            {
                "id": t.id,
                "formula_version": t.formula_version,
                "calorie_target_kcal": t.calorie_target_kcal,
                "protein_g": t.protein_g,
                "carbs_g": t.carbs_g,
                "fat_g": t.fat_g,
                "fibre_g": t.fibre_g,
                "hydration_ml": t.hydration_ml,
                "daily_steps_target": t.daily_steps_target,
                "is_active": t.is_active,
                "calculated_at": format_utc_iso(t.calculated_at),
            }
            for t in targets
        ],
        "progress_records": [
            {
                "id": p.id,
                "metric_name": p.metric_name,
                "metric_value": p.metric_value,
                "unit": p.unit,
                "is_estimated": p.is_estimated,
                "recorded_at": format_utc_iso(p.recorded_at),
            }
            for p in progress
        ],
        "meals": [
            {
                "id": m.id,
                "meal_type": m.meal_type,
                "input_method": m.input_method,
                "cooking_richness": m.cooking_richness,
                "total_calories": m.total_calories,
                "total_protein_g": m.total_protein_g,
                "total_carbs_g": m.total_carbs_g,
                "total_fat_g": m.total_fat_g,
                "total_fibre_g": m.total_fibre_g,
                "logged_at": format_utc_iso(m.logged_at),
            }
            for m in meals
        ],
        "recipes": [
            {
                "id": r.id,
                "name": r.name,
                "servings": r.servings,
                "cooking_method": r.cooking_method,
                "nutrition_summary": r.nutrition_summary,
                "updated_at": format_utc_iso(r.updated_at),
            }
            for r in recipes
        ],
        "workouts": [
            {
                "id": w.id,
                "plan_id": w.plan_id,
                "scheduled_date": str(w.scheduled_date),
                "title": w.title,
                "training_style": w.training_style,
                "status": w.status,
                "planned_exercises": w.planned_exercises,
                "started_at": format_utc_iso(w.started_at),
                "completed_at": format_utc_iso(w.completed_at),
            }
            for w in workouts
        ],
        "activity_sessions": [
            {
                "id": a.id,
                "activity_type": a.activity_type,
                "duration_minutes": a.duration_minutes,
                "distance_km": a.distance_km,
                "steps": a.steps,
                "hydration_ml": a.hydration_ml,
                "sensor_supported": a.sensor_supported,
                "recorded_at": format_utc_iso(a.recorded_at),
            }
            for a in activities
        ],
        "xp_ledger": [
            {
                "id": x.id,
                "activity_code": x.activity_code,
                "source_event_key": x.source_event_key,
                "xp_amount": x.xp_amount,
                "evidence_id": x.evidence_id,
                "created_at": format_utc_iso(x.created_at),
            }
            for x in xp_rows
        ],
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
        "measurements_count": len(measurements),
        "meals_count": len(meals),
        "workouts_count": len(workouts),
        "xp_transactions_count": len(xp_rows),
    }

    job = DataExportJob(user_id=user.id, status="completed", export_payload=bundle)
    db.add(job)
    record_audit(
        db,
        actor_user_id=user.id,
        action="DPDP_DATA_EXPORT",
        target_type="user",
        target_id=user.id,
    )
    db.commit()
    return {"export_job_id": job.id, "status": job.status, "data": bundle}
