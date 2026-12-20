"""Context-aware VITA AI Health Intelligence with memory and controlled action execution."""

from datetime import timedelta
import re

from fastapi import HTTPException
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import new_uuid, utcnow
from app.modules.coach.models import (
    CoachMemory,
    CoachMessage,
    CoachSession,
    Recommendation,
    RecommendationOutcome,
)
from app.modules.fitness.models import WorkoutSession
from app.modules.fitness.schemas import WorkoutGenerateRequest, WorkoutSessionUpdateRequest
from app.modules.fitness.service import generate_workout_plan, update_workout_session
from app.modules.gamification.service import create_challenge, get_gamification_profile
from app.modules.health.schemas import GoalCreateRequest
from app.modules.health.service import create_or_replace_goal, get_health_overview
from app.modules.identity.models import User, UserPreference
from app.modules.nutrition.service import (
    get_daily_nutrition_summary,
    log_hydration_entry,
    recommend_meals,
)


def list_memories(db: Session, user: User) -> list[dict]:
    rows = db.scalars(
        select(CoachMemory)
        .where(CoachMemory.user_id == user.id)
        .order_by(desc(CoachMemory.created_at))
    ).all()
    return [
        {
            "id": m.id,
            "memory_key": m.memory_key,
            "memory_value": m.memory_value,
            "source": m.source,
            "created_at": m.created_at,
        }
        for m in rows
    ]


def save_memory(
    db: Session, user: User, *, memory_key: str, memory_value: str, source: str = "user_approved"
) -> dict:
    existing = db.scalar(
        select(CoachMemory).where(
            CoachMemory.user_id == user.id, CoachMemory.memory_key == memory_key
        )
    )
    if existing:
        existing.memory_value = memory_value
        row = existing
    else:
        row = CoachMemory(
            user_id=user.id,
            memory_key=memory_key,
            memory_value=memory_value,
            source=source,
        )
        db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "memory_key": row.memory_key,
        "memory_value": row.memory_value,
        "source": row.source,
    }


def delete_memory(db: Session, user: User, memory_id: str) -> None:
    row = db.get(CoachMemory, memory_id)
    if not row or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="Memory item not found")
    db.delete(row)
    db.commit()


def generate_daily_recommendations(db: Session, user: User) -> list[dict]:
    overview = get_health_overview(db, user)
    nutr = get_daily_nutrition_summary(db, user)
    meal_recs = recommend_meals(db, user)
    gamif = get_gamification_profile(db, user)

    rem_protein = nutr["remaining"]["protein_g"]
    rem_kcal = nutr["remaining"]["calories"]

    recs_data = [
        {
            "category": "nutrition",
            "title": "Align remaining protein intake",
            "message": f"You have approximately {rem_protein} g of protein and {rem_kcal} kcal remaining today.",
            "suggested_action": {"meal_options": meal_recs["suggestions"][:2]},
        },
        {
            "category": "progress",
            "title": "Consistency check-in",
            "message": f"You are Level {gamif['level']} ({gamif['title']}) with {gamif['total_xp']} XP.",
            "suggested_action": {"action": "view_daily_schedule"},
        },
    ]

    if overview.get("active_goal"):
        obj = overview["active_goal"]["primary_objective"].replace("_", " ")
        recs_data.append(
            {
                "category": "fitness",
                "title": f"Stay on track for {obj}",
                "message": "Your workout plan can be adapted to home or shorter duration anytime you need.",
                "suggested_action": {"action": "open_today_workout"},
            }
        )

    out = []
    for item in recs_data:
        row = Recommendation(
            user_id=user.id,
            category=item["category"],
            title=item["title"],
            message=item["message"],
            suggested_action=item["suggested_action"],
        )
        db.add(row)
        db.flush()
        out.append(
            {
                "id": row.id,
                "category": row.category,
                "title": row.title,
                "message": row.message,
                "suggested_action": row.suggested_action,
                "status": row.status,
            }
        )
    db.commit()
    return out


def handle_coach_message(db: Session, user: User, message: str) -> dict:
    session = db.scalar(
        select(CoachSession).where(CoachSession.user_id == user.id).order_by(desc(CoachSession.created_at))
    )
    if not session:
        session = CoachSession(user_id=user.id)
        db.add(session)
        db.flush()

    nutr = get_daily_nutrition_summary(db, user)
    overview = get_health_overview(db, user)
    memories = list_memories(db, user)
    today = utcnow().date()
    today_workout = db.scalar(
        select(WorkoutSession).where(
            WorkoutSession.user_id == user.id, WorkoutSession.scheduled_date == today
        )
    )

    msg_lower = message.lower()
    grounded = {
        "remaining_calories": nutr["remaining"]["calories"],
        "remaining_protein_g": nutr["remaining"]["protein_g"],
        "active_goal": overview.get("active_goal", {}).get("primary_objective") if overview.get("active_goal") else None,
        "today_workout_status": today_workout.status if today_workout else None,
        "memories_count": len(memories),
    }

    pending_action: dict | None = None

    # Safety boundary: reject medical diagnosis / clinical prescription / unsafe weight-loss requests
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
        style = "calisthenics" if "calisthenics" in msg_lower else ("home" if "home" in msg_lower else "gym")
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

    db.add(CoachMessage(session_id=session.id, user_id=user.id, role="user", content=message, grounded_context=grounded))
    db.add(CoachMessage(session_id=session.id, user_id=user.id, role="assistant", content=reply, grounded_context=grounded))
    db.commit()
    return {
        "session_id": session.id,
        "reply": reply,
        "grounded_context": grounded,
        "pending_action": pending_action,
    }


def execute_coach_action(
    db: Session, user: User, *, action_type: str, payload: dict
) -> dict:
    if action_type == "switch_workout_home":
        sess_id = payload.get("session_id")
        if not sess_id:
            raise HTTPException(status_code=400, detail="session_id required")
        res = update_workout_session(
            db, user, sess_id, WorkoutSessionUpdateRequest(switch_to_home=True)
        )
        return {"executed": True, "action_type": action_type, "result": res}

    if action_type == "generate_workout":
        res = generate_workout_plan(
            db,
            user,
            WorkoutGenerateRequest(
                training_style=payload.get("training_style", "home"),
                weekly_days=int(payload.get("weekly_days", 4)),
            ),
        )
        return {"executed": True, "action_type": action_type, "result": res}

    if action_type == "create_challenge":
        ch = create_challenge(
            db,
            user,
            title=payload.get("title", "7-Day VITAL Momentum Battle"),
            category=payload.get("category", "consistency"),
        )
        return {"executed": True, "action_type": action_type, "result": {"challenge_id": ch.id, "title": ch.title}}

    if action_type == "update_goal":
        goal = create_or_replace_goal(
            db,
            user,
            GoalCreateRequest(
                primary_objective=payload.get("primary_objective", "muscle_building"),
                secondary_objectives=payload.get("secondary_objectives", []),
            ),
        )
        return {"executed": True, "action_type": action_type, "result": {"goal_id": goal.id, "primary_objective": goal.primary_objective}}

    if action_type == "log_hydration":
        res = log_hydration_entry(db, user, amount_ml=int(payload.get("amount_ml", 250)))
        return {"executed": True, "action_type": action_type, "result": res}

    if action_type == "save_diet_preference":
        restriction = str(payload.get("restriction", "")).strip()
        memory_key = str(payload.get("memory_key", "")).strip()
        memory_value = str(payload.get("memory_value", "")).strip()
        if not restriction and not (memory_key and memory_value):
            raise HTTPException(
                status_code=400, detail="restriction or memory_key/memory_value required"
            )

        prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
        if not prefs:
            prefs = UserPreference(user_id=user.id)
            db.add(prefs)
            db.flush()
        if restriction:
            existing_restrictions = list(prefs.dietary_restrictions or [])
            if restriction not in existing_restrictions:
                prefs.dietary_restrictions = [*existing_restrictions, restriction]

        saved_memory: dict | None = None
        if memory_key and memory_value:
            saved_memory = save_memory(
                db, user, memory_key=memory_key, memory_value=memory_value
            )
        else:
            db.commit()
            db.refresh(prefs)

        return {
            "executed": True,
            "action_type": action_type,
            "result": {
                "dietary_restrictions": list(prefs.dietary_restrictions or []),
                "memory": saved_memory,
            },
        }

    raise HTTPException(status_code=400, detail=f"Unsupported coach action: {action_type}")


def record_recommendation_feedback(
    db: Session, user: User, *, recommendation_id: str, outcome: str, feedback_note: str | None = None
) -> dict:
    rec = db.get(Recommendation, recommendation_id)
    if not rec or rec.user_id != user.id:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    rec.status = outcome
    row = RecommendationOutcome(
        recommendation_id=rec.id,
        user_id=user.id,
        outcome=outcome,
        feedback_note=feedback_note,
    )
    db.add(row)
    db.commit()
    return {"recommendation_id": rec.id, "outcome": outcome}


def get_coach_daily_summary(db: Session, user: User) -> dict:
    overview = get_health_overview(db, user)
    nutr = get_daily_nutrition_summary(db, user)
    gamif = get_gamification_profile(db, user)
    week_ago = utcnow().date() - timedelta(days=7)
    completed_sessions = db.scalars(
        select(WorkoutSession).where(
            WorkoutSession.user_id == user.id,
            WorkoutSession.status == "completed",
            WorkoutSession.scheduled_date >= week_ago,
        )
    ).all()
    return {
        "weekly_workouts_completed": len(completed_sessions),
        "nutrition_today": nutr,
        "gamification": gamif,
        "health_overview": overview,
        "memories": list_memories(db, user),
    }
