"""Exercise library seeding and deterministic multi-day workout split builder."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.fitness.models import Exercise


def seed_exercise_library(db: Session) -> None:
    """Idempotently seed VITAL's exercise library across calisthenics, gym, home, cardio, and yoga."""
    if db.scalar(select(Exercise.id).limit(1)):
        return

    exercises = [
        ("Incline Push-Up", "calisthenics", ["chest", "triceps", "shoulders"], "beginner", ["none"], 3, "8-12", 60, ["Wall Push-Up"], "pushups", 1),
        ("Standard Push-Up", "calisthenics", ["chest", "triceps", "core"], "beginner", ["none"], 3, "10-15", 75, ["Incline Push-Up"], "pushups", 2),
        ("Diamond Push-Up", "calisthenics", ["triceps", "chest"], "intermediate", ["none"], 3, "8-12", 90, ["Standard Push-Up"], "pushups", 3),
        ("Archer Push-Up", "calisthenics", ["chest", "shoulders", "triceps"], "advanced", ["none"], 4, "6-10", 120, ["Diamond Push-Up"], "pushups", 4),
        ("Australian Body Row", "calisthenics", ["back", "biceps"], "beginner", ["bar"], 3, "8-12", 75, ["Resistance Band Row"], "pullups", 1),
        ("Negative Pull-Up", "calisthenics", ["lats", "biceps"], "beginner", ["pullup_bar"], 3, "5-8", 90, ["Australian Body Row"], "pullups", 2),
        ("Standard Pull-Up", "calisthenics", ["lats", "biceps", "core"], "intermediate", ["pullup_bar"], 4, "5-10", 120, ["Negative Pull-Up"], "pullups", 3),
        ("Muscle-Up", "calisthenics", ["lats", "chest", "triceps"], "advanced", ["pullup_bar"], 4, "3-6", 150, ["Standard Pull-Up"], "pullups", 4),
        ("Plank Hold", "calisthenics", ["core"], "beginner", ["none"], 3, "30-60s", 60, ["Dead Bug"], "core_hold", 1),
        ("Hollow Body Hold", "calisthenics", ["core"], "intermediate", ["none"], 3, "30-45s", 60, ["Plank Hold"], "core_hold", 2),
        ("Wall Handstand Hold", "calisthenics", ["shoulders", "core"], "intermediate", ["wall"], 3, "20-45s", 90, ["Pike Push-Up"], "handstand", 1),
        ("Barbell Bench Press", "gym", ["chest", "triceps", "front_delts"], "intermediate", ["barbell", "bench"], 4, "6-10", 120, ["Dumbbell Bench Press", "Standard Push-Up"], None, 0),
        ("Barbell Back Squat", "gym", ["quads", "glutes", "core"], "intermediate", ["barbell", "rack"], 4, "6-10", 150, ["Goblet Squat", "Bodyweight Squat"], None, 0),
        ("Lat Pulldown", "gym", ["lats", "biceps"], "beginner", ["cable_machine"], 3, "10-12", 90, ["Negative Pull-Up"], None, 0),
        ("Dumbbell Romanian Deadlift", "gym", ["hamstrings", "glutes"], "intermediate", ["dumbbells"], 3, "8-12", 120, ["Glute Bridge"], None, 0),
        ("Bodyweight Squat", "home", ["quads", "glutes"], "beginner", ["none"], 3, "15-20", 60, ["Goblet Squat"], None, 0),
        ("Lunges", "home", ["quads", "glutes"], "beginner", ["none"], 3, "12 each", 60, ["Bodyweight Squat"], None, 0),
        ("Resistance Band Row", "home", ["back", "biceps"], "beginner", ["resistance_band"], 3, "12-15", 60, ["Australian Body Row"], None, 0),
        ("Brisk Walk", "cardio", ["cardiovascular", "legs"], "beginner", ["none"], 1, "30 min", 0, ["Outdoor Run"], None, 0),
        ("Zone-2 Run", "cardio", ["cardiovascular", "legs"], "intermediate", ["none"], 1, "25-40 min", 0, ["Brisk Walk"], None, 0),
        ("Sun Salutation Flow", "yoga", ["full_body", "mobility"], "beginner", ["mat"], 3, "5 rounds", 30, ["Hip Mobility Flow"], None, 0),
    ]

    for name, cat, muscles, diff, equip, sets, reps, rest, alts, chain, order in exercises:
        db.add(
            Exercise(
                name=name,
                category=cat,
                muscle_groups=muscles,
                difficulty=diff,
                equipment=equip,
                instructions=f"Perform {name} with controlled tempo and full range of motion.",
                suggested_sets=sets,
                suggested_reps=reps,
                rest_seconds=rest,
                alternatives=alts,
                progression_chain=chain,
                progression_order=order,
            )
        )
    db.commit()


def format_exercise_entry(ex: Exercise, *, progression_chain: str | None = None) -> dict[str, Any]:
    """Serialize an Exercise ORM row into a workout session exercise entry."""
    entry: dict[str, Any] = {
        "exercise_id": ex.id,
        "name": ex.name,
        "sets": ex.suggested_sets,
        "reps": ex.suggested_reps,
        "rest_seconds": ex.rest_seconds,
        "alternatives": ex.alternatives,
    }
    if progression_chain is not None:
        entry["progression_chain"] = progression_chain
    return entry


def _select_calisthenics_exercises(db: Session, baseline: dict[str, int] | None) -> dict[str, Exercise | None]:
    pushups = (baseline or {}).get("pushups", 5)
    pullups = (baseline or {}).get("pullups", 0)
    plank_s = (baseline or {}).get("plank_seconds", 20)

    push_order = 1 if pushups < 8 else (2 if pushups < 20 else 3)
    pull_order = 1 if pullups == 0 else (2 if pullups < 3 else 3)
    core_order = 1 if plank_s < 45 else 2

    selected: dict[str, Exercise | None] = {}
    for chain, order in [("pushups", push_order), ("pullups", pull_order), ("core_hold", core_order)]:
        selected[chain] = db.scalar(
            select(Exercise).where(
                Exercise.progression_chain == chain, Exercise.progression_order == order
            )
        )
    return selected


def build_split_plan_days(
    db: Session,
    *,
    style: str,
    weekly_days: int,
    baseline: dict[str, int] | None,
    include_mobility: bool,
) -> list[dict[str, Any]]:
    """Build distinct multi-day split sessions rotating muscle groups and movement focus."""
    by_name = {ex.name: ex for ex in db.scalars(select(Exercise)).all()}
    cali_map = _select_calisthenics_exercises(db, baseline)
    push_ex, pull_ex, core_ex = cali_map.get("pushups"), cali_map.get("pullups"), cali_map.get("core_hold")

    if style == "calisthenics":
        templates: list[tuple[str, list[Exercise | None]]] = [
            ("Upper Push", [push_ex, by_name.get("Wall Handstand Hold"), core_ex]),
            ("Lower & Core", [by_name.get("Bodyweight Squat"), by_name.get("Lunges"), core_ex]),
            ("Pull & Back", [pull_ex, by_name.get("Resistance Band Row"), by_name.get("Hollow Body Hold")]),
            ("Conditioning & Mobility", [by_name.get("Brisk Walk"), by_name.get("Sun Salutation Flow"), core_ex]),
        ]
    elif style == "gym":
        templates = [
            ("Upper Push", [by_name.get("Barbell Bench Press"), by_name.get("Standard Push-Up"), by_name.get("Plank Hold")]),
            ("Lower & Core", [by_name.get("Barbell Back Squat"), by_name.get("Dumbbell Romanian Deadlift"), by_name.get("Plank Hold")]),
            ("Pull & Back", [by_name.get("Lat Pulldown"), by_name.get("Australian Body Row"), by_name.get("Hollow Body Hold")]),
            ("Conditioning & Mobility", [by_name.get("Zone-2 Run"), by_name.get("Sun Salutation Flow"), by_name.get("Plank Hold")]),
        ]
    elif style in {"cardio", "yoga"}:
        primary_rows = list(db.scalars(select(Exercise).where(Exercise.category == style)).all())
        alt_rows = list(db.scalars(select(Exercise).where(Exercise.category == "home").limit(3)).all())
        templates = [
            ("Cardio & Mobility", [*primary_rows, by_name.get("Plank Hold")]),
            ("Lower & Core", [*alt_rows[:2], by_name.get("Hollow Body Hold")]),
            ("Endurance & Flow", [by_name.get("Brisk Walk"), by_name.get("Sun Salutation Flow"), by_name.get("Plank Hold")]),
            ("Full Body Conditioning", [by_name.get("Zone-2 Run"), by_name.get("Bodyweight Squat"), by_name.get("Resistance Band Row")]),
        ]
    else:
        templates = [
            ("Upper Push", [by_name.get("Standard Push-Up"), by_name.get("Incline Push-Up"), by_name.get("Plank Hold")]),
            ("Lower & Core", [by_name.get("Bodyweight Squat"), by_name.get("Lunges"), by_name.get("Plank Hold")]),
            ("Pull & Back", [by_name.get("Resistance Band Row"), by_name.get("Australian Body Row"), by_name.get("Hollow Body Hold")]),
            ("Conditioning & Mobility", [by_name.get("Brisk Walk"), by_name.get("Sun Salutation Flow"), by_name.get("Plank Hold")]),
        ]

    mob = by_name.get("Sun Salutation Flow") if include_mobility else None
    plan_days: list[dict[str, Any]] = []
    for i in range(weekly_days):
        focus_label, raw_exs = templates[i % len(templates)]
        day_exercises = [
            format_exercise_entry(ex, progression_chain=ex.progression_chain)
            for ex in raw_exs
            if ex is not None
        ]
        if mob and not any(item["exercise_id"] == mob.id for item in day_exercises):
            day_exercises.append(
                {
                    "exercise_id": mob.id,
                    "name": mob.name,
                    "sets": 2,
                    "reps": "3 rounds",
                    "rest_seconds": 30,
                    "alternatives": mob.alternatives,
                }
            )
        plan_days.append(
            {
                "day": i + 1,
                "focus": f"{style.title()} — {focus_label}",
                "exercises": day_exercises,
            }
        )
    return plan_days
