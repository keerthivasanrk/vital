"""Phase 7 Stage B2 tests: Verification anti-cheat, admin fraud signals, tone lint, and XP simulation."""

import base64
import io
import sys
from pathlib import Path
from typing import Any

from PIL import Image, PngImagePlugin

from app.core.outbox import AuditLog
from app.modules.identity.models import User
from app.modules.verification.anti_cheat import (
    check_exif_tamper_signals,
    check_sensor_plausibility,
)
from app.modules.verification.models import FraudSignal

_CI_DIR = Path(__file__).resolve().parents[2] / "scripts" / "ci"
if str(_CI_DIR) not in sys.path:
    sys.path.insert(0, str(_CI_DIR))

from check_tone_copy_lint import run_tone_copy_lint, scan_text_for_tone_violations  # noqa: E402
from simulate_xp_economy import run_xp_economy_simulation  # noqa: E402


def _reg(client, email: str, name: str) -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1995-05-14",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _make_pattern_bytes(seed: int = 0, *, software_exif: str | None = None, png_comment: str | None = None) -> bytes:
    img = Image.new("RGB", (128, 128), (30, 80, 140))
    step = 8 + (seed % 7) * 4
    flip = (seed // 7) % 2
    for x in range(128):
        for y in range(128):
            val = ((x + seed * 11) // step + ((y + seed * 5) // step if seed % 2 else 0)) % 2
            if val ^ flip:
                img.putpixel((x, y), (225, 200, 90))
            elif (x * (seed + 3) + y * 5) % 19 < 4:
                img.putpixel((x, y), (180, 60, 120))
    buf = io.BytesIO()
    if png_comment is not None:
        meta = PngImagePlugin.PngInfo()
        meta.add_text("Software", png_comment)
        img.save(buf, format="PNG", pnginfo=meta)
    elif software_exif is not None:
        exif = img.getexif()
        exif[0x0131] = software_exif
        img.save(buf, format="JPEG", exif=exif.tobytes())
    else:
        img.save(buf, format="JPEG")
    return buf.getvalue()


def _submit_capture(
    client,
    headers: dict[str, str],
    raw_bytes: bytes,
    *,
    activity_type: str = "walking",
    sensor_metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    sess = client.post("/api/v1/verification/session", headers=headers, json={"activity_type": activity_type}).json()
    res = client.post(
        "/api/v1/verification/submit",
        headers=headers,
        json={
            "session_id": sess["session_id"],
            "nonce": sess["nonce"],
            "capture_source": "in_app_camera",
            "image_base64": base64.b64encode(raw_bytes).decode("ascii"),
            "sensor_metadata": sensor_metadata or {},
        },
    )
    assert res.status_code == 201, res.text
    return res.json()


def test_cross_user_phash_velocity_burst_and_admin_fraud_queue(client, test_db_session):
    _, SessionLocal = test_db_session
    _, h_a = _reg(client, "ac_user_a@vital.in", "UserA")
    _, h_b = _reg(client, "ac_user_b@vital.in", "UserB")
    _, h_c = _reg(client, "ac_user_c@vital.in", "UserC")
    mod_id, _ = _reg(client, "ac_mod@vital.in", "ModAC")
    with SessionLocal() as db:
        mod = db.get(User, mod_id)
        assert mod is not None
        mod.role = "moderator"
        db.commit()
    mod_tok = client.post("/api/v1/auth/login", json={"email": "ac_mod@vital.in", "password": "StrongPassword123!"}).json()["access_token"]
    h_mod = {"Authorization": f"Bearer {mod_tok}"}

    shared_bytes = _make_pattern_bytes(seed=1)
    first = _submit_capture(client, h_a, shared_bytes)
    assert first["status"] == "evidence_accepted"

    reused = _submit_capture(client, h_b, shared_bytes)
    assert reused["status"] == "review_required" and reused["leaderboard_verified"] is False

    # 6 distinct submissions accepted; 7th within 15 min triggers velocity_burst
    for idx in range(6):
        ok_ev = _submit_capture(client, h_c, _make_pattern_bytes(seed=10 + idx))
        assert ok_ev["status"] == "evidence_accepted"
    burst_ev = _submit_capture(client, h_c, _make_pattern_bytes(seed=17))
    assert burst_ev["status"] == "review_required" and burst_ev["leaderboard_verified"] is False

    with SessionLocal() as db:
        assert db.query(FraudSignal).filter_by(evidence_id=reused["evidence_id"], signal_type="cross_user_duplicate_hash").count() == 1
        assert db.query(FraudSignal).filter_by(evidence_id=burst_ev["evidence_id"], signal_type="velocity_burst").count() == 1

    assert client.get("/api/v1/admin/verification/fraud-signals", headers=h_a).status_code == 403
    q_cross = client.get("/api/v1/admin/verification/fraud-signals?signal_type=cross_user_duplicate_hash", headers=h_mod)
    assert q_cross.status_code == 200 and q_cross.json()["total"] == 1
    sig_id = q_cross.json()["items"][0]["id"]
    assert q_cross.json()["items"][0]["acknowledged"] is False

    ack = client.post(
        f"/api/v1/admin/verification/fraud-signals/{sig_id}/acknowledge",
        headers=h_mod,
        json={"note": "Confirmed duplicate reuse"},
    )
    assert ack.status_code == 200 and ack.json()["acknowledged"] is True
    assert client.get("/api/v1/admin/verification/fraud-signals?acknowledged=true", headers=h_mod).json()["total"] >= 1
    assert client.post("/api/v1/admin/verification/fraud-signals/missing-sig/acknowledge", headers=h_mod).status_code == 404
    with SessionLocal() as db:
        assert db.query(AuditLog).filter_by(action="FRAUD_SIGNAL_ACKNOWLEDGED", target_id=sig_id).count() == 1


def test_sensor_plausibility_and_exif_tamper_signals(client, test_db_session):
    _, SessionLocal = test_db_session
    _, h = _reg(client, "ac_sensor@vital.in", "SensorUser")

    assert check_sensor_plausibility("walking", {"steps": 45000, "duration_minutes": 20}).signal_type == "implausible_velocity"
    assert check_sensor_plausibility("running", {"distance_km": -2.0}).signal_type == "implausible_velocity"
    assert check_sensor_plausibility("cycling", {"cadence": -5}).signal_type == "implausible_velocity"
    assert check_sensor_plausibility("gym", {"heart_rate": -1}).signal_type == "implausible_velocity"
    assert check_sensor_plausibility("running", {"distance_km": 40.0, "duration_minutes": 25.0}).signal_type == "implausible_velocity"
    assert check_sensor_plausibility("walking", {"steps": 6500, "duration_minutes": 50, "heart_rate": 124}) is None

    clean_bytes = _make_pattern_bytes(seed=30)
    ps_bytes = _make_pattern_bytes(seed=31, software_exif="Adobe Photoshop 2026")
    snip_png = _make_pattern_bytes(seed=32, png_comment="Windows Snipping Tool Screenshot")
    assert check_exif_tamper_signals(clean_bytes) is None
    assert check_exif_tamper_signals(ps_bytes).signal_type == "screenshot_suspected"
    assert check_exif_tamper_signals(snip_png).signal_type == "screenshot_suspected"

    ev_sensor = _submit_capture(client, h, clean_bytes, sensor_metadata={"steps": 42000, "duration_minutes": 15})
    ev_exif = _submit_capture(client, h, ps_bytes)
    assert ev_sensor["status"] == "review_required" and ev_exif["status"] == "review_required"

    with SessionLocal() as db:
        assert db.query(FraudSignal).filter_by(evidence_id=ev_sensor["evidence_id"], signal_type="implausible_velocity").count() == 1
        assert db.query(FraudSignal).filter_by(evidence_id=ev_exif["evidence_id"], signal_type="screenshot_suspected").count() == 1


def test_tone_copy_lint_and_30day_xp_economy_simulation_gates():
    violations, scanned = run_tone_copy_lint()
    assert scanned >= 50 and violations == [], f"Unexpected tone violations: {violations}"
    assert scan_text_for_tone_violations("Streak broken! Hurry, last chance to save it")
    assert scan_text_for_tone_violations("You earned a cheat meal today")
    assert scan_text_for_tone_violations("Planned rest counts at 100% — zero shame.") == []

    sim = run_xp_economy_simulation(days=30)
    assert sim.passed is True and sim.exploits_detected == 0
    assert sim.healthy_max_daily_xp <= sim.theoretical_daily_ceiling
    assert sim.bot_max_daily_xp <= sim.theoretical_daily_ceiling
    assert sim.velocity_bursts_blocked >= 120
    assert sim.replay_attempts_blocked >= 60
    assert sim.duplicate_daily_drops_blocked >= 90
