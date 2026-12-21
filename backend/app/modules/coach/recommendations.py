"""Daily personalized recommendation generation for VITA Coach."""

from typing import Any

from sqlalchemy.orm import Session

from app.modules.coach.models import Recommendation
from app.modules.gamification.service import get_gamification_profile
from app.modules.health.service import get_health_overview
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.nutrition.service import get_daily_nutrition_summary, recommend_meals


def generate_daily_recommendations(db: Session, user: User) -> list[dict[str, Any]]:
    """Generate personalized daily nutrition, progress, and workout recommendations."""
    require_health_consent(db, user.id)
    overview = get_health_overview(db, user)
    nutr = get_daily_nutrition_summary(db, user)
    meal_recs = recommend_meals(db, user)
    gamif = get_gamification_profile(db, user)

    rem_protein = nutr["remaining"]["protein_g"]
    rem_kcal = nutr["remaining"]["calories"]

    recs_data: list[dict[str, Any]] = [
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

    out: list[dict[str, Any]] = []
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
