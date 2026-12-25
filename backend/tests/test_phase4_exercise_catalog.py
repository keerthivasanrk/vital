"""Phase 4 Stage B1-C tests: >=305 multi-modal exercise catalog, filters, backfill, and detail API."""

from sqlalchemy import select

from app.modules.fitness.catalog import seed_exercise_library
from app.modules.fitness.catalog_data import ALL_EXERCISES, BASELINE_21_NAMES, EXERCISE_BY_NAME
from app.modules.fitness.models import Exercise, WorkoutPlan, WorkoutSession, WorkoutSet
from app.modules.identity.models import User

EXPECTED_MODALITIES = {
    "calisthenics",
    "gym",
    "home",
    "running",
    "cycling",
    "yoga",
    "walking",
    "mobility",
    "sports",
    "cardio",
}


def test_seed_exercise_library_covers_modalities_and_backfills_legacy_rows(test_db_session):
    db, _ = test_db_session

    # Simulate an existing Phase 0-3 21-row database without Phase 4 cues/pose_key
    legacy_ids: dict[str, str] = {}
    for idx, name in enumerate(BASELINE_21_NAMES):
        spec = EXERCISE_BY_NAME[name]
        row_id = f"legacy-ex-{idx:02d}"
        legacy_ids[name] = row_id
        db.add(
            Exercise(
                id=row_id,
                name=name,
                category=spec["category"],
                muscle_groups=spec["muscle_groups"],
                difficulty=spec["difficulty"],
                equipment=spec["equipment"],
                instructions=f"Legacy {name}",
                suggested_sets=spec["suggested_sets"],
                suggested_reps=spec["suggested_reps"],
                rest_seconds=spec["rest_seconds"],
                alternatives=spec["alternatives"],
                progression_chain=spec["progression_chain"],
                progression_order=spec["progression_order"],
                setup_cues=[],
                common_mistakes=[],
                contraindications=[],
                pose_key=None,
            )
        )
    db.flush()

    ref_user = User(
        email="legacy_ref@vital.in",
        password_hash="not-used-hash",
    )
    db.add(ref_user)
    db.flush()

    plan = WorkoutPlan(
        user_id=ref_user.id,
        title="Legacy Plan",
        primary_objective="calisthenics",
        training_style="calisthenics",
        weekly_days=4,
        session_minutes=45,
        plan_structure=[],
    )
    db.add(plan)
    db.flush()
    ws = WorkoutSession(
        user_id=ref_user.id,
        plan_id=plan.id,
        title="Legacy Day 1",
        training_style="calisthenics",
        planned_exercises=[{"exercise_id": legacy_ids["Incline Push-Up"], "name": "Incline Push-Up"}],
    )
    db.add(ws)
    db.flush()
    wset = WorkoutSet(
        session_id=ws.id,
        exercise_id=legacy_ids["Incline Push-Up"],
        exercise_name="Incline Push-Up",
        set_number=1,
        reps=10,
    )
    db.add(wset)
    db.commit()

    seed_exercise_library(db)
    seeded = list(db.scalars(select(Exercise)).all())
    names = [ex.name for ex in seeded]

    assert len(seeded) >= 305
    assert len(seeded) == len(ALL_EXERCISES)
    assert len(names) == len(set(names))
    assert EXPECTED_MODALITIES.issubset({ex.category for ex in seeded})

    by_name = {ex.name: ex for ex in seeded}
    for name in BASELINE_21_NAMES:
        ex = by_name[name]
        assert ex.id == legacy_ids[name]
        assert len(ex.setup_cues) >= 2
        assert len(ex.common_mistakes) >= 1
        assert len(ex.contraindications) >= 1
        assert ex.pose_key is not None and ex.pose_key != ""

    assert by_name["Brisk Walk"].category == "cardio"
    assert by_name["Zone-2 Run"].category == "cardio"
    assert by_name["Sun Salutation Flow"].category == "yoga"
    assert db.get(WorkoutSet, wset.id).exercise_id == legacy_ids["Incline Push-Up"]

    # Second call must be strictly idempotent
    seed_exercise_library(db)
    assert len(list(db.scalars(select(Exercise)).all())) == len(ALL_EXERCISES)


def test_list_exercises_limit_and_filter_combinations(client):
    default_res = client.get("/api/v1/workouts/exercises")
    assert default_res.status_code == 200
    default_items = default_res.json()
    assert len(default_items) == 100
    for item in default_items[:10]:
        assert item["setup_cues"]
        assert item["common_mistakes"]
        assert item["contraindications"]
        assert item["pose_key"]

    full_res = client.get("/api/v1/workouts/exercises?limit=500")
    assert full_res.status_code == 200
    full_items = full_res.json()
    assert len(full_items) >= 305
    assert EXPECTED_MODALITIES.issubset({item["category"] for item in full_items})

    # Category + difficulty + equipment combined filter
    run_beg = client.get("/api/v1/workouts/exercises?category=running&difficulty=beginner&limit=500")
    assert run_beg.status_code == 200
    run_items = run_beg.json()
    assert len(run_items) >= 5
    assert all(i["category"] == "running" and i["difficulty"] == "beginner" for i in run_items)

    gym_combo = client.get(
        "/api/v1/workouts/exercises?category=gym&equipment=barbell&difficulty=intermediate&limit=50"
    ).json()
    assert any(i["name"] == "Barbell Bench Press" for i in gym_combo)
    assert all(
        i["category"] == "gym" and i["difficulty"] == "intermediate" and "barbell" in i["equipment"]
        for i in gym_combo
    )

    # Equipment matching ("bar" must not falsely match "barbell"; "dumbbell" matches "dumbbells")
    bar_items = client.get("/api/v1/workouts/exercises?equipment=bar&limit=100").json()
    assert any(i["name"] == "Australian Body Row" for i in bar_items)
    assert not any(i["name"] == "Barbell Bench Press" for i in bar_items)

    db_items = client.get("/api/v1/workouts/exercises?equipment=dumbbell&limit=100").json()
    assert any(i["name"] == "Dumbbell Bench Press" for i in db_items)

    # Case-insensitive q across name, muscle_groups, category, equipment, progression_chain
    q_muscle = client.get("/api/v1/workouts/exercises?q=LATS&limit=100").json()
    assert {i["name"] for i in q_muscle} >= {"Lat Pulldown", "Standard Pull-Up"}

    q_chain = client.get("/api/v1/workouts/exercises?q=CYCLING_ENDURANCE&limit=100").json()
    assert len(q_chain) == 5 and all(i["category"] == "cycling" for i in q_chain)

    q_equip = client.get("/api/v1/workouts/exercises?q=PULL_BAR_NONE&limit=100").json()
    assert q_equip == []
    q_equip_valid = client.get("/api/v1/workouts/exercises?q=KETTLEBELL&limit=100").json()
    assert any(i["name"] == "Kettlebell Swing" for i in q_equip_valid)

    # Progression chain ordering
    push_chain = client.get("/api/v1/workouts/exercises?progression_chain=pushups&limit=50").json()
    orders = [i["progression_order"] for i in push_chain]
    assert orders == sorted(orders)
    order_by_name = {i["name"]: i["progression_order"] for i in push_chain}
    assert order_by_name["Incline Push-Up"] == 1
    assert order_by_name["Standard Push-Up"] == 2
    assert order_by_name["Diamond Push-Up"] == 3
    assert order_by_name["Archer Push-Up"] == 4


def test_get_exercise_detail_siblings_alternatives_and_404(client):
    all_items = client.get("/api/v1/workouts/exercises?limit=500").json()
    by_name = {i["name"]: i for i in all_items}

    incline_id = by_name["Incline Push-Up"]["id"]
    detail_res = client.get(f"/api/v1/workouts/exercises/{incline_id}")
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["name"] == "Incline Push-Up"
    assert detail["pose_key"] == "push_plank"
    assert detail["instructions"]
    assert len(detail["setup_cues"]) >= 2
    assert len(detail["common_mistakes"]) >= 1
    assert len(detail["contraindications"]) >= 1

    sibs = detail["progression_siblings"]
    assert [s["progression_order"] for s in sibs] == sorted(s["progression_order"] for s in sibs)
    sib_names = [s["name"] for s in sibs]
    assert sib_names[:5] == [
        "Wall Push-Up",
        "Incline Push-Up",
        "Standard Push-Up",
        "Diamond Push-Up",
        "Archer Push-Up",
    ]
    assert set(sibs[0].keys()) == {"id", "name", "difficulty", "progression_order"}
    assert [alt["name"] for alt in detail["alternative_exercises"]] == ["Wall Push-Up"]
    assert detail["alternative_exercises"][0]["id"] == by_name["Wall Push-Up"]["id"]

    bench_id = by_name["Barbell Bench Press"]["id"]
    bench_detail = client.get(f"/api/v1/workouts/exercises/{bench_id}").json()
    assert bench_detail["progression_siblings"] == []
    assert [alt["name"] for alt in bench_detail["alternative_exercises"]] == [
        "Dumbbell Bench Press",
        "Standard Push-Up",
    ]

    missing_res = client.get("/api/v1/workouts/exercises/does-not-exist-id")
    assert missing_res.status_code == 404
    assert missing_res.headers["content-type"].startswith("application/problem+json")
    assert missing_res.json()["type"].endswith("/exercise_not_found")


def test_yoga_plan_generation_and_switch_to_home_stay_bounded(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "yoga_home@vital.in",
            "password": "StrongPassword123!",
            "display_name": "Meera",
            "date_of_birth": "1996-03-10",
            "country": "IN",
            "dpdp_health_consent": True,
        },
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    yoga_plan = client.post(
        "/api/v1/workouts/generate",
        headers=headers,
        json={"training_style": "yoga", "weekly_days": 4},
    )
    assert yoga_plan.status_code == 201
    days = yoga_plan.json()["plan"]["plan_structure"]
    assert len(days) == 4
    assert all(1 <= len(d["exercises"]) <= 6 for d in days)

    sess_id = yoga_plan.json()["today_session_id"]
    switched = client.put(
        f"/api/v1/workouts/sessions/{sess_id}",
        headers=headers,
        json={"switch_to_home": True},
    )
    assert switched.status_code == 200
    assert switched.json()["training_style"] == "home"
    assert len(switched.json()["planned_exercises"]) == 4
