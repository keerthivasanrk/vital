"""Tone/language framing and deterministic grounded reply synthesis for VITA v2."""

from collections.abc import Sequence
from typing import Any

from sqlalchemy.orm import Session

from app.modules.coach.llm.local_cards import build_rich_cards
from app.modules.coach.rag.corpus import is_restricted_excerpt_query
from app.modules.gamification.service import get_gamification_profile
from app.modules.identity.models import User
from app.modules.nutrition.service import recommend_meals

__all__ = ["apply_tone_and_language", "build_rich_cards", "format_grounded_reply"]


def apply_tone_and_language(text: str, *, tone: str, language: str) -> str:
    """Wrap deterministic prose cleanly with user vita_tone and vita_language framing."""
    clean = text.strip()
    match tone:
        case "coach" | "direct":
            toned = f"Coach Brief: {clean}"
        case "hype":
            toned = f"Let's build momentum! {clean}"
        case "minimalist" | "quiet":
            toned = clean.split(". ")[0].rstrip(".") + "." if ". " in clean else clean
        case _:
            toned = clean

    match language:
        case "hi":
            return f"नमस्ते! {toned}"
        case "ta":
            return f"வணக்கம்! {toned}"
        case _:
            return toned


def format_grounded_reply(
    db: Session,
    user: User,
    *,
    intent: str,
    raw_message: str,
    tool_outputs: Sequence[tuple[str, dict[str, Any]]],
    citations: Sequence[dict[str, Any]],
    preview: dict[str, Any] | None,
    no_numbers: bool,
    tone: str,
    language: str,
) -> tuple[str, list[dict[str, Any]]]:
    """Synthesize deterministic prose from executed tool results and tone/language prefs."""
    by_tool = {name: out for name, out in tool_outputs}
    today = by_tool.get("get_today_summary", {})
    nutr = today.get("nutrition") or {}
    rem = nutr.get("remaining") or {}
    cons = nutr.get("consumed") or {}
    tgts = nutr.get("targets") or {}
    meal_suggestions: list[dict[str, Any]] = []

    refused_tool = next((out for _, out in tool_outputs if out.get("refused")), None)
    if refused_tool is not None:
        text = str(refused_tool.get("detail") or "That change cannot be applied safely.")
        return apply_tone_and_language(text, tone=tone, language=language), meal_suggestions

    if intent == "no_eggs":
        meal_recs = recommend_meals(db, user)
        meal_suggestions = [s for s in meal_recs["suggestions"] if "egg" not in s["title"].lower()]
        names = ", ".join(s["title"] for s in meal_suggestions) or "Paneer Bhurji + Rotis, Moong Dal Chilla + Curd"
        text = (
            "I can save your preference to avoid eggs and remember it for future meal suggestions. "
            f"Confirm below to update your dietary preferences. Meanwhile, here are suitable egg-free options: {names}."
        )
    elif intent in {"no_gym_home", "generate_workout"} and preview is not None:
        if preview["action_type"] == "switch_workout_home":
            text = "I can switch today's workout to a home-adapted bodyweight session right now. Confirm below to update your session."
        else:
            style = str(preview["payload"].get("training_style", "home"))
            text = f"Ready to generate a fresh {style} training plan tailored to your active goal. Confirm below to apply it."
    elif intent == "challenge_battle" and preview is not None:
        text = "I can launch a 7-Day Consistency Battle for you and your chasers. Confirm below to create it."
    elif intent == "gain_muscle" and preview is not None:
        text = "I can update your primary fitness goal to Muscle Building and recalculate your calories & protein deterministically."
    elif intent == "water_hydration":
        if preview is not None:
            amt = int(preview["payload"].get("amount_ml", 250))
            text = f"I can log {amt} ml of hydration for you. Note: for photo-verified Flow status, use the live camera capture."
        else:
            hyd = by_tool.get("compute_hydration", {})
            today_h = today.get("hydration") or {}
            if no_numbers:
                text = "Sip water steadily across the day in response to thirst and warm weather, keeping hourly sips moderate."
            else:
                tgt_ml = int(hyd.get("target_ml") or today_h.get("target_ml") or 2500)
                logged_ml = int(today_h.get("logged_ml", 0))
                rem_ml = int(today_h.get("remaining_ml", max(0, tgt_ml - logged_ml)))
                cap_ml = int(hyd.get("hourly_clearance_cap_ml", 800))
                text = f"Your daily hydration target is {tgt_ml} mL ({logged_ml} mL logged, {rem_ml} mL remaining today). Keep hourly intake under {cap_ml} mL/hr."
    elif intent == "remaining_nutrition":
        if no_numbers:
            text = "Your numeric Fuel budget stays hidden in No-Numbers Mode—focus on balanced, nourishing meals today."
        else:
            text = (
                f"Today's Fuel: {cons.get('calories', 0)} / {tgts.get('calories', 2000)} kcal consumed "
                f"({rem.get('calories', 0)} kcal remaining) and {cons.get('protein_g', 0)} / {tgts.get('protein_g', 120)} g protein "
                f"({rem.get('protein_g', 0)} g remaining)."
            )
    elif intent == "targets_info":
        comp = by_tool.get("compute_targets", {})
        ct = comp.get("targets") or by_tool.get("get_profile_and_targets", {}).get("active_target") or {}
        if no_numbers or not ct:
            text = "Your Aura Plan prioritizes balanced nourishment, regular protein, and sustainable energy without tracking numbers."
        else:
            text = (
                f"Your deterministic daily targets are {round(ct.get('calorie_target_kcal', 2000))} kcal, "
                f"{round(ct.get('protein_g', 120))} g protein, {round(ct.get('carbs_g', 200))} g carbs, "
                f"{round(ct.get('fat_g', 60))} g fat, and {round(ct.get('hydration_ml', 2500))} mL hydration."
            )
    elif intent == "workout_overview":
        wo = by_tool.get("get_workout_plan", {}).get("today_session") or {}
        if wo:
            text = f"Today's planned session is {wo.get('title')} ({wo.get('training_style')}, status: {wo.get('status')})."
        else:
            text = "You do not have an active workout session scheduled today—ask me to generate a gym, home, or calisthenics plan!"
    elif intent == "claims_boundary":
        text = "VITAL shares general wellness estimates only and cannot diagnose, cure, or replace a qualified clinician."
    elif intent == "meal_nutrition":
        meal_recs = recommend_meals(db, user)
        meal_suggestions = meal_recs["suggestions"]
        titles = ", ".join(s["title"] for s in meal_suggestions[:3])
        if no_numbers:
            text = f"Here are balanced protein-rich options aligned with your preferences: {titles}."
        else:
            text = (
                f"You have approximately {rem.get('protein_g', 0)} g of protein and "
                f"{rem.get('calories', 0)} kcal remaining today. Suitable options: {titles}."
            )
    elif intent == "missed_skip":
        text = (
            "Missing one session never ruins your progress. You can reschedule today's workout, "
            "switch to a 20-minute express session, or take a planned recovery day from Today's Missions."
        )
    elif intent == "progress_review":
        gamif = get_gamification_profile(db, user)
        if no_numbers:
            text = f"Progress snapshot: Level {gamif['level']} ({gamif['title']}). Your steady daily rhythm counts."
        else:
            text = (
                f"Progress snapshot: Level {gamif['level']} ({gamif['title']}, {gamif['total_xp']} XP). "
                f"Today's nutrition: {cons.get('calories', 0)} / {tgts.get('calories', 2000)} kcal "
                f"and {cons.get('protein_g', 0)} / {tgts.get('protein_g', 120)} g protein."
            )
    elif intent == "remember_preference" and preview is not None:
        text = f"VITA remembers nothing until confirmed. Confirm below to save: {preview['payload'].get('memory_value')}."
    elif intent == "log_meal":
        prop = by_tool.get("propose_meal_log", {})
        if prop.get("needs_clarification"):
            text = "Please clarify the dish names and portion sizes (e.g., 2 rotis and 1 katori dal) so I can prepare a meal preview."
        elif preview is not None:
            text = f"I prepared a meal log preview ({preview['title']}). Confirm below to save it to Fuel."
        else:
            text = "Meal details parsed—confirm to log."
    elif intent in {"target_change", "remind_me"} and preview is not None:
        text = f"Preview ready: {preview['title']}. {preview['summary']} Confirm below to apply (1-tap Undo available)."
    elif intent == "sleep_readiness_recovery":
        trends = by_tool.get("get_trends", {})
        r = trends.get("readiness_latest")
        s_avg = (trends.get("sleep_summary") or {}).get("avg_duration_hours")
        r_note = f"Latest readiness: {r['band']} ({r['score']}/100). " if r and not no_numbers else ""
        s_note = f"Average sleep: {s_avg}h (AASM recommends 7-9h). " if s_avg and not no_numbers else ""
        p_note = "Confirm below if you want to activate a Planned Recovery Day." if preview else ""
        text = f"{r_note}{s_note}Rest and planned recovery support long-term consistency. {p_note}".strip()
    elif intent == "run_cycle_progression":
        prog = by_tool.get("progress_plan", {})
        recs = prog.get("progression_recommendations", [])
        if prog.get("suggest_deload"):
            text = "Your readiness suggests a gentle deload or lighter movement today to preserve recovery."
        elif recs:
            text = f"ACSM 2-for-2 progression review ready across {len(recs)} exercise(s); steady form comes first."
        else:
            text = "Log two sessions with clean target reps to unlock deterministic ACSM 2-for-2 progression cues."
    elif intent == "guideline_science":
        if is_restricted_excerpt_query(raw_message) or not citations:
            text = "I cannot reproduce copyrighted textbook excerpts or restricted datasets like IFCT_2017; I share paraphrased open wellness guidelines instead."
        elif no_numbers:
            top = citations[0]
            text = f"Guideline summary ({top['title']}, {top['year']}): VITAL uses peer-reviewed evidence focused on sustainable habits without numeric calorie or weight pressure."
        else:
            top = citations[0]
            summary = str(top["summary_text"])
            if "kcal" in summary.lower() and any(w in summary.lower() for w in ("500 kcal", "deficit")):
                text = f"Guideline ({top['title']}, {top['year']} — {top['section']}): sustainable targets respect adult safety floors and block deficits when conservative safeguards apply."
            else:
                text = f"{summary} (Source: {top['title']}, {top['year']})."
    else:
        if no_numbers:
            text = "Hey! Ask me what to eat next, to generate a workout, adapt to home training, or review sleep and recovery."
        else:
            text = (
                f"Hey! Today's Fuel: {cons.get('calories', 0)} / {tgts.get('calories', 2000)} kcal "
                f"({rem.get('protein_g', 0)} g protein remaining). Ask me what to eat next, to generate a workout, "
                "adapt to home training, or start a challenge."
            )

    return apply_tone_and_language(text, tone=tone, language=language), meal_suggestions
