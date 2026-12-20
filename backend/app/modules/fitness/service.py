"""Service layer for Exercise Library, Calisthenics Progressions, Dynamic Workouts, and Daily Planner."""

from datetime import date, timedelta
from fastapi import HTTPException
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds, utcnow
from app.core.outbox import emit_event
from app.modules.fitness.models import (
    ActivitySession,
    DailyScheduleItem,
    Exercise,
    PersonalRecord,
    WorkoutPlan,
    WorkoutSession,
    WorkoutSet,
)
from app.modules.fitness.schemas import (
    ActivityLogRequest,
    RescheduleRequest,
    WorkoutGenerateRequest,
    WorkoutSessionUpdateRequest,
)
from app.modules.health.models import UserGoal
from app.modules.identity.models import User, UserPreference, UserProfile


def seed_exercise_library(db: Session) -> None:
    if db.scalar(select(Exercise.id).limit(1)):
        return

    exercises = [
        # Calisthenics Push-Up Progression
        ("Incline Push-Up", "calisthenics", ["chest", "triceps", "shoulders"], "beginner", ["none"], 3, "8-12", 60, ["Wall Push-Up"], "pushups", 1),
        ("Standard Push-Up", "calisthenics", ["chest", "triceps", "core"], "beginner", ["none"], 3, "10-15", 75, ["Incline Push-Up"], "pushups", 2),
        ("Diamond Push-Up", "calisthenics", ["triceps", "chest"], "intermediate", ["none"], 3, "8-12", 90, ["Standard Push-Up"], "pushups", 3),
        ("Archer Push-Up", "calisthenics", ["chest", "shoulders", "triceps"], "advanced", ["none"], 4, "6-10", 120, ["Diamond Push-Up"], "pushups", 4),
        # Calisthenics Pull-Up Progression
        ("Australian Body Row", "calisthenics", ["back", "biceps"], "beginner", ["bar"], 3, "8-12", 75, ["Resistance Band Row"], "pullups", 1),
        ("Negative Pull-Up", "calisthenics", ["lats", "biceps"], "beginner", ["pullup_bar"], 3, "5-8", 90, ["Australian Body Row"], "pullups", 2),
        ("Standard Pull-Up", "calisthenics", ["lats", "biceps", "core"], "intermediate", ["pullup_bar"], 4, "5-10", 120, ["Negative Pull-Up"], "pullups", 3),
        ("Muscle-Up", "calisthenics", ["lats", "chest", "triceps"], "advanced", ["pullup_bar"], 4, "3-6", 150, ["Standard Pull-Up"], "pullups", 4),
        # Calisthenics Core & Static Holds
        ("Plank Hold", "calisthenics", ["core"], "beginner", ["none"], 3, "30-60s", 60, ["Dead Bug"], "core_hold", 1),
        ("Hollow Body Hold", "calisthenics", ["core"], "intermediate", ["none"], 3, "30-45s", 60, ["Plank Hold"], "core_hold", 2),
        ("Wall Handstand Hold", "calisthenics", ["shoulders", "core"], "intermediate", ["wall"], 3, "20-45s", 90, ["Pike Push-Up"], "handstand", 1),
        # Gym Strength & Hypertrophy
        ("Barbell Bench Press", "gym", ["chest", "triceps", "front_delts"], "intermediate", ["barbell", "bench"], 4, "6-10", 120, ["Dumbbell Bench Press", "Standard Push-Up"], None, 0),
        ("Barbell Back Squat", "gym", ["quads", "glutes", "core"], "intermediate", ["barbell", "rack"], 4, "6-10", 150, ["Goblet Squat", "Bodyweight Squat"], None, 0),
        ("Lat Pulldown", "gym", ["lats", "biceps"], "beginner", ["cable_machine"], 3, "10-12", 90, ["Negative Pull-Up"], None, 0),
        ("Dumbbell Romanian Deadlift", "gym", ["hamstrings", "glutes"], "intermediate", ["dumbbells"], 3, "8-12", 120, ["Glute Bridge"], None, 0),
        # Home Workouts
        ("Bodyweight Squat", "home", ["quads", "glutes"], "beginner", ["none"], 3, "15-20", 60, ["Goblet Squat"], None, 0),
        ("Lunges", "home", ["quads", "glutes"], "beginner", ["none"], 3, "12 each", 60, ["Bodyweight Squat"], None, 0),
        ("Resistance Band Row", "home", ["back", "biceps"], "beginner", ["resistance_band"], 3, "12-15", 60, ["Australian Body Row"], None, 0),
        # Cardio & Mobility
        ("Brisk Walk", "cardio", ["cardiovascular", "legs"], "beginner", ["none"], 1, "30 min", 0, ["Outdoor Run"], None, 0),
        ("Zone-2 Run", "cardio", ["cardiovascular", "legs"], "intermediate", ["none"], 1, "25-40 min", 0, ["Brisk Walk"], None, 0),
        ("Sun Salutation Flow", "yoga", ["full_body", "mobility"], "beginner", ["mat"], 3, "5 rounds", 30, ["Hip Mobility Flow"], None, 0),
    ]

    for (
        name,
        cat,
        muscles,
        diff,
        equip,
        sets,
        reps,
        rest,
        alts,
        chain,
        order,
    ) in exercises:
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


def _format_exercise_entry(ex: Exercise, *, progression_chain: str | None = None) -> dict:
    entry: dict = {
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


def _select_calisthenics_exercises(db: Session, baseline: dict[str, int] | None) -> list[dict]:
    pushups = (baseline or {}).get("pushups", 5)
    pullups = (baseline or {}).get("pullups", 0)
    plank_s = (baseline or {}).get("plank_seconds", 20)

    push_order = 1 if pushups < 8 else (2 if pushups < 20 else 3)
    pull_order = 1 if pullups == 0 else (2 if pullups < 3 else 3)
    core_order = 1 if plank_s < 45 else 2

    selected = []
    for chain, order in [("pushups", push_order), ("pullups", pull_order), ("core_hold", core_order)]:
        ex = db.scalar(
            select(Exercise).where(
                Exercise.progression_chain == chain, Exercise.progression_order == order
            )
        )
        if ex:
            selected.append(_format_exercise_entry(ex, progression_chain=chain))
    return selected


def _build_split_plan_days(
    db: Session,
    *,
    style: str,
    weekly_days: int,
    baseline: dict[str, int] | None,
    include_mobility: bool,
) -> list[dict]:
    """Build distinct multi-day split sessions rotating muscle groups and focus."""
    by_name = {ex.name: ex for ex in db.scalars(select(Exercise)).all()}
    push_ex, pull_ex, core_ex = (
        {e.get("progression_chain"): by_name.get(e["name"]) for e in _select_calisthenics_exercises(db, baseline)}.get("pushups"),
        {e.get("progression_chain"): by_name.get(e["name"]) for e in _select_calisthenics_exercises(db, baseline)}.get("pullups"),
        {e.get("progression_chain"): by_name.get(e["name"]) for e in _select_calisthenics_exercises(db, baseline)}.get("core_hold"),
    )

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
        primary_rows = db.scalars(select(Exercise).where(Exercise.category == style)).all()
        alt_rows = db.scalars(select(Exercise).where(Exercise.category == "home").limit(3)).all()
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
    plan_days: list[dict] = []
    for i in range(weekly_days):
        focus_label, raw_exs = templates[i % len(templates)]
        day_exercises = [
            _format_exercise_entry(ex, progression_chain=ex.progression_chain)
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


def generate_workout_plan(db: Session, user: User, payload: WorkoutGenerateRequest) -> dict:
    seed_exercise_library(db)
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    goal = db.scalar(
        select(UserGoal).where(UserGoal.user_id == user.id, UserGoal.is_active.is_(True))
    )
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    local_today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")

    primary_obj = goal.primary_objective if goal else "general_fitness"
    style = payload.training_style
    if not style:
        if primary_obj == "calisthenics":
            style = "calisthenics"
        elif prefs and prefs.gym_available:
            style = "gym"
        else:
            style = "home"

    session_minutes = payload.session_minutes or (prefs.available_workout_minutes if prefs else 45)

    # Deactivate prior plans
    for old in db.scalars(
        select(WorkoutPlan).where(WorkoutPlan.user_id == user.id, WorkoutPlan.is_active.is_(True))
    ).all():
        old.is_active = False

    include_mobility = bool(
        goal and any(s in {"improve_flexibility", "improve_mobility"} for s in goal.secondary_objectives)
    )
    plan_days = _build_split_plan_days(
        db,
        style=style,
        weekly_days=payload.weekly_days,
        baseline=payload.calisthenics_baseline,
        include_mobility=include_mobility,
    )

    plan = WorkoutPlan(
        user_id=user.id,
        title=f"VITAL {style.title()} Plan ({primary_obj.replace('_', ' ').title()})",
        primary_objective=primary_obj,
        training_style=style,
        weekly_days=payload.weekly_days,
        session_minutes=session_minutes,
        plan_structure=plan_days,
        is_active=True,
    )
    db.add(plan)
    db.flush()

    today_session = WorkoutSession(
        user_id=user.id,
        plan_id=plan.id,
        scheduled_date=local_today,
        title=plan_days[0]["focus"],
        training_style=style,
        planned_exercises=plan_days[0]["exercises"],
        status="scheduled",
    )
    db.add(today_session)
    db.commit()
    db.refresh(plan)
    db.refresh(today_session)
    return {
        "plan": {
            "id": plan.id,
            "title": plan.title,
            "training_style": plan.training_style,
            "weekly_days": plan.weekly_days,
            "session_minutes": plan.session_minutes,
            "plan_structure": plan.plan_structure,
        },
        "today_session_id": today_session.id,
    }


def update_workout_session(
    db: Session, user: User, session_id: str, payload: WorkoutSessionUpdateRequest
) -> dict:
    session = db.get(WorkoutSession, session_id)
    if not session or session.user_id != user.id:
        raise HTTPException(status_code=404, detail="Workout session not found")

    if payload.switch_to_home:
        seed_exercise_library(db)
        home_rows = db.scalars(select(Exercise).where(Exercise.category == "home").limit(4)).all()
        session.training_style = "home"
        session.title = f"{session.title} (Home Adaptation)"
        session.planned_exercises = [
            {
                "exercise_id": ex.id,
                "name": ex.name,
                "sets": ex.suggested_sets,
                "reps": ex.suggested_reps,
                "rest_seconds": ex.rest_seconds,
                "alternatives": ex.alternatives,
            }
            for ex in home_rows
        ]

    if payload.planned_exercises is not None:
        session.planned_exercises = payload.planned_exercises
    if payload.evidence_id is not None:
        session.evidence_id = payload.evidence_id

    new_prs: list[dict] = []
    if payload.sets is not None:
        for s in payload.sets:
            db.add(
                WorkoutSet(
                    session_id=session.id,
                    exercise_id=s.exercise_id,
                    exercise_name=s.exercise_name,
                    set_number=s.set_number,
                    reps=s.reps,
                    weight_kg=s.weight_kg,
                    duration_seconds=s.duration_seconds,
                    completed=s.completed,
                )
            )
            if s.completed and s.weight_kg > 0:
                best = db.scalar(
                    select(PersonalRecord)
                    .where(
                        PersonalRecord.user_id == user.id,
                        PersonalRecord.exercise_name == s.exercise_name,
                        PersonalRecord.record_type == "weight_kg",
                    )
                    .order_by(desc(PersonalRecord.value))
                )
                if not best or s.weight_kg > best.value:
                    prev_val = best.value if best else None
                    pr = PersonalRecord(
                        user_id=user.id,
                        exercise_name=s.exercise_name,
                        record_type="weight_kg",
                        value=s.weight_kg,
                        previous_value=prev_val,
                    )
                    db.add(pr)
                    new_prs.append(
                        {
                            "exercise_name": s.exercise_name,
                            "value": s.weight_kg,
                            "previous_value": prev_val,
                        }
                    )

    if payload.status:
        session.status = payload.status
        if payload.status == "in_progress" and not session.started_at:
            session.started_at = utcnow()
            emit_event(
                db,
                event_type="WORKOUT_STARTED",
                aggregate_type="workout_session",
                aggregate_id=session.id,
                payload={"user_id": user.id},
            )
        elif payload.status == "completed":
            session.completed_at = utcnow()
            emit_event(
                db,
                event_type="WORKOUT_COMPLETED",
                aggregate_type="workout_session",
                aggregate_id=session.id,
                payload={"user_id": user.id, "new_prs": new_prs},
            )

    db.commit()
    db.refresh(session)
    return {
        "id": session.id,
        "title": session.title,
        "training_style": session.training_style,
        "status": session.status,
        "planned_exercises": session.planned_exercises,
        "new_personal_records": new_prs,
    }


def log_activity(db: Session, user: User, payload: ActivityLogRequest) -> ActivitySession:
    act = ActivitySession(
        user_id=user.id,
        activity_type=payload.activity_type,
        duration_minutes=payload.duration_minutes,
        distance_km=payload.distance_km,
        steps=payload.steps,
        hydration_ml=payload.hydration_ml,
        gps_summary=payload.gps_summary,
        sensor_supported=payload.sensor_supported,
        evidence_id=payload.evidence_id,
    )
    db.add(act)
    db.flush()
    emit_event(
        db,
        event_type="ACTIVITY_CAPTURED",
        aggregate_type="activity_session",
        aggregate_id=act.id,
        payload={
            "user_id": user.id,
            "activity_type": act.activity_type,
            "hydration_ml": act.hydration_ml,
            "steps": act.steps,
        },
    )
    db.commit()
    db.refresh(act)
    return act


def get_or_generate_daily_schedule(db: Session, user: User, target_date: date | None = None) -> list[dict]:
    if target_date is None:
        profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
        day, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    else:
        day = target_date
    existing = db.scalars(
        select(DailyScheduleItem)
        .where(DailyScheduleItem.user_id == user.id, DailyScheduleItem.schedule_date == day)
        .order_by(DailyScheduleItem.scheduled_time.asc())
    ).all()
    if existing:
        return [
            {
                "id": item.id,
                "scheduled_time": item.scheduled_time,
                "activity_type": item.activity_type,
                "title": item.title,
                "status": item.status,
                "details": item.details,
            }
            for item in existing
        ]

    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    wake = prefs.wake_time if prefs else "07:00"
    sleep = prefs.sleep_time if prefs else "22:30"
    workout_t = prefs.preferred_workout_time if prefs else "18:00"
    meal_times = (
        prefs.typical_meal_times
        if prefs and prefs.typical_meal_times
        else {"breakfast": "08:30", "lunch": "13:00", "snack": "16:30", "dinner": "20:30"}
    )

    template = [
        (wake, "wake_up", "Wake up & check daily plan"),
        ("07:15", "hydration", "Morning hydration (500 ml)"),
        ("07:30", "movement", "Morning mobility & light movement"),
        (meal_times.get("breakfast", "08:30"), "meal", "Breakfast"),
        ("11:00", "movement", "Mid-day movement break"),
        (meal_times.get("lunch", "13:00"), "meal", "Lunch"),
        (meal_times.get("snack", "16:30"), "meal", "Planned snack"),
        (workout_t, "workout", "Scheduled workout session"),
        ("19:00", "recovery", "Post-workout recovery & stretching"),
        (meal_times.get("dinner", "20:30"), "meal", "Dinner"),
        (sleep, "sleep_prep", "Sleep wind-down"),
    ]
    rows = [
        DailyScheduleItem(
            user_id=user.id,
            schedule_date=day,
            scheduled_time=t,
            activity_type=atype,
            title=title,
            status="pending",
        )
        for t, atype, title in template
    ]
    db.add_all(rows)
    db.commit()
    return [
        {
            "id": r.id,
            "scheduled_time": r.scheduled_time,
            "activity_type": r.activity_type,
            "title": r.title,
            "status": r.status,
            "details": r.details,
        }
        for r in rows
    ]


def dynamic_reschedule(db: Session, user: User, payload: RescheduleRequest) -> dict:
    item = db.get(DailyScheduleItem, payload.schedule_item_id)
    if not item or item.user_id != user.id:
        raise HTTPException(status_code=404, detail="Schedule item not found")

    if payload.action == "reschedule":
        if payload.new_time:
            item.scheduled_time = payload.new_time
        if payload.target_date:
            item.schedule_date = payload.target_date
        else:
            item.schedule_date = item.schedule_date + timedelta(days=1)
        item.status = "rescheduled"
    elif payload.action == "shorter_session":
        item.title = f"{item.title} (20-min Express Home Session)"
        item.status = "pending"
        item.details = {**item.details, "express_minutes": 20}
    elif payload.action == "recovery_day":
        item.activity_type = "recovery"
        item.title = "Active Recovery & Mobility Day"
        item.status = "pending"
    elif payload.action == "update_weekly_plan":
        item.status = "rescheduled"
        item.details = {**item.details, "weekly_rebalanced": True}

    db.commit()
    return {
        "id": item.id,
        "schedule_date": str(item.schedule_date),
        "scheduled_time": item.scheduled_time,
        "activity_type": item.activity_type,
        "title": item.title,
        "status": item.status,
    }

