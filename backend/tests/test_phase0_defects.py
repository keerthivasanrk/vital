"""Phase 0 Track 2 defect regression tests (D1 verification providers & quality gates)."""

import base64
import io
import json

import httpx
import pytest
from PIL import Image, ImageFilter

from app.core.config import Settings
from app.core.errors import VitalAppError
from app.core.feature_flags import set_flag
from app.modules.verification.providers import (
    DEMO_NOTICE_TEXT,
    VisionFoodProvider,
    get_food_recognition_provider,
)


def _register_user(client, *, email: str, name: str = "Test User") -> tuple[str, dict[str, str], dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1995-05-10",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    return body["user_id"], {"Authorization": f"Bearer {body['access_token']}"}, body


def _make_sharp_two_tone_b64() -> str:
    img = Image.new("RGB", (128, 128), (40, 120, 200))
    for x in range(64, 128):
        for y in range(128):
            img.putpixel((x, y), (220, 200, 180))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _make_blurry_b64() -> str:
    img = Image.new("RGB", (128, 128), (40, 120, 200))
    for x in range(64, 128):
        for y in range(128):
            img.putpixel((x, y), (220, 200, 180))
    buf = io.BytesIO()
    img.filter(ImageFilter.GaussianBlur(radius=4)).save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _make_solid_b64(rgb: tuple[int, int, int]) -> str:
    img = Image.new("RGB", (128, 128), rgb)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


@pytest.mark.parametrize(
    ("case_name", "payload_b64", "expected_reason"),
    [
        ("non_image", base64.b64encode(b"this-is-plain-text-not-an-image-123456").decode("ascii"), "invalid_image_bytes"),
        ("dark", _make_solid_b64((10, 10, 10)), "too_dark"),
        ("overexposed", _make_solid_b64((252, 252, 252)), "overexposed"),
        ("flat", _make_solid_b64((120, 120, 120)), "flat_frame"),
        ("blurry", _make_blurry_b64(), "blurry"),
    ],
)
def test_d1_poor_quality_evidence_returns_review_required_and_no_fake_meal(
    client, case_name: str, payload_b64: str, expected_reason: str
):
    _, headers, _ = _register_user(client, email=f"d1_{case_name}@vital.in")
    sess = client.post(
        "/api/v1/verification/session",
        headers=headers,
        json={"activity_type": "eating_lunch", "device_integrity_ok": True},
    )
    assert sess.status_code == 201
    assert sess.json()["device_integrity_ok"] is False

    sub = client.post(
        "/api/v1/verification/submit",
        headers=headers,
        json={
            "session_id": sess.json()["session_id"],
            "nonce": sess.json()["nonce"],
            "capture_source": "in_app_camera",
            "image_base64": payload_b64,
        },
    )
    assert sub.status_code == 201
    ev = sub.json()
    assert ev["status"] == "review_required" and ev["detected_objects"] == []
    assert ev["ai_confidence"] < 0.45 and ev["quality_metrics"]["quality_ok"] is False
    assert ev["quality_metrics"]["failure_reason"] == expected_reason
    assert ev["is_demo"] is True and ev["leaderboard_verified"] is False and ev["created_at"].endswith("Z")

    rec = client.post("/api/v1/nutrition/food-recognition", headers=headers, json={"evidence_id": ev["evidence_id"]})
    assert rec.status_code == 200
    body = rec.json()
    assert body["status"] == "no_food_detected" and body["items"] == [] and body["candidates"] == []
    assert body["is_demo"] is True and len(body["guidance"]) > 10


def test_d1_providers_demo_flagging_prod_block_and_vision_strictness(client, test_db_session, monkeypatch):
    db, _ = test_db_session
    _, headers, _ = _register_user(client, email="d1_prov@vital.in")

    empty_rec = client.post("/api/v1/nutrition/food-recognition", headers=headers, json={})
    assert empty_rec.status_code == 200
    assert empty_rec.json()["status"] == "no_food_detected" and empty_rec.json()["items"] == []

    sess = client.post("/api/v1/verification/session", headers=headers, json={"activity_type": "eating_lunch"})
    sub = client.post(
        "/api/v1/verification/submit",
        headers=headers,
        json={
            "session_id": sess.json()["session_id"],
            "nonce": sess.json()["nonce"],
            "capture_source": "in_app_camera",
            "image_base64": _make_sharp_two_tone_b64(),
        },
    )
    ev = sub.json()
    assert ev["status"] == "evidence_accepted" and ev["is_demo"] is True
    assert ev["leaderboard_verified"] is False and ev["detected_objects"] == [] and ev["ai_confidence"] != 0.88

    demo_rec = client.post("/api/v1/nutrition/food-recognition", headers=headers, json={"evidence_id": ev["evidence_id"]})
    assert demo_rec.status_code == 200
    dbody = demo_rec.json()
    assert dbody["status"] == "ok" and dbody["is_demo"] is True
    assert dbody["provider_name"] == "demo" and dbody["demo_notice"] == DEMO_NOTICE_TEXT

    prod_settings = Settings(
        environment="production",
        secret_key="prod-secret-key-at-least-32-characters-long",
        razorpay_webhook_secret="rzp_live_123",
        revenuecat_webhook_auth="rc_live_123",
        cors_origins=["https://app.vital.in"],
        food_provider="usda_curated",
        billing_provider="razorpay",
        razorpay_key_id="rzp_live_key_123",
        razorpay_key_secret="rzp_live_key_sec_123",
        database_url="postgresql+psycopg://u:p@db.example.com:5432/vital",
    )
    prod_settings_demo = prod_settings.model_copy(update={"food_provider": "demo"})
    with pytest.raises(VitalAppError) as prod_err:
        get_food_recognition_provider(db, prod_settings_demo)
    assert prod_err.value.status_code == 503

    set_flag(db, "demo_food_provider", False, actor_id="admin")
    with pytest.raises(VitalAppError) as flag_err:
        get_food_recognition_provider(db, Settings(environment="development", food_provider="demo"))
    assert flag_err.value.status_code == 503
    set_flag(db, "demo_food_provider", True, actor_id="admin")

    vision_settings = Settings(
        environment="development",
        food_provider="vision",
        vision_api_key="sk-test-key",
        vision_api_base="https://vision.test/v1",
    )
    provider = get_food_recognition_provider(db, vision_settings)
    assert isinstance(provider, VisionFoodProvider)

    real_httpx_client = httpx.Client

    def _mock_client_factory(handler):
        def _make(*args, **kwargs):
            kwargs["transport"] = httpx.MockTransport(handler)
            return real_httpx_client(*args, **kwargs)
        return _make

    monkeypatch.setattr(httpx, "Client", _mock_client_factory(lambda req: httpx.Response(500, json={"error": "upstream down"})))
    with pytest.raises(VitalAppError) as vis_fail:
        provider.recognize(b"fake-img", None, {"quality_ok": True})
    assert vis_fail.value.status_code == 502

    valid_json = json.dumps({"status": "ok", "items": [{"label": "Dal Tadka", "confidence": 0.91}], "confidence": 0.91, "guidance": "Confirm serving size."})
    monkeypatch.setattr(
        httpx,
        "Client",
        _mock_client_factory(lambda req: httpx.Response(200, json={"choices": [{"message": {"content": valid_json}}]})),
    )
    outcome = provider.recognize(b"fake-img", None, {"quality_ok": True})
    assert outcome.status == "ok" and outcome.is_demo is False
    assert outcome.provider_name == "vision" and outcome.items[0].label == "Dal Tadka"
