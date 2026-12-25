"""Exercise library seeding and deterministic multi-modal workout split builder."""

from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.fitness.catalog_data import ALL_EXERCISES, ExerciseSeedDict
from app.modules.fitness.models import Exercise

_STYLE_TEMPLATE_SPECS: Final[dict[str, tuple[tuple[str, tuple[str, ...]], ...]]] = {
    "gym": (
        ("Upper Push", ("Barbell Bench Press", "Standard Push-Up", "Plank Hold")),
        ("Lower & Core", ("Barbell Back Squat", "Dumbbell Romanian Deadlift", "Plank Hold")),
        ("Pull & Back", ("Lat Pulldown", "Australian Body Row", "Hollow Body Hold")),
        ("Conditioning & Mobility", ("Zone-2 Run", "Sun Salutation Flow", "Plank Hold")),
    ),
    "running": (
        ("Aerobic Base Run", ("Continuous Easy 20-Min Run", "Strides & Cadence Pickups", "Ankle Dorsiflexion Knee-to-Wall")),
        ("Speed & Cadence", ("Tempo Cruise Intervals", "A-Skip Running Drill", "Plank Hold")),
        ("Strength & Recovery Jog", ("Recovery Shakeout Jog", "Single-Leg Calf Raise", "Hip Mobility Flow")),
        ("Long Endurance Run", ("Long Aerobic Progression Run", "High-Knee Cadence Drill", "Couch Stretch Hip Flexor")),
    ),
    "cycling": (
        ("Aerobic Endurance Ride", ("Zone-2 Endurance Ride", "High-Cadence Spin-Ups (100+ RPM)", "Active Flush Cool-Down Spin")),
        ("Sweet Spot & Torque", ("Sweet Spot Cadence Intervals", "Low-Cadence Torque Climb", "Plank Hold")),
        ("Recovery Spin & Mobility", ("Zone-1 Recovery Spin", "Hip Mobility Flow", "Thoracic Open-Book Rotation")),
        ("Threshold Climb", ("Threshold Climbing Repeats", "Tempo Steady-State Ride", "Couch Stretch Hip Flexor")),
    ),
    "walking": (
        ("Brisk Aerobic Walk", ("Morning Sunlight Walk", "Heel-to-Toe Balance Walk", "Single-Leg Calf Raise")),
        ("Interval & Incline Walk", ("Pace-Alternating Interval Walk", "Incline Treadmill Walk", "Plank Hold")),
        ("Gait & Loaded Carry", ("Farmer Carry Walk (Light)", "Toe-Walk Calf Drill", "Hip Mobility Flow")),
        ("Endurance & Recovery Walk", ("Long Weekend Endurance Walk", "Post-Meal 10-Min Walk", "Ankle Dorsiflexion Knee-to-Wall")),
    ),
    "mobility": (
        ("Hip & Lower Mobility", ("Hip Mobility Flow", "90/90 Hip Internal-External Switch", "Deep Squat Pry & Hold")),
        ("Thoracic & Shoulder Flow", ("Thoracic Open-Book Rotation", "Wall Slide Scapular Opener", "Shoulder CARs (Controlled Rotations)")),
        ("Ankle, Posterior & Squat", ("World's Greatest Stretch", "Ankle Dorsiflexion Knee-to-Wall", "Couch Stretch Hip Flexor")),
        ("Full Body Somatic Reset", ("Scapular Push-Up", "Quadruped Thoracic Reach", "Diaphragmatic 360 Breathing Reset")),
    ),
    "sports": (
        ("Agility & Footwork", ("Agility Ladder Quick Feet", "Lateral Shuffle Cone Drill", "Jump Rope Boxer Step")),
        ("Power & Plyometrics", ("Box Jump (Controlled Landing)", "Broad Jump Stick Landing", "Medicine Ball Rotational Slam")),
        ("Change of Direction", ("5-10-5 Pro Agility Shuttle", "T-Test Change of Direction", "Plank Hold")),
        ("Engine & Recovery", ("Rowing Zone-2 Steady Pull", "Lateral Skater Bound", "World's Greatest Stretch")),
    ),
    "default": (
        ("Upper Push", ("Standard Push-Up", "Incline Push-Up", "Plank Hold")),
        ("Lower & Core", ("Bodyweight Squat", "Lunges", "Plank Hold")),
        ("Pull & Back", ("Resistance Band Row", "Australian Body Row", "Hollow Body Hold")),
        ("Conditioning & Mobility", ("Brisk Walk", "Sun Salutation Flow", "Plank Hold")),
    ),
}


def _is_exercise_hydrated(row: Exercise | None) -> bool:
    return (
        row is not None
        and bool(row.setup_cues)
        and bool(row.common_mistakes)
        and bool(row.contraindications)
        and bool(row.pose_key)
    )


def _apply_exercise_fields(row: Exercise, spec: ExerciseSeedDict) -> None:
    row.category = spec["category"]
    row.muscle_groups = list(spec["muscle_groups"])
    row.difficulty = spec["difficulty"]
    row.equipment = list(spec["equipment"])
    row.instructions = spec["instructions"]
    row.suggested_sets = spec["suggested_sets"]
    row.suggested_reps = spec["suggested_reps"]
    row.rest_seconds = spec["rest_seconds"]
    row.alternatives = list(spec["alternatives"])
    row.restrictions = spec["restrictions"]
    row.progression_chain = spec["progression_chain"]
    row.progression_order = spec["progression_order"]
    row.setup_cues = list(spec["setup_cues"])
    row.common_mistakes = list(spec["common_mistakes"])
    row.contraindications = list(spec["contraindications"])
    row.pose_key = spec["pose_key"]


def seed_exercise_library(db: Session) -> None:
    """Idempotently upsert VITAL's >= 305 multi-modal exercise catalog and backfill cues."""
    existing_rows = list(db.scalars(select(Exercise)).all())
    existing_by_name = {ex.name: ex for ex in existing_rows}

    if len(existing_rows) >= len(ALL_EXERCISES) and all(
        _is_exercise_hydrated(existing_by_name.get(spec["name"])) for spec in ALL_EXERCISES
    ):
        return

    for spec in ALL_EXERCISES:
        existing = existing_by_name.get(spec["name"])
        if existing is None:
            row = Exercise(name=spec["name"])
            _apply_exercise_fields(row, spec)
            db.add(row)
            existing_by_name[spec["name"]] = row
        else:
            _apply_exercise_fields(existing, spec)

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
    targets = [
        ("pushups", 1 if pushups < 8 else (2 if pushups < 20 else 3)),
        ("pullups", 1 if pullups == 0 else (2 if pullups < 3 else 3)),
        ("core_hold", 1 if plank_s < 45 else 2),
    ]
    return {
        chain: db.scalar(select(Exercise).where(Exercise.progression_chain == chain, Exercise.progression_order == order))
        for chain, order in targets
    }


def _resolve_templates(
    db: Session, style: str, by_name: dict[str, Exercise], baseline: dict[str, int] | None
) -> list[tuple[str, list[Exercise | None]]]:
    if style == "calisthenics":
        cali = _select_calisthenics_exercises(db, baseline)
        push_ex, pull_ex, core_ex = cali.get("pushups"), cali.get("pullups"), cali.get("core_hold")
        return [
            ("Upper Push", [push_ex, by_name.get("Wall Handstand Hold"), core_ex]),
            ("Lower & Core", [by_name.get("Bodyweight Squat"), by_name.get("Lunges"), core_ex]),
            ("Pull & Back", [pull_ex, by_name.get("Resistance Band Row"), by_name.get("Hollow Body Hold")]),
            ("Conditioning & Mobility", [by_name.get("Brisk Walk"), by_name.get("Sun Salutation Flow"), core_ex]),
        ]
    if style in {"cardio", "yoga"}:
        primary_rows = list(db.scalars(select(Exercise).where(Exercise.category == style).limit(3)).all())
        alt_rows = list(db.scalars(select(Exercise).where(Exercise.category == "home").limit(3)).all())
        return [
            ("Cardio & Mobility", [*primary_rows, by_name.get("Plank Hold")]),
            ("Lower & Core", [*alt_rows[:2], by_name.get("Hollow Body Hold")]),
            ("Endurance & Flow", [by_name.get("Brisk Walk"), by_name.get("Sun Salutation Flow"), by_name.get("Plank Hold")]),
            ("Full Body Conditioning", [by_name.get("Zone-2 Run"), by_name.get("Bodyweight Squat"), by_name.get("Resistance Band Row")]),
        ]
    spec_rows = _STYLE_TEMPLATE_SPECS.get(style, _STYLE_TEMPLATE_SPECS["default"])
    return [(label, [by_name.get(name) for name in names]) for label, names in spec_rows]


def build_split_plan_days(
    db: Session, *, style: str, weekly_days: int, baseline: dict[str, int] | None, include_mobility: bool
) -> list[dict[str, Any]]:
    """Build distinct multi-day split sessions rotating muscle groups and movement focus."""
    by_name = {ex.name: ex for ex in db.scalars(select(Exercise)).all()}
    templates = _resolve_templates(db, style, by_name, baseline)
    mob = by_name.get("Sun Salutation Flow") if include_mobility else None

    plan_days: list[dict[str, Any]] = []
    for i in range(weekly_days):
        focus_label, raw_exs = templates[i % len(templates)]
        day_exercises = [format_exercise_entry(ex, progression_chain=ex.progression_chain) for ex in raw_exs if ex is not None]
        if mob and not any(item["exercise_id"] == mob.id for item in day_exercises):
            day_exercises.append({"exercise_id": mob.id, "name": mob.name, "sets": 2, "reps": "3 rounds", "rest_seconds": 30, "alternatives": mob.alternatives})
        plan_days.append({"day": i + 1, "focus": f"{style.title()} — {focus_label}", "exercises": day_exercises})
    return plan_days
