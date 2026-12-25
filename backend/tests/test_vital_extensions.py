"""Tests for Account Centre, Hydration Flow, Micronutrients, Scientific Registry, Pulse/Inbox, and VITA Coach actions."""


def _register(client, email: str, name: str):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1996-04-12",
            "country": "IN",
            "dpdp_health_consent": True,
        },
    )
    assert reg.status_code == 201
    return reg.json()["user_id"], {"Authorization": f"Bearer {reg.json()['access_token']}"}


def test_account_centre_scientific_refs_and_custom_targets(client):
    _, h = _register(client, "neha@vital.in", "Neha")

    ac = client.get("/api/v1/users/me/account-centre", headers=h)
    assert ac.status_code == 200
    assert ac.json()["account"]["username"].startswith("neha_")

    upd_s = client.put(
        "/api/v1/users/me/settings",
        headers=h,
        json={"theme_preference": "light", "is_private_account": True},
    )
    assert upd_s.status_code == 200
    assert upd_s.json()["theme_preference"] == "light"

    refs = client.get("/api/v1/health/scientific-references")
    assert refs.status_code == 200
    assert len(refs.json()["references"]) >= 6

    # Custom target below female safety floor (1200) must clamp safely
    custom = client.put(
        "/api/v1/health/targets/custom",
        headers=h,
        json={"calorie_target_kcal": 1050, "protein_g": 110},
    )
    assert custom.status_code == 200
    assert custom.json()["calorie_target_kcal"] >= 1200


def test_hydration_timeline_and_micronutrient_breakdown(client):
    _, h = _register(client, "arun@vital.in", "Arun")

    hyd_log = client.post(
        "/api/v1/nutrition/hydration/log",
        headers=h,
        json={"amount_ml": 500},
    )
    assert hyd_log.status_code == 201
    assert hyd_log.json()["verification_label"] == "Self Reported"

    hyd_today = client.get("/api/v1/nutrition/hydration/today?hot_climate=true", headers=h)
    assert hyd_today.status_code == 200
    assert hyd_today.json()["logged_ml"] == 500
    assert len(hyd_today.json()["timeline"]) == 1

    summary = client.get("/api/v1/nutrition/daily-summary", headers=h)
    assert summary.status_code == 200
    assert len(summary.json()["micronutrients_detail"]) >= 12
    assert "meal_breakdown" in summary.json()


def test_pulse_chasers_inbox_and_vita_coach_actions(client):
    u1_id, h1 = _register(client, "tara@vital.in", "Tara")
    u2_id, h2 = _register(client, "kabir@vital.in", "Kabir")

    # Follow / Chasers
    f_res = client.post(f"/api/v1/social/follow/{u2_id}", headers=h1)
    assert f_res.status_code == 200

    prof_u2 = client.get(f"/api/v1/social/users/{u2_id}/profile", headers=h1)
    assert prof_u2.status_code == 200
    assert prof_u2.json()["chasers_count"] == 1
    assert prof_u2.json()["is_chasing"] is True

    # Clip post & feed tab
    clip = client.post(
        "/api/v1/social/posts",
        headers=h2,
        json={
            "post_type": "clip",
            "caption": "Morning pull-up progression!",
            "visibility": "public",
            "clip_metadata": {"duration_sec": 18, "category": "calisthenics"},
        },
    )
    assert clip.status_code == 201
    clips_feed = client.get("/api/v1/social/feed?tab=clips", headers=h1)
    assert clips_feed.status_code == 200
    assert len(clips_feed.json()["items"]) == 1

    # Inbox conversation & message
    conv = client.post(
        "/api/v1/social/inbox/conversations",
        headers=h1,
        json={"participant_user_ids": [u2_id]},
    )
    assert conv.status_code == 201
    cid = conv.json()["id"]
    msg = client.post(
        f"/api/v1/social/inbox/conversations/{cid}/messages",
        headers=h1,
        json={"message_type": "text", "content": "Ready for the 7-day battle?"},
    )
    assert msg.status_code == 201
    msgs = client.get(f"/api/v1/social/inbox/conversations/{cid}/messages", headers=h2)
    assert msgs.status_code == 200
    assert len(msgs.json()["items"]) == 1

    # VITA Coach memory & controlled action execution (dietary changes require explicit confirmation)
    mem_msg = client.post(
        "/api/v1/coach/message",
        headers=h1,
        json={"message": "I don't want eggs in my meals"},
    )
    assert mem_msg.status_code == 200
    diet_pending = mem_msg.json()["pending_action"]
    assert diet_pending is not None
    assert diet_pending["action_type"] == "save_diet_preference"
    assert diet_pending["requires_confirmation"] is True

    # Before confirmation, CoachMemory must NOT be mutated
    mems_before = client.get("/api/v1/coach/memories", headers=h1)
    assert len(mems_before.json()["items"]) == 0

    exec_diet = client.post(
        "/api/v1/coach/actions/execute",
        headers=h1,
        json={"action_type": diet_pending["action_type"], "payload": diet_pending["payload"]},
    )
    assert exec_diet.status_code == 200
    assert exec_diet.json()["executed"] is True
    assert "no_eggs" in exec_diet.json()["result"]["dietary_restrictions"]

    mems = client.get("/api/v1/coach/memories", headers=h1)
    assert len(mems.json()["items"]) == 1
    assert mems.json()["items"][0]["memory_key"] == "diet_avoidance_eggs"

    act_msg = client.post(
        "/api/v1/coach/message",
        headers=h1,
        json={"message": "Generate a calisthenics workout for me"},
    )
    assert act_msg.status_code == 200
    pending = act_msg.json()["pending_action"]
    assert pending["requires_confirmation"] is True

    exec_res = client.post(
        "/api/v1/coach/actions/execute",
        headers=h1,
        json={"action_type": pending["action_type"], "payload": pending["payload"]},
    )
    assert exec_res.status_code == 200
    assert exec_res.json()["executed"] is True
    plan_days = exec_res.json()["result"]["plan"]["plan_structure"]
    assert len(plan_days) == 4
    assert len({d["focus"] for d in plan_days}) == 4
    assert len({tuple(ex["name"] for ex in d["exercises"]) for d in plan_days}) == 4


def test_workout_split_variety_and_timezone_day_bounds(client):
    _, h = _register(client, "tzuser@vital.in", "TzUser")

    # Configure non-UTC timezone and verify daily endpoints return matching local date
    prof = client.put(
        "/api/v1/users/me",
        headers=h,
        json={"timezone": "America/New_York"},
    )
    assert prof.status_code == 200

    from app.core.database import user_local_day_bounds

    ny_date, _, _ = user_local_day_bounds("America/New_York")

    nutr = client.get("/api/v1/nutrition/daily-summary", headers=h)
    assert nutr.status_code == 200
    assert nutr.json()["date"] == str(ny_date)

    hyd = client.get("/api/v1/nutrition/hydration/today", headers=h)
    assert hyd.status_code == 200
    assert hyd.json()["date"] == str(ny_date)

    for style in ("gym", "home", "calisthenics"):
        gen = client.post(
            "/api/v1/workouts/generate",
            headers=h,
            json={"training_style": style, "weekly_days": 4},
        )
        assert gen.status_code == 201
        days = gen.json()["plan"]["plan_structure"]
        assert len(days) == 4
        assert len({d["focus"] for d in days}) == 4
        assert len({tuple(ex["name"] for ex in d["exercises"]) for d in days}) == 4

    today_wo = client.get("/api/v1/workouts/today", headers=h)
    assert today_wo.status_code == 200
    assert today_wo.json()["session"] is not None


def test_phase4_feature_flags_and_references_defaults(client, test_db_session):
    from app.core.feature_flags import is_enabled, list_flags

    db, _ = test_db_session
    flags = {f.key: f for f in list_flags(db)}
    assert {"smart_hydration_reminders", "wearable_health_sync", "form_lens_spike"} <= set(flags)
    assert is_enabled(db, "smart_hydration_reminders") is True
    assert is_enabled(db, "wearable_health_sync") is True
    assert is_enabled(db, "form_lens_spike") is False

    refs = client.get("/api/v1/health/scientific-references")
    assert refs.status_code == 200
    by_id = {r["id"]: r for r in refs.json()["references"]}
    assert {"maughan-bhi-2016", "acsm-progression-2009", "movenet-apache-2021"} <= set(by_id)
    assert "26702122" in by_id["maughan-bhi-2016"]["url"]
    assert "19204579" in by_id["acsm-progression-2009"]["url"]
    assert by_id["movenet-apache-2021"]["licence"] == "Apache-2.0"
