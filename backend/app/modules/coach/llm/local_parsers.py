"""Natural-language argument parsers for VITA deterministic local routing."""

import re
from typing import Any


def parse_hhmm_from_text(msg: str) -> str:
    """Extract a 24h HH:MM timestamp from 24h or 12h am/pm phrasing."""
    m24 = re.search(r"\b([01]?\d|2[0-3]):([0-5]\d)\b", msg)
    if m24:
        return f"{int(m24.group(1)):02d}:{int(m24.group(2)):02d}"
    m12 = re.search(r"\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b", msg, re.I)
    if m12:
        hr = int(m12.group(1))
        mn = int(m12.group(2) or 0)
        ampm = m12.group(3).lower()
        if ampm == "pm" and hr != 12:
            hr += 12
        elif ampm == "am" and hr == 12:
            hr = 0
        return f"{hr:02d}:{mn:02d}"
    return "15:00"


def parse_target_args(msg_lower: str) -> dict[str, Any]:
    """Extract calorie, macro, hydration, steps, or reset target arguments."""
    if "reset" in msg_lower:
        return {"reset_to_recommended": True}
    args: dict[str, Any] = {}
    if any(w in msg_lower for w in ("weight_loss", "weight loss", "fat loss", "lose weight")):
        args["primary_objective"] = "weight_loss"
    elif any(w in msg_lower for w in ("muscle_building", "muscle building", "gain muscle", "hypertrophy")):
        args["primary_objective"] = "muscle_building"
    kcal_m = re.search(r"\b(\d{3,4})\s*(?:kcal|calories|cal)\b", msg_lower)
    if kcal_m:
        args["calorie_target_kcal"] = int(kcal_m.group(1))
    prot_m = re.search(
        r"(?:protein(?:\s+target)?(?:\s+to|\s*[:=])?\s*(\d{2,3})\s*g?|\b(\d{2,3})\s*g\s*(?:of\s+)?protein\b)",
        msg_lower,
    )
    if prot_m:
        args["protein_g"] = int(prot_m.group(1) or prot_m.group(2))
    hyd_m = re.search(
        r"hydration(?:\s+target)?(?:\s+to|\s*[:=])?\s*(\d{3,4})\s*(?:ml)?", msg_lower
    )
    if hyd_m:
        args["hydration_ml"] = int(hyd_m.group(1))
    steps_m = re.search(r"steps(?:\s+target)?(?:\s+to|\s*[:=])?\s*(\d{3,5})", msg_lower)
    if steps_m:
        args["daily_steps_target"] = int(steps_m.group(1))
    return args


def parse_memory_pair(raw_msg: str) -> tuple[str, str]:
    """Extract a normalized (memory_key, memory_value) pair from a remember prompt."""
    cleaned = re.sub(
        r"(?i)^.*?\b(?:remember(?:\s+that|\s+my\s+preference)?|save\s+memory)\s*[:,-]?\s*",
        "",
        raw_msg.strip(),
    ).strip()
    val = cleaned or raw_msg.strip()
    slug = re.sub(r"[^a-z0-9]+", "_", val.lower()).strip("_")[:48] or "user_preference"
    return f"pref_{slug}", val[:280]


def extract_meal_text(raw_msg: str) -> tuple[str, str]:
    """Extract meal_type slot and dish phrase from a log-meal prompt."""
    lower = raw_msg.lower()
    meal_type = next(
        (slot for slot in ("breakfast", "lunch", "snack", "dinner") if slot in lower),
        "lunch",
    )
    stripped = re.sub(
        r"(?i)^.*?\b(?:log\s+(?:my\s+)?(?:meal|breakfast|lunch|dinner|snack)|i\s+(?:ate|had))\s*[:,-]?\s*",
        "",
        raw_msg.strip(),
    ).strip()
    return meal_type, (stripped or raw_msg.strip())
