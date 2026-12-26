"""Typed deterministic read, compute, propose, and safety tools for VITA v2."""

from app.modules.coach.tools.compute_tools import (
    tool_compute_hydration,
    tool_compute_targets,
    tool_progress_plan,
)
from app.modules.coach.tools.propose_tools import (
    escalate_safety,
    propose_battle,
    propose_meal_log,
    propose_memory,
    propose_plan_change,
    propose_reminder,
    propose_target_change,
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
from app.modules.coach.tools.registry import (
    TOOL_REGISTRY,
    ToolSpec,
    execute_tool,
    get_gemini_tool_declarations,
    get_openai_tool_schemas,
)

__all__ = [
    "TOOL_REGISTRY",
    "ToolSpec",
    "escalate_safety",
    "execute_tool",
    "get_gemini_tool_declarations",
    "get_openai_tool_schemas",
    "propose_battle",
    "propose_meal_log",
    "propose_memory",
    "propose_plan_change",
    "propose_reminder",
    "propose_target_change",
    "tool_compute_hydration",
    "tool_compute_targets",
    "tool_estimate_meal",
    "tool_get_profile_and_targets",
    "tool_get_today_summary",
    "tool_get_trends",
    "tool_get_workout_plan",
    "tool_progress_plan",
    "tool_retrieve_guidelines",
    "tool_search_foods",
]
