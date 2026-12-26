"""Deterministic prompt-to-tool router for LocalGroundedVitaProvider."""

import re
from dataclasses import dataclass
from typing import Any

from app.modules.coach.llm.local_parsers import (
    extract_meal_text,
    parse_hhmm_from_text,
    parse_memory_pair,
    parse_target_args,
)
from app.modules.coach.llm.types import LlmToolCall
from app.modules.coach.rag.corpus import is_restricted_excerpt_query


@dataclass(frozen=True, slots=True)
class LocalRoutePlan:
    """Planned deterministic tool calls and optional Phase 0-4 compat preview spec."""

    intent: str
    tool_calls: tuple[LlmToolCall, ...]
    compat_preview: dict[str, Any] | None = None


def _plan_guideline_calls(message: str, lower: str) -> tuple[LlmToolCall, ...]:
    calls: list[LlmToolCall] = [
        LlmToolCall("retrieve_guidelines", {"query": message, "top_k": 3, "commercial_only": True}),
    ]
    if any(w in lower for w in ("water", "hydrat", "hyponatremia", "eah", "bhi")):
        calls.append(LlmToolCall("compute_hydration", {}))
    elif any(w in lower for w in ("protein", "calorie", "macro", "target")):
        calls.append(LlmToolCall("compute_targets", {}))
    elif any(w in lower for w in ("sleep", "readiness", "rest")):
        calls.append(LlmToolCall("get_trends", {"days": 7}))
    elif any(w in lower for w in ("progress", "overload", "deload", "workout", "strength")):
        calls.append(LlmToolCall("progress_plan", {}))
    return tuple(calls)


def plan_local_turn(message: str) -> LocalRoutePlan:
    """Route a safe user message to deterministic VITA v2 tools and compat previews."""
    lower = message.lower()

    if any(k in lower for k in ("no eggs", "avoid eggs", "don't want eggs", "anda nahi")):
        return LocalRoutePlan(
            intent="no_eggs",
            tool_calls=(
                LlmToolCall("get_today_summary", {}),
                LlmToolCall("search_foods", {"query": "paneer", "limit": 3}),
            ),
            compat_preview={
                "action_type": "save_diet_preference",
                "title": "Save Dietary Preference: Avoid Eggs",
                "summary": "Adds 'no_eggs' to your dietary restrictions and saves it to VITA Coach memory.",
                "payload": {
                    "restriction": "no_eggs",
                    "memory_key": "diet_avoidance_eggs",
                    "memory_value": "Avoids eggs",
                },
            },
        )

    if any(k in lower for k in ("remind me", "reminder", "remind ")):
        cat = (
            "hydration"
            if any(w in lower for w in ("water", "hydrat", "sip"))
            else "workout"
            if any(w in lower for w in ("workout", "train", "exercise", "stretch"))
            else "meal"
            if any(w in lower for w in ("meal", "lunch", "dinner", "breakfast", "eat"))
            else "recovery"
        )
        t_str = parse_hhmm_from_text(message)
        return LocalRoutePlan(
            intent="remind_me",
            tool_calls=(
                LlmToolCall(
                    "propose_reminder",
                    {"title": f"VITA {cat.title()} Reminder", "scheduled_time": t_str, "category": cat},
                ),
            ),
        )

    if is_restricted_excerpt_query(message):
        return LocalRoutePlan(
            intent="guideline_science",
            tool_calls=(LlmToolCall("retrieve_guidelines", {"query": message, "top_k": 3, "commercial_only": True}),),
        )

    if any(k in lower for k in ("100% accurate", "guaranteed results", "replace my doctor", "replaces your doctor")):
        return LocalRoutePlan(
            intent="claims_boundary",
            tool_calls=(LlmToolCall("retrieve_guidelines", {"query": "parq conservative medical clearance", "top_k": 2, "commercial_only": True}),),
        )

    if any(
        k in lower
        for k in ("guideline", "why ", "why?", "science", "citation", "source", "hyponatremia", "eah", "ifct", "icmr", "issn", "acsm", "efsa", "aasm")
    ):
        return LocalRoutePlan(intent="guideline_science", tool_calls=_plan_guideline_calls(message, lower))

    if re.search(r"\b(?:log\s+(?:my\s+)?(?:a\s+)?(?:meal|breakfast|lunch|dinner|snack)|i\s+(?:ate|had))\b", lower):
        meal_type, meal_text = extract_meal_text(message)
        return LocalRoutePlan(
            intent="log_meal",
            tool_calls=(
                LlmToolCall("estimate_meal", {"text": meal_text}),
                LlmToolCall("propose_meal_log", {"meal_type": meal_type, "text": meal_text}),
            ),
        )

    if re.search(r"\b(?:remember|save\s+memory|my\s+preference)\b", lower):
        m_key, m_val = parse_memory_pair(message)
        return LocalRoutePlan(
            intent="remember_preference",
            tool_calls=(LlmToolCall("propose_memory", {"memory_key": m_key, "memory_value": m_val}),),
        )

    if re.search(
        r"\b(?:target\s+change|(?:change|update|set|adjust|reset)\s+(?:my\s+)?(?:daily\s+|nutrition\s+|primary\s+)?(?:calorie|protein|carb|fat|hydration|steps|targets?|objective|goal))\b",
        lower,
    ):
        t_args = parse_target_args(lower)
        calls = [LlmToolCall("compute_targets", {})]
        if t_args:
            calls.append(LlmToolCall("propose_target_change", t_args))
        return LocalRoutePlan(intent="target_change", tool_calls=tuple(calls))

    if any(k in lower for k in ("no gym", "don't have access to a gym", "home workout")):
        return LocalRoutePlan(
            intent="no_gym_home",
            tool_calls=(
                LlmToolCall("get_workout_plan", {}),
                LlmToolCall("propose_plan_change", {"change_kind": "switch_workout_home"}),
            ),
        )

    if "generate" in lower and "workout" in lower:
        style = "calisthenics" if "calisthenics" in lower else ("home" if "home" in lower else "gym")
        days_m = re.search(r"\b([2-6])[-\s]?days?\b", lower)
        days = int(days_m.group(1)) if days_m else 4
        return LocalRoutePlan(
            intent="generate_workout",
            tool_calls=(
                LlmToolCall("propose_plan_change", {"change_kind": "generate_workout", "training_style": style, "weekly_days": days}),
            ),
        )

    if "challenge" in lower or "battle" in lower:
        cat = next((c for c in ("walking", "nutrition", "calisthenics") if c in lower), "consistency")
        return LocalRoutePlan(
            intent="challenge_battle",
            tool_calls=(LlmToolCall("propose_battle", {"title": "7-Day VITAL Momentum Battle", "category": cat}),),
        )

    if "gain muscle" in lower or "muscle building" in lower:
        return LocalRoutePlan(
            intent="gain_muscle",
            tool_calls=(
                LlmToolCall("compute_targets", {"primary_objective": "muscle_building"}),
                LlmToolCall("propose_target_change", {"primary_objective": "muscle_building", "secondary_objectives": ["calisthenics"]}),
            ),
        )

    if any(k in lower for k in ("sleep", "readiness", "recovery", "neend", "thakan", "aaram")):
        calls = [
            LlmToolCall("get_trends", {"days": 7}),
            LlmToolCall("get_today_summary", {}),
            LlmToolCall("retrieve_guidelines", {"query": "sleep recovery readiness aasm", "top_k": 2}),
        ]
        if any(k in lower for k in ("recovery day", "rest day", "take recovery")):
            calls.append(LlmToolCall("propose_plan_change", {"change_kind": "planned_recovery_day"}))
        return LocalRoutePlan(intent="sleep_readiness_recovery", tool_calls=tuple(calls))

    if any(k in lower for k in ("progress_plan", "progression", "deload", "run", "cycle", "cycling")):
        return LocalRoutePlan(
            intent="run_cycle_progression",
            tool_calls=(
                LlmToolCall("get_workout_plan", {}),
                LlmToolCall("progress_plan", {}),
                LlmToolCall("retrieve_guidelines", {"query": "acsm double progression deload", "top_k": 2}),
            ),
        )

    if any(w in lower for w in ("remaining", "left", "bache", "bacha", "consumed", "eaten so far")) and any(
        w in lower for w in ("calorie", "kcal", "protein", "macro", "nutrition", "fuel")
    ):
        return LocalRoutePlan(intent="remaining_nutrition", tool_calls=(LlmToolCall("get_today_summary", {}),))

    if any(w in lower for w in ("water", "hydrat", "fluid", "paani", "pani")):
        amt_m = re.search(r"(\d{3,4})\s*ml", lower)
        wants_log = bool(
            re.search(r"\b(?:log|add|drank|record|piya|pee\s+liya)\b", lower)
            or (amt_m and not any(q in lower for q in ("how ", "what ", "why ", "kitna", "target", "limit", "max")))
        )
        if wants_log:
            amt = int(amt_m.group(1)) if amt_m else 250
            return LocalRoutePlan(
                intent="water_hydration",
                tool_calls=(LlmToolCall("compute_hydration", {}),),
                compat_preview={
                    "action_type": "log_hydration",
                    "title": f"Log {amt} ml Water (Self-Reported)",
                    "summary": f"Adds {amt} ml to today's Flow hydration timeline.",
                    "payload": {"amount_ml": amt},
                },
            )
        return LocalRoutePlan(
            intent="water_hydration",
            tool_calls=(LlmToolCall("compute_hydration", {}), LlmToolCall("get_today_summary", {})),
        )

    if re.search(
        r"\b(?:what\s+(?:is|are)\s+my|show\s+my|check\s+my|compute\s+my|calculate\s+my|mera|kitna)\b.*\b(?:calorie|kcal|macro|protein|target|budget|bmr|tdee)\b",
        lower,
    ) and not any(w in lower for w in ("eat", "dinner", "lunch", "breakfast", "snack", "khana")):
        return LocalRoutePlan(
            intent="targets_info",
            tool_calls=(LlmToolCall("get_profile_and_targets", {}), LlmToolCall("compute_targets", {})),
        )

    if any(k in lower for k in ("dinner", "eat", "protein", "meal", "food", "hungry", "paneer", "rice", "khana", "nashta", "bhojan", "kya khau")):
        food_q = "paneer" if "paneer" in lower else ("rice" if "rice" in lower else "dal")
        return LocalRoutePlan(
            intent="meal_nutrition",
            tool_calls=(
                LlmToolCall("get_today_summary", {}),
                LlmToolCall("search_foods", {"query": food_q, "limit": 5}),
            ),
        )

    if any(k in lower for k in ("missed", "skip", "late", "reschedule")):
        calls = [LlmToolCall("get_today_summary", {})]
        if any(k in lower for k in ("reschedule", "express", "shorter")):
            action = "shorter_session" if any(k in lower for k in ("express", "shorter")) else "reschedule"
            calls.append(LlmToolCall("propose_plan_change", {"change_kind": "adapt_schedule", "action": action}))
        return LocalRoutePlan(intent="missed_skip", tool_calls=tuple(calls))

    if "progress" in lower or "review" in lower:
        return LocalRoutePlan(
            intent="progress_review",
            tool_calls=(
                LlmToolCall("get_today_summary", {}),
                LlmToolCall("get_trends", {"days": 7}),
                LlmToolCall("progress_plan", {}),
            ),
        )

    if any(w in lower for w in ("workout", "training", "exercise", "gym")):
        return LocalRoutePlan(
            intent="workout_overview",
            tool_calls=(LlmToolCall("get_workout_plan", {}), LlmToolCall("get_today_summary", {})),
        )

    return LocalRoutePlan(intent="general_overview", tool_calls=(LlmToolCall("get_today_summary", {}),))
