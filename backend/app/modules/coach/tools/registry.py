"""Typed tool registry, OpenAI/Gemini schema builders, and uniform tool executor."""

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any, Literal

from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.coach.tools.compute_tools import (
    tool_compute_hydration,
    tool_compute_targets,
    tool_progress_plan,
)
from app.modules.coach.tools.propose_safety_tools import propose_target_change
from app.modules.coach.tools.propose_tools import (
    propose_battle,
    propose_plan_change,
    propose_reminder,
)
from app.modules.coach.tools.propose_wellness_tools import (
    escalate_safety,
    propose_meal_log,
    propose_memory,
)
from app.modules.coach.tools.read_tools import (
    tool_estimate_meal,
    tool_get_profile_and_targets,
    tool_get_today_summary,
    tool_get_trends,
    tool_get_workout_plan,
    tool_retrieve_guidelines,
    tool_search_foods,
)
from app.modules.identity.models import User


@dataclass(frozen=True, slots=True)
class ToolSpec:
    """Metadata, JSON schema, classification, and callable handler for one VITA tool."""

    name: str
    mode: Literal["read", "compute", "propose", "safety"]
    description: str
    parameters_schema: dict[str, Any]
    handler: Callable[..., dict[str, Any]]


def _schema(props: dict[str, dict[str, Any]], required: tuple[str, ...] = ()) -> dict[str, Any]:
    out: dict[str, Any] = {"type": "object", "properties": props}
    if required:
        out["required"] = list(required)
    return out


_STR = {"type": "string"}
_INT = {"type": "integer"}
_NUM = {"type": "number"}
_BOOL = {"type": "boolean"}


TOOL_REGISTRY: dict[str, ToolSpec] = {
    "get_profile_and_targets": ToolSpec(
        "get_profile_and_targets", "read",
        "Get user profile preferences, active Aura Plan targets, Conservative Mode flags, and approved memories.",
        _schema({}), tool_get_profile_and_targets,
    ),
    "get_today_summary": ToolSpec(
        "get_today_summary", "read",
        "Get today's local-date nutrition, hydration, workout, readiness, and daily mission schedule.",
        _schema({}), tool_get_today_summary,
    ),
    "get_trends": ToolSpec(
        "get_trends", "read",
        "Get 7-day (or up to 30-day) nutrition, hydration, sleep, and readiness trends.",
        _schema({"days": _INT}), tool_get_trends,
    ),
    "search_foods": ToolSpec(
        "search_foods", "read",
        "Search commercially licensed Indian and global foods respecting Jain/dietary preferences.",
        _schema({"query": _STR, "dietary_filter": _STR, "jain_safe": _BOOL, "fasting_only": _BOOL, "limit": _INT}),
        tool_search_foods,
    ),
    "estimate_meal": ToolSpec(
        "estimate_meal", "read",
        "Estimate calories, protein, carbs, fat, and portion ranges from natural-language meal text.",
        _schema({"text": _STR, "language": _STR}, ("text",)), tool_estimate_meal,
    ),
    "get_workout_plan": ToolSpec(
        "get_workout_plan", "read",
        "Get the active WorkoutPlan, today's WorkoutSession, and upcoming weekly sessions.",
        _schema({}), tool_get_workout_plan,
    ),
    "retrieve_guidelines": ToolSpec(
        "retrieve_guidelines", "read",
        "Retrieve paraphrased, commercially permitted scientific guideline summaries with citations.",
        _schema({"query": _STR, "top_k": _INT, "commercial_only": _BOOL}, ("query",)),
        tool_retrieve_guidelines,
    ),
    "compute_targets": ToolSpec(
        "compute_targets", "compute",
        "Compute deterministic Health Engine v2 nutrition/energy targets without mutating DB.",
        _schema({"primary_objective": _STR, "hot_climate": _BOOL, "exercise_minutes": _INT}),
        tool_compute_targets,
    ),
    "compute_hydration": ToolSpec(
        "compute_hydration", "compute",
        "Compute climate- and exercise-aware hydration targets with <= 800 mL/hr EAH safety guidance.",
        _schema({"hot_climate": _BOOL, "exercise_minutes": _INT, "clinician_limit_ml": _INT}),
        tool_compute_hydration,
    ),
    "progress_plan": ToolSpec(
        "progress_plan", "compute",
        "Evaluate ACSM 2-for-2 double progression and readiness-aware deload recommendations.",
        _schema({}), tool_progress_plan,
    ),
    "propose_plan_change": ToolSpec(
        "propose_plan_change", "propose",
        "Create a pending ActionPreview to generate a workout, adapt to home, reschedule, or take a recovery day.",
        _schema({
            "change_kind": _STR, "training_style": _STR, "weekly_days": _INT,
            "session_minutes": _INT, "session_id": _STR, "schedule_item_id": _STR,
            "action": _STR, "new_time": _STR, "target_date": _STR, "note": _STR,
        }),
        propose_plan_change,
    ),
    "propose_target_change": ToolSpec(
        "propose_target_change", "propose",
        "Create a pending ActionPreview for goal or target updates after validating floors and Conservative Mode.",
        _schema({
            "calorie_target_kcal": _INT, "protein_g": _INT, "carbs_g": _INT, "fat_g": _INT,
            "hydration_ml": _INT, "daily_steps_target": _INT, "primary_objective": _STR,
            "secondary_objectives": {"type": "array", "items": _STR}, "reset_to_recommended": _BOOL,
        }),
        propose_target_change,
    ),
    "propose_reminder": ToolSpec(
        "propose_reminder", "propose",
        "Create a pending ActionPreview for a reminder respecting daily_reminder_cap and quiet hours.",
        _schema({"title": _STR, "scheduled_time": _STR, "category": _STR}, ("title", "scheduled_time")),
        propose_reminder,
    ),
    "propose_battle": ToolSpec(
        "propose_battle", "propose",
        "Create a pending ActionPreview for an opt-in 7-day accountability Battle.",
        _schema({"title": _STR, "category": _STR, "duration_days": _INT}),
        propose_battle,
    ),
    "propose_memory": ToolSpec(
        "propose_memory", "propose",
        "Create a pending ActionPreview for user-approved CoachMemory/diet preference (requires ai_personalization consent).",
        _schema({"memory_key": _STR, "memory_value": _STR, "restriction": _STR}, ("memory_key", "memory_value")),
        propose_memory,
    ),
    "propose_meal_log": ToolSpec(
        "propose_meal_log", "propose",
        "Create a pending ActionPreview to log a meal from structured items or natural-language meal text.",
        _schema({
            "meal_type": _STR, "text": _STR, "cooking_richness": _STR,
            "shared_servings": _NUM, "consumed_fraction": _NUM, "is_fasting_day": _BOOL,
            "items": {"type": "array", "items": {"type": "object"}},
        }),
        propose_meal_log,
    ),
    "escalate_safety": ToolSpec(
        "escalate_safety", "safety",
        "Classify and record a redacted safety escalation with Tele-MANAS / clinical guidance.",
        _schema({"text": _STR, "category": _STR, "severity": _STR, "trigger_code": _STR}, ("text",)),
        escalate_safety,
    ),
}


def get_openai_tool_schemas() -> list[dict[str, Any]]:
    """Export all VITA v2 tools in OpenAI function-calling schema format."""
    return [
        {
            "type": "function",
            "function": {
                "name": spec.name,
                "description": spec.description,
                "parameters": spec.parameters_schema,
            },
        }
        for spec in TOOL_REGISTRY.values()
    ]


def get_gemini_tool_declarations() -> list[dict[str, Any]]:
    """Export all VITA v2 tools in Gemini FunctionDeclaration schema format."""
    return [
        {
            "name": spec.name,
            "description": spec.description,
            "parameters": spec.parameters_schema,
        }
        for spec in TOOL_REGISTRY.values()
    ]


def execute_tool(
    db: Session,
    user: User,
    tool_name: str,
    arguments: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Resolve and invoke a registered deterministic VITA v2 tool with validated arguments."""
    spec = TOOL_REGISTRY.get(tool_name) or TOOL_REGISTRY.get(tool_name.removeprefix("tool_"))
    if spec is None:
        raise VitalAppError(
            status_code=400,
            error_code="unknown_vita_tool",
            title="Unknown VITA Tool",
            detail=f"Unknown tool: {tool_name}",
        )
    allowed_keys = set(spec.parameters_schema.get("properties", {}).keys())
    if spec.mode == "propose":
        allowed_keys |= {"session_id_chat", "idempotency_key"}
    kwargs = {k: v for k, v in dict(arguments or {}).items() if k in allowed_keys}
    return spec.handler(db, user, **kwargs)
