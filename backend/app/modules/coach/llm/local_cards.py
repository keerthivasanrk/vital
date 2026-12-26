"""Structured UI rich-card builders for VITA v2 assistant messages."""

from collections.abc import Sequence
from typing import Any


def build_rich_cards(
    *,
    tool_outputs: Sequence[tuple[str, dict[str, Any]]],
    citations: Sequence[dict[str, Any]],
    preview: dict[str, Any] | None,
    meal_suggestions: list[dict[str, Any]],
    no_numbers: bool,
) -> list[dict[str, Any]]:
    """Construct typed rich_cards (MealCard, WorkoutCard, ChartCard, PlanDiffCard, ReminderCard, BattleCard, SourceCard)."""
    cards: list[dict[str, Any]] = []
    by_tool = {name: out for name, out in tool_outputs}

    if meal_suggestions or "estimate_meal" in by_tool or "search_foods" in by_tool:
        est = by_tool.get("estimate_meal")
        parsed = est.get("parsed_items", []) if est else []
        if no_numbers:
            parsed = [
                {"canonical_name": it.get("canonical_name"), "matched": it.get("matched")}
                for it in parsed
            ]
        cards.append(
            {
                "card_type": "MealCard",
                "title": "Meal Suggestions" if meal_suggestions else "Meal Estimate",
                "no_numbers_mode": no_numbers,
                "suggestions": [
                    {
                        "title": s["title"],
                        **({} if no_numbers else {"protein_g": s["protein_g"], "calories": s["calories"]}),
                    }
                    for s in meal_suggestions[:3]
                ],
                "parsed_items": parsed,
            }
        )

    if "get_workout_plan" in by_tool or "progress_plan" in by_tool:
        wo = by_tool.get("get_workout_plan", {})
        prog = by_tool.get("progress_plan", {})
        today_s = wo.get("today_session") or {}
        cards.append(
            {
                "card_type": "WorkoutCard",
                "title": today_s.get("title") or prog.get("session_title") or "Training & Progression",
                "training_style": today_s.get("training_style"),
                "status": today_s.get("status"),
                "suggest_deload": prog.get("suggest_deload", False),
                "progression_recommendations": prog.get("progression_recommendations", [])[:4],
            }
        )

    if "get_trends" in by_tool or "compute_hydration" in by_tool or "compute_targets" in by_tool:
        trends = by_tool.get("get_trends")
        hyd = by_tool.get("compute_hydration")
        cards.append(
            {
                "card_type": "ChartCard",
                "title": "Hydration & Wellness Trends" if trends else "Deterministic Target Breakdown",
                "chart_kind": "wellness_trends" if trends else "hydration_target",
                "no_numbers_mode": no_numbers,
                "summary": (
                    {
                        "sleep_avg_hours": (trends.get("sleep_summary") or {}).get("avg_duration_hours"),
                        "readiness": trends.get("readiness_latest"),
                    }
                    if trends
                    else {"hourly_cap_ml": hyd.get("hourly_clearance_cap_ml") if hyd else None}
                ),
            }
        )

    if preview is not None:
        atype = preview["action_type"]
        if atype == "schedule_reminder":
            cards.append(
                {
                    "card_type": "ReminderCard",
                    "preview_id": preview["id"],
                    "title": preview["title"],
                    "scheduled_time": preview["payload"].get("scheduled_time"),
                    "category": preview["payload"].get("category"),
                    "status": preview["status"],
                }
            )
        elif atype == "create_challenge":
            cards.append(
                {
                    "card_type": "BattleCard",
                    "preview_id": preview["id"],
                    "title": preview["title"],
                    "category": preview["payload"].get("category"),
                    "duration_days": preview["payload"].get("duration_days", 7),
                    "status": preview["status"],
                }
            )
        else:
            cards.append(
                {
                    "card_type": "PlanDiffCard",
                    "preview_id": preview["id"],
                    "action_type": atype,
                    "title": preview["title"],
                    "summary": preview["summary"],
                    "status": preview["status"],
                }
            )

    if citations:
        cards.append(
            {
                "card_type": "SourceCard",
                "title": "Scientific Guidelines",
                "citations": [
                    {
                        "source_id": c["source_id"],
                        "title": c["title"],
                        "section": c["section"],
                        "year": c["year"],
                        "url": c["url"],
                    }
                    for c in citations
                ],
            }
        )
    return cards
