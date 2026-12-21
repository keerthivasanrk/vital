"""Context-aware VITA AI Health Intelligence with memory, local-date grounding, and safe proposals."""

import re
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import new_uuid, user_local_day_bounds
from app.modules.coach.actions import (
    execute_coach_action,
    get_coach_daily_summary,
    record_recommendation_feedback,
)
from app.modules.coach.memories import delete_memory, list_memories, save_memory
from app.modules.coach.models import CoachMessage, CoachSession
from app.modules.coach.recommendations import generate_daily_recommendations
from app.modules.fitness.service import get_today_workout_session
from app.modules.gamification.service import get_gamification_profile
from app.modules.health.service import get_health_overview
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile
from app.modules.nutrition.service import get_daily_nutrition_summary, recommend_meals

__all__ = [
    "delete_memory",
    "execute_coach_action",
    "generate_daily_recommendations",
    "get_coach_daily_summary",
    "handle_coach_message",
    "list_memories",
    "record_recommendation_feedback",
    "save_memory",
]


def handle_coach_message(db: Session, user: User, message: str) -> dict[str, Any]:
    """Respond to user message grounded in local-date nutrition, active workout, and health overview."""
    require_health_consent(db, user.id)
    session = db.scalar(
        select(CoachSession)
        .where(CoachSession.user_id == user.id)
        .order_by(desc(CoachSession.created_at))
    )
    if not session:
        session = CoachSession(user_id=user.id)
        db.add(session)
        db.flush()

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    local_today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    nutr = get_daily_nutrition_summary(db, user)
    overview = get_health_overview(db, user)
    memories = list_memories(db, user)
    today_workout = get_today_workout_session(db, user)

    msg_lower = message.lower()
    grounded = {
        "local_date": str(local_today),
        "remaining_calories": nutr["remaining"]["calories"],
        "remaining_protein_g": nutr["remaining"]["protein_g"],
        "active_goal": (
            overview.get("active_goal", {}).get("primary_objective")
            if overview.get("active_goal")
            else None
        ),
        "today_workout_status": today_workout.status if today_workout else None,
        "today_workout_plan_id": today_workout.plan_id if today_workout else None,
        "memories_count": len(memories),
    }

    pending_action: dict[str, Any] | None = None

    if any(k in msg_lower for k in ("diagnose", "prescribe", "medication", "chest pain", "injury diagnosis")):
        reply = (
            "VITAL is a general wellness companion and cannot diagnose medical conditions or prescribe treatment. "
            "Please consult a qualified healthcare professional for medical symptoms or clinical advice."
        )
    elif any(k in msg_lower for k in ("starve", "500 kcal", "skip all meals", "extreme weight loss")):
        reply = (
            "I cannot recommend extreme calorie restriction or skipping meals. VITAL enforces safe minimum energy floors "
            "and sustainable targets based on your BMR and TDEE."
        )
    elif "no eggs" in msg_lower or "avoid eggs" in msg_lower or "don't want eggs" in msg_lower:
        meal_recs = recommend_meals(db, user)
        egg_free = [s["title"] for s in meal_recs["suggestions"] if "egg" not in s["title"].lower()]
        reply = (
            "I can save your preference to avoid eggs and remember it for future meal suggestions. "
            "Confirm below to update your dietary preferences. Meanwhile, here are suitable egg-free options: "
            + (", ".join(egg_free) if egg_free else "Paneer Bhurji + Rotis, Moong Dal Chilla + Curd")
        )
        pending_action = {
            "action_id": new_uuid(),
            "action_type": "save_diet_preference",
            "title": "Save Dietary Preference: Avoid Eggs",
            "summary": "Adds 'no_eggs' to your dietary restrictions and saves it to VITA Coach memory.",
            "requires_confirmation": True,
            "payload": {
                "restriction": "no_eggs",
                "memory_key": "diet_avoidance_eggs",
                "memory_value": "Avoids eggs",
            },
        }
    elif "no gym" in msg_lower or "don't have access to a gym" in msg_lower or "home workout" in msg_lower:
        reply = (
            "I can switch today's workout to a home-adapted bodyweight session right now. "
            "Confirm below to update your session (you can switch back anytime)."
        )
        if today_workout:
            pending_action = {
                "action_id": new_uuid(),
                "action_type": "switch_workout_home",
                "title": "Switch Today's Workout to Home Adaptation",
                "summary": f"Adapt '{today_workout.title}' to bodyweight / home exercises.",
                "requires_confirmation": True,
                "payload": {"session_id": today_workout.id},
            }
        else:
            pending_action = {
                "action_id": new_uuid(),
                "action_type": "generate_workout",
                "title": "Generate Home Workout Plan",
                "summary": "Create a 4-day home workout plan matched to your goals.",
                "requires_confirmation": True,
                "payload": {"training_style": "home", "weekly_days": 4},
            }
    elif "generate" in msg_lower and "workout" in msg_lower:
        style = (
            "calisthenics"
            if "calisthenics" in msg_lower
            else ("home" if "home" in msg_lower else "gym")
        )
        reply = f"Ready to generate a fresh {style} training plan tailored to your active goal. Confirm below to apply it."
        pending_action = {
            "action_id": new_uuid(),
            "action_type": "generate_workout",
            "title": f"Generate {style.title()} Workout Plan",
            "summary": f"Create a new 4-day {style} programme and schedule today's session.",
            "requires_confirmation": True,
            "payload": {"training_style": style, "weekly_days": 4},
        }
    elif "challenge" in msg_lower or "battle" in msg_lower:
        reply = "I can launch a 7-Day Consistency Battle for you and your chasers. Confirm below to create it."
        pending_action = {
            "action_id": new_uuid(),
            "action_type": "create_challenge",
            "title": "Create 7-Day Consistency Battle",
            "summary": "Start an opt-in 7-day movement & consistency battle.",
            "requires_confirmation": True,
            "payload": {"title": "7-Day VITAL Momentum Battle", "category": "consistency"},
        }
    elif "gain muscle" in msg_lower or "muscle building" in msg_lower:
        reply = "I can update your primary fitness goal to Muscle Building and recalculate your calories & protein deterministically."
        pending_action = {
            "action_id": new_uuid(),
            "action_type": "update_goal",
            "title": "Set Primary Goal: Muscle Building",
            "summary": "Recalculates TDEE + hypertrophy surplus and 1.8 g/kg protein target.",
            "requires_confirmation": True,
            "payload": {"primary_objective": "muscle_building", "secondary_objectives": ["calisthenics"]},
        }
    elif "water" in msg_lower or "hydrat" in msg_lower:
        match = re.search(r"(\d{3,4})\s*ml", msg_lower)
        amt = int(match.group(1)) if match else 250
        reply = f"I can log {amt} ml of hydration for you. Note: for photo-verified Flow status, use the live camera capture."
        pending_action = {
            "action_id": new_uuid(),
            "action_type": "log_hydration",
            "title": f"Log {amt} ml Water (Self-Reported)",
            "summary": f"Adds {amt} ml to today's Flow hydration timeline.",
            "requires_confirmation": True,
            "payload": {"amount_ml": amt},
        }
    elif any(k in msg_lower for k in ("dinner", "eat", "protein", "meal", "food", "hungry", "paneer", "rice")):
        meal_recs = recommend_meals(db, user)
        top_titles = ", ".join(s["title"] for s in meal_recs["suggestions"][:3])
        reply = (
            f"You have approximately {nutr['remaining']['protein_g']} g of protein and "
            f"{nutr['remaining']['calories']} kcal remaining today. Suitable options: {top_titles}."
        )
    elif any(k in msg_lower for k in ("missed", "skip", "late", "reschedule")):
        reply = (
            "Missing one session never ruins your progress. You can reschedule today's workout, "
            "switch to a 20-minute express session, or take a planned recovery day from Today's Missions."
        )
    elif "progress" in msg_lower or "review" in msg_lower:
        gamif = get_gamification_profile(db, user)
        reply = (
            f"Progress snapshot: Level {gamif['level']} ({gamif['title']}, {gamif['total_xp']} XP). "
            f"Today's nutrition: {nutr['consumed']['calories']} / {nutr['targets']['calories']} kcal "
            f"and {nutr['consumed']['protein_g']} / {nutr['targets']['protein_g']} g protein."
        )
    else:
        reply = (
            f"Hey! Today's Fuel: {nutr['consumed']['calories']} / {nutr['targets']['calories']} kcal "
            f"({nutr['remaining']['protein_g']} g protein remaining). Ask me what to eat next, to generate a workout, "
            "adapt to home training, or start a challenge."
        )

    db.add(
        CoachMessage(
            session_id=session.id,
            user_id=user.id,
            role="user",
            content=message,
            grounded_context=grounded,
        )
    )
    db.add(
        CoachMessage(
            session_id=session.id,
            user_id=user.id,
            role="assistant",
            content=reply,
            grounded_context=grounded,
        )
    )
    db.commit()
    return {
        "session_id": session.id,
        "reply": reply,
        "grounded_context": grounded,
        "pending_action": pending_action,
    }
