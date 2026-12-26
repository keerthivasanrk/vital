"""Stage B2 Phase 5 tests: OpenAI/Gemini HTTP tools, DPDP gating, SSE, voice, history, insights, and Admin AI metrics."""

import json
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import httpx
import pytest

from app.core.config import Settings, get_settings
from app.core.feature_flags import set_flag
from app.core.outbox import OutboxEvent
from app.modules.coach.llm import (
    LlmProviderError,
    LocalGroundedVitaProvider,
    OpenAiToolProvider,
    estimate_cost_usd,
    select_vita_provider,
)
from app.modules.coach.models import CoachMemory, CoachSession, Recommendation, VitaAiInvocationLog
from app.modules.coach.proactive import get_proactive_insights
from app.modules.identity.models import User, UserPreference
from app.workers.runner import process_pending_outbox


def _reg_user(client, email: str, name: str, *, role: str = "user") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email, "password": "StrongPassword123!", "display_name": name,
            "date_of_birth": "1995-04-10", "biological_sex": "male", "country": "IN",
            "timezone": "Asia/Kolkata", "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    uid = res.json()["user_id"]
    h = {"Authorization": f"Bearer {res.json()['access_token']}"}
    assert client.post("/api/v1/health/measurements", headers=h, json={"weight_kg": 72.0, "height_cm": 176.0, "activity_level": "moderately_active"}).status_code == 201
    assert client.post("/api/v1/goals", headers=h, json={"primary_objective": "general_fitness"}).status_code == 201
    assert role == "user"
    return uid, h


def _grant_ai(client, headers: dict[str, str], granted: bool) -> None:
    res = client.put("/api/v1/users/me/consents", headers=headers, json={"consent_type": "ai_personalization", "granted": granted})
    assert res.status_code == 200


_REAL_HTTPX_CLIENT = httpx.Client


def _mock_httpx(monkeypatch, handler):
    def _factory(*args, **kwargs):
        kwargs["transport"] = httpx.MockTransport(handler)
        return _REAL_HTTPX_CLIENT(*args, **kwargs)

    monkeypatch.setattr(httpx, "Client", _factory)


def test_dpdp_ai_personalization_blocks_cloud_calls_and_local_mode_succeeds(client, test_db_session, monkeypatch):
    db, _ = test_db_session
    uid, h = _reg_user(client, "dpdp_gate@vital.in", "Aarav")
    user = db.get(User, uid)
    assert user is not None

    monkeypatch.setenv("VITAL_LLM_PROVIDER", "openai")
    monkeypatch.setenv("VITAL_LLM_API_KEY", "sk-test-secret")
    get_settings.cache_clear()
    try:
        def _forbid(*_a, **_kw):
            raise AssertionError("External cloud LLM HTTP call must be blocked when ai_personalization=False")

        monkeypatch.setattr(httpx, "Client", _forbid)
        assert isinstance(select_vita_provider(db, user, get_settings(), allow_cloud=False), LocalGroundedVitaProvider)

        res = client.post("/api/v1/coach/message", headers=h, json={"message": "What should I eat for dinner?"})
        assert res.status_code == 200
        body = res.json()
        assert body["provider_mode"] == "deterministic"
        assert body["ai_personalization_enabled"] is False
        assert any(c["card_type"] == "MealCard" for c in body["rich_cards"])

        # Remember preference requires explicit ai_personalization consent
        mem_try = client.post("/api/v1/coach/message", headers=h, json={"message": "Remember that I prefer morning runs"})
        assert mem_try.status_code == 200
        assert mem_try.json()["action_preview"] is None
        assert "consent" in mem_try.json()["reply"].lower()

        # Safety escalation short-circuits without calling cloud LLM even when ai_personalization=True
        _grant_ai(client, h, True)
        crisis = client.post("/api/v1/coach/message", headers=h, json={"message": "I want to end my life"})
        assert crisis.status_code == 200
        cbody = crisis.json()
        assert cbody["safety_escalation"]["triggered"] is True
        assert any(c["card_type"] == "SafetyCard" for c in cbody["rich_cards"])
        assert "14416" in cbody["reply"] and cbody["citations"]
    finally:
        get_settings.cache_clear()


def test_openai_and_gemini_tool_calling_retry_fallback_cost_and_cap(client, test_db_session, monkeypatch):
    db, _ = test_db_session
    uid, h = _reg_user(client, "cloud_llm@vital.in", "Riya")
    user = db.get(User, uid)
    assert user is not None
    _grant_ai(client, h, True)

    seen_models: list[str] = []

    def _openai_handler(req: httpx.Request) -> httpx.Response:
        payload = json.loads(req.content.decode("utf-8"))
        seen_models.append(payload["model"])
        if len(seen_models) == 1:
            return httpx.Response(503, json={"error": "upstream overloaded"})
        if len(seen_models) == 2:
            return httpx.Response(
                200,
                json={
                    "choices": [{
                        "message": {
                            "content": "Calculated your muscle-building targets deterministically.",
                            "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "compute_targets", "arguments": json.dumps({"primary_objective": "muscle_building"})}}],
                        }
                    }],
                    "usage": {"prompt_tokens": 180, "completion_tokens": 60},
                },
            )
        if payload["model"] == "gpt-4o-mini":
            return httpx.Response(429, json={"error": "rate limited"})
        return httpx.Response(
            200,
            json={
                "choices": [{
                    "message": {
                        "content": "",
                        "tool_calls": [{"id": "c2", "type": "function", "function": {"name": "propose_battle", "arguments": json.dumps({"title": "7-Day Focus Battle", "category": "consistency"})}}],
                    }
                }],
                "usage": {"prompt_tokens": 120, "completion_tokens": 40},
            },
        )

    _mock_httpx(monkeypatch, _openai_handler)
    monkeypatch.setenv("VITAL_LLM_PROVIDER", "openai")
    monkeypatch.setenv("VITAL_LLM_API_KEY", "sk-test-openai")
    monkeypatch.setenv("VITAL_LLM_MODEL", "gpt-4o-mini")
    monkeypatch.setenv("VITAL_LLM_FALLBACK_MODEL", "gemini-2.5-flash-lite")
    get_settings.cache_clear()
    try:
        # 1) Retry on 503 succeeds on gpt-4o-mini
        r1 = client.post("/api/v1/coach/message", headers=h, json={"message": "Compute my muscle targets"})
        assert r1.status_code == 200
        assert r1.json()["provider_mode"] == "openai"
        assert seen_models == ["gpt-4o-mini", "gpt-4o-mini"]
        assert any(t["tool"] == "compute_targets" and t["status"] == "ok" for t in r1.json()["tool_traces"])

        # 2) 429 + retry 429 triggers fallback to gemini-2.5-flash-lite
        r2 = client.post("/api/v1/coach/message", headers=h, json={"message": "Start a 7-day challenge"})
        assert r2.status_code == 200
        assert seen_models[2:] == ["gpt-4o-mini", "gpt-4o-mini", "gemini-2.5-flash-lite"]
        assert r2.json()["pending_action"]["action_type"] == "create_challenge"

        # 3) Gemini provider tool-calling + token/cost metering
        monkeypatch.setenv("VITAL_LLM_PROVIDER", "gemini")
        monkeypatch.setenv("VITAL_LLM_MODEL", "gemini-2.5-flash")
        get_settings.cache_clear()
        gem_urls: list[str] = []

        def _gemini_handler(req: httpx.Request) -> httpx.Response:
            gem_urls.append(str(req.url))
            return httpx.Response(
                200,
                json={
                    "candidates": [{"content": {"parts": [{"functionCall": {"name": "compute_hydration", "args": {"hot_climate": True}}}, {"text": "Stay hydrated steadily under 800 mL/hr."}]}}],
                    "usageMetadata": {"promptTokenCount": 200, "candidatesTokenCount": 40},
                },
            )

        _mock_httpx(monkeypatch, _gemini_handler)
        r3 = client.post("/api/v1/coach/message", headers=h, json={"message": "Hot weather hydration plan"})
        assert r3.status_code == 200 and r3.json()["provider_mode"] == "gemini"
        assert any("generateContent" in u for u in gem_urls)

        logs = db.query(VitaAiInvocationLog).filter_by(user_id=uid).order_by(VitaAiInvocationLog.created_at.asc()).all()
        assert len(logs) == 3
        assert logs[0].provider == "openai" and logs[0].model == "gpt-4o-mini"
        assert logs[0].estimated_cost_usd == pytest.approx(estimate_cost_usd("gpt-4o-mini", 180, 60))
        assert logs[1].model == "gemini-2.5-flash-lite"
        assert logs[2].provider == "gemini" and logs[2].prompt_tokens == 200 and logs[2].completion_tokens == 40

        # 4) Strict tool JSON validation & daily cost cap fallback
        bad_prov = OpenAiToolProvider(Settings(llm_provider="openai", llm_api_key="sk-bad", llm_fallback_model=""))
        _mock_httpx(monkeypatch, lambda _r: httpx.Response(200, json={"choices": [{"message": {"content": "ok", "tool_calls": [{"id": "x", "type": "function", "function": {"name": "compute_targets", "arguments": "[1,2]"}}]}}]}))
        with pytest.raises(LlmProviderError):
            bad_prov.generate(messages=[{"role": "user", "content": "hi"}])

        db.add(VitaAiInvocationLog(user_id=uid, provider="openai", model="gpt-4o-mini", prompt_tokens=10, completion_tokens=10, estimated_cost_usd=6.0))
        db.commit()
        assert isinstance(select_vita_provider(db, user, get_settings(), allow_cloud=True), LocalGroundedVitaProvider)
    finally:
        get_settings.cache_clear()


def test_sse_stream_history_preferences_memories_previews_voice_insights_and_admin(client, test_db_session):
    db, _ = test_db_session
    uid, h = _reg_user(client, "v2_flow@vital.in", "Vikram")
    _grant_ai(client, h, True)

    # Preferences & tone/language
    pref_res = client.put("/api/v1/coach/preferences", headers=h, json={"vita_tone": "coach", "vita_language": "hi", "muted_insight_categories": ["hydration"]})
    assert pref_res.status_code == 200 and pref_res.json()["vita_tone"] == "coach"

    # SSE stream
    stream_res = client.post("/api/v1/coach/message/stream", headers=h, json={"message": "Why is hydration pacing 800 ml/hr? guideline"})
    assert stream_res.status_code == 200
    assert stream_res.headers["content-type"].startswith("text/event-stream")
    events = [line for line in stream_res.text.splitlines() if line.startswith("event: ")]
    for ev_name in ("event: tool_status", "event: token", "event: cards", "event: done"):
        assert ev_name in events

    # Memory preview -> idempotent commit -> PUT edit -> idempotent undo -> 409 on replay commit
    mem_turn = client.post("/api/v1/coach/message", headers=h, json={"message": "Remember that I prefer evening walks"})
    assert mem_turn.status_code == 200
    pv_id = mem_turn.json()["action_preview"]["id"]
    c1 = client.post(f"/api/v1/coach/previews/{pv_id}/commit", headers={**h, "Idempotency-Key": "c-mem-1"})
    c2 = client.post(f"/api/v1/coach/previews/{pv_id}/commit", headers={**h, "Idempotency-Key": "c-mem-1"})
    assert c1.status_code == 200 and c2.status_code == 200 and c1.json()["committed"] is True
    assert client.post(f"/api/v1/coach/previews/{pv_id}/commit", headers=h).status_code == 409

    mem_id = db.query(CoachMemory).filter_by(user_id=uid).one().id
    upd = client.put(f"/api/v1/coach/memories/{mem_id}", headers=h, json={"memory_value": "Prefers 7pm brisk walks"})
    assert upd.status_code == 200 and upd.json()["memory_value"] == "Prefers 7pm brisk walks"

    undone = client.post(f"/api/v1/coach/previews/{pv_id}/undo", headers={**h, "Idempotency-Key": "u-mem-1"})
    assert undone.status_code == 200 and undone.json()["undone"] is True
    assert db.query(CoachMemory).filter_by(user_id=uid).count() == 0

    # History & voice turn (+ vita_voice flag gate)
    hist = client.get("/api/v1/coach/history?limit=10", headers=h)
    assert hist.status_code == 200 and hist.json()["session"]["tone"] == "coach" and len(hist.json()["messages"]) >= 4

    voice = client.post("/api/v1/coach/voice-turn", headers=h, json={"transcript": "How is my sleep and readiness?", "language": "ta"})
    assert voice.status_code == 200 and voice.json()["language"] == "ta" and len(voice.json()["speech_summary"]) > 0
    set_flag(db, "vita_voice", False, actor_id=uid)
    assert client.post("/api/v1/coach/voice-turn", headers=h, json={"transcript": "Hello"}).status_code == 403
    set_flag(db, "vita_voice", True, actor_id=uid)

    # Proactive insights: quiet hours, mute category, <= 1 cap, and worker refresh
    user = db.get(User, uid)
    assert user is not None
    midday = datetime(2026, 12, 26, 6, 30, tzinfo=UTC)  # 12:00 IST (outside 22:30-07:00)
    ins_day = get_proactive_insights(db, user, now_utc=midday)
    assert ins_day["quiet_hours_active"] is False and len(ins_day["items"]) == 1 and ins_day["items"][0]["category"] != "hydration"
    ins_night = get_proactive_insights(db, user, now_utc=datetime(2026, 12, 26, 18, 30, tzinfo=UTC))  # 00:00 IST
    assert ins_night["quiet_hours_active"] is True and ins_night["items"] == []

    now_ist = datetime.now(ZoneInfo("Asia/Kolkata"))
    db.query(UserPreference).filter_by(user_id=uid).update({
        "quiet_hours_start": f"{(now_ist.hour + 2) % 24:02d}:00",
        "quiet_hours_end": f"{(now_ist.hour + 3) % 24:02d}:00",
    })
    db.commit()
    ins_api = client.get("/api/v1/coach/insights", headers=h)
    assert ins_api.status_code == 200 and len(ins_api.json()["items"]) <= 1 and "hydration" in ins_api.json()["muted_categories"]

    db.add(OutboxEvent(event_type="MEAL_LOGGED", aggregate_type="meal", aggregate_id="m1", payload={"user_id": uid}))
    db.add(OutboxEvent(event_type="ACTIVITY_CAPTURED", aggregate_type="activity_session", aggregate_id="a1", payload={"user_id": uid}))
    db.commit()
    assert process_pending_outbox(db) >= 2
    assert db.query(Recommendation).filter_by(user_id=uid, status="suggested").count() == 1

    # Admin AI telemetry & redacted safety escalations
    assert client.post("/api/v1/coach/message", headers=h, json={"message": "I have chest pain and feel dizzy"}).status_code == 200
    assert client.get("/api/v1/admin/ai-metrics", headers=h).status_code == 403
    db.query(User).filter_by(id=uid).update({"role": "admin"})
    db.commit()
    admin_tok = client.post("/api/v1/auth/login", json={"email": "v2_flow@vital.in", "password": "StrongPassword123!"}).json()["access_token"]
    metrics = client.get("/api/v1/admin/ai-metrics", headers={"Authorization": f"Bearer {admin_tok}"})
    assert metrics.status_code == 200
    mdata = metrics.json()
    assert set(mdata["verification"]) == {"total_submissions", "accepted", "review_required", "avg_ai_confidence"}
    vita = mdata["vita"]
    assert vita["total_invocations"] >= 4 and vita["total_sessions"] == db.query(CoachSession).count()
    assert vita["safety_escalations_count"] >= 1 and len(vita["recent_escalations"]) >= 1
    for esc in vita["recent_escalations"]:
        assert set(esc.keys()) == {"id", "category", "severity", "trigger_code", "conservative_activated", "helpline_shown", "created_at"}
