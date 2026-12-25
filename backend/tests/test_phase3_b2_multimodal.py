"""Phase 3 Stage B2 tests: voice parse, barcode/OFF, label OCR, Photo Assist disposal, custom foods, admin moderation."""

import base64
import io

import httpx
from PIL import Image

from app.core.feature_flags import set_flag
from app.core.outbox import AuditLog
from app.core.storage import storage
from app.modules.identity.models import User
from app.modules.nutrition.barcode import OFF_ATTRIBUTION
from app.modules.verification.models import ActivityEvidence
from app.modules.verification.portion_tiers import estimate_portion_with_tier


def _reg(client, email: str, name: str = "B2 User") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email, "password": "StrongPassword123!", "display_name": name,
            "date_of_birth": "1995-04-12", "country": "IN", "timezone": "Asia/Kolkata", "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def _img_b64(solid: tuple[int, int, int] | None = None) -> str:
    img = Image.new("RGB", (128, 128), solid or (40, 120, 200))
    if solid is None:
        for x in range(64, 128):
            for y in range(128):
                img.putpixel((x, y), (220, 200, 180))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def test_voice_nl_parse_endpoint_en_and_hinglish(client):
    _, h = _reg(client, "voice_b2@vital.in")
    en = client.post(
        "/api/v1/nutrition/meals/parse",
        headers=h,
        json={"text": "two rotis, one katori dal tadka, half tbsp ghee and a glass of buttermilk", "language": "en-IN"},
    )
    assert en.status_code == 200, en.text
    eb = en.json()
    assert eb["needs_confirmation"] is True and eb["unmatched_segments"] == [] and eb["attribution"]
    by_name = {it["canonical_name"]: it for it in eb["parsed_items"]}
    assert {"Whole Wheat Roti", "Dal Tadka", "Desi Ghee", "Buttermilk (Chaas)"} <= set(by_name)
    assert by_name["Whole Wheat Roti"]["grams"] == 80.0 and by_name["Whole Wheat Roti"]["food_id"]
    assert by_name["Whole Wheat Roti"]["macros"]["protein_g"] > 0

    hi = client.post(
        "/api/v1/nutrition/meals/parse",
        headers=h,
        json={"text": "2 katori dal aur 2 roti ghee ke saath, 1 plate unicorn curry", "language": "hi-IN"},
    )
    assert hi.status_code == 200, hi.text
    hb = hi.json()
    assert hb["needs_confirmation"] is True and hb["unmatched_segments"] == ["1 plate unicorn curry"]
    hi_map = {it["canonical_name"]: it for it in hb["parsed_items"]}
    assert hi_map["Dal Tadka"]["quantity"] == 2.0 and hi_map["Dal Tadka"]["unit"] == "small_katori"
    assert hi_map["Whole Wheat Roti"]["grams"] == 80.0
    assert hi_map["Whole Wheat Roti"]["added_oil_g"] > 0 and hi_map["Whole Wheat Roti"]["calories"] > 240


def test_barcode_local_off_odbl_flag_and_errors(client, test_db_session, monkeypatch):
    db, _ = test_db_session
    _, h = _reg(client, "barcode_b2@vital.in")

    assert client.get("/api/v1/nutrition/foods/barcode/123", headers=h).status_code == 422
    local = client.get("/api/v1/nutrition/foods/barcode/8901262010016", headers=h)
    assert local.status_code == 200 and local.json()["cached"] is True
    assert local.json()["canonical_name"] == "Amul Taaza Toned Milk (Packaged)"

    set_flag(db, "open_food_facts_lookup", False, actor_id="test")
    assert client.get("/api/v1/nutrition/foods/barcode/8901234567890", headers=h).status_code == 404
    set_flag(db, "open_food_facts_lookup", True, actor_id="test")

    calls: list[str] = []

    def _mock_httpx_get(url: str, headers=None, timeout=None):
        calls.append((headers or {}).get("User-Agent", ""))
        req = httpx.Request("GET", url)
        if url.endswith("00000000.json"):
            return httpx.Response(200, request=req, json={"status": 0})
        if url.endswith("99999999.json"):
            return httpx.Response(200, request=req, json={"status": 1, "product": {"product_name": "Bad", "nutriments": {"energy-kcal_100g": 500, "proteins_100g": 90, "carbohydrates_100g": 50}}})
        return httpx.Response(200, request=req, json={
            "status": 1,
            "product": {
                "product_name": "MTR Masala Oats", "serving_quantity": 40,
                "nutriments": {"energy-kcal_100g": 385, "proteins_100g": 11.2, "carbohydrates_100g": 64.0, "fat_100g": 8.4, "fiber_100g": 9.0, "sodium_100g": 0.42},
            },
        })

    monkeypatch.setattr(httpx, "get", _mock_httpx_get)
    assert client.get("/api/v1/nutrition/foods/barcode/00000000", headers=h).status_code == 404
    assert client.get("/api/v1/nutrition/foods/barcode/99999999", headers=h).status_code == 422

    off_hit = client.get("/api/v1/nutrition/foods/barcode/8901234567890", headers=h)
    assert off_hit.status_code == 200, off_hit.text
    body = off_hit.json()
    assert body["cached"] is False and body["source_attribution"] == OFF_ATTRIBUTION
    assert body["canonical_name"] == "MTR Masala Oats" and body["calories_per_100g"] == 385.0
    assert any(ua.startswith("VITAL/1.0") for ua in calls)

    cached_hit = client.get("/api/v1/nutrition/foods/barcode/8901234567890", headers=h)
    assert cached_hit.status_code == 200 and cached_hit.json()["cached"] is True
    assert len(calls) == 3


def test_label_ocr_parser_fssai_and_usda(client):
    _, h = _reg(client, "ocr_b2@vital.in")
    fssai = client.post(
        "/api/v1/nutrition/foods/ocr-parse",
        headers=h,
        json={"raw_text": "NUTRITION INFORMATION\nServing Size: 30 g\nPer 100g | Per Serve (30g)\nEnergy (kcal): 450 | 135\nProtein (g): 10.0 | 3.0\nCarbohydrate (g): 65.0 | 19.5\nTotal Sugars (g): 12.0 | 3.6\nDietary Fibre (g): 6.5 | 1.95\nTotal Fat (g): 16.0 | 4.8\nSaturated Fat (g): 4.0 | 1.2\nSodium (mg): 320 | 96\nIron (mg): 3.2 | 0.96\nCalcium (mg): 140 | 42"},
    )
    assert fssai.status_code == 200
    fb = fssai.json()
    assert fb["needs_confirmation"] is True and fb["basis"] == "per_100g" and fb["extracted_fields_count"] == 11
    assert fb["calories"] == 450.0 and fb["fat_g"] == 16.0 and fb["saturated_fat_g"] == 4.0 and fb["sodium_mg"] == 320.0
    assert fb["confidence_flags"]["overall_confidence"] == "high"

    usda = client.post(
        "/api/v1/nutrition/foods/ocr-parse",
        headers=h,
        json={"raw_text": "Nutrition Facts\nServing size 2/3 cup (50g)\nCalories 200\nTotal Fat 6g\nSaturated Fat 1g\nSodium 160mg\nTotal Carbohydrate 30g\nDietary Fiber 4g\nTotal Sugars 5g\nProtein 7g\nCalcium 100mg 8%\nIron 2mg 10%"},
    )
    assert usda.status_code == 200
    ub = usda.json()
    assert ub["basis"] == "per_serving" and ub["serving_size_g"] == 50.0
    assert ub["calories"] == 200.0 and ub["per_100g"]["calories_per_100g"] == 400.0 and ub["per_100g"]["sodium_mg_per_100g"] == 320.0


def test_photo_assist_tiers_and_transient_disposal(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, h = _reg(client, "photo_b2@vital.in")

    sm = estimate_portion_with_tier(0.82, "small_katori", 0.85, "small")
    md = estimate_portion_with_tier(0.82, "small_katori", 0.85, "medium")
    lg = estimate_portion_with_tier(0.82, "small_katori", 0.85, "large")
    pr = estimate_portion_with_tier(0.82, "small_katori", 0.85, "medium", personalized_g=160.0)
    assert sm.low_g <= sm.est_g <= sm.high_g and sm.est_g < md.est_g < lg.est_g
    assert sm.tier_label == "small_portion" and md.tier_label == "standard_portion" and lg.tier_label == "generous_portion"
    assert pr.tier_label == "personalized" and pr.est_g == 160.0

    def _upload(solid=None):
        s = client.post("/api/v1/verification/session", headers=h, json={"activity_type": "eating_lunch"}).json()
        return client.post(
            "/api/v1/verification/submit", headers=h,
            json={"session_id": s["session_id"], "nonce": s["nonce"], "capture_source": "in_app_camera", "image_base64": _img_b64(solid)},
        ).json()

    ev_temp = _upload()
    rec_temp = client.post(
        "/api/v1/nutrition/food-recognition", headers=h,
        json={"evidence_id": ev_temp["evidence_id"], "save_evidence": False, "portion_tier": "large"},
    )
    assert rec_temp.status_code == 200
    rt = rec_temp.json()
    assert rt["mode"] == "photo_assist" and rt["mode_badge"] == "Photo Assist (Manual Confirm)"
    assert rt["manual_confirm_required"] is True and rt["photo_retained"] is False and rt["is_estimated"] is True
    assert rt["transient_disposed"] is True and rt["items"][0]["portion_tier"] == "generous_portion"
    assert client.get(ev_temp["signed_media_url"]).status_code == 404

    ev_bad = _upload(solid=(10, 10, 10))
    rec_bad = client.post("/api/v1/nutrition/food-recognition", headers=h, json={"evidence_id": ev_bad["evidence_id"], "save_evidence": False})
    assert rec_bad.status_code == 200 and rec_bad.json()["status"] == "no_food_detected" and rec_bad.json()["transient_disposed"] is True

    ev_keep = _upload()
    rec_keep = client.post("/api/v1/nutrition/food-recognition", headers=h, json={"evidence_id": ev_keep["evidence_id"], "save_evidence": True})
    assert rec_keep.status_code == 200 and rec_keep.json()["photo_retained"] is True and rec_keep.json()["transient_disposed"] is False
    assert client.get(ev_keep["signed_media_url"]).status_code == 200

    with SessionLocal() as db:
        assert db.get(ActivityEvidence, ev_temp["evidence_id"]) is None
        assert db.get(ActivityEvidence, ev_bad["evidence_id"]) is None
        ev_keep_row = db.get(ActivityEvidence, ev_keep["evidence_id"])
        assert ev_keep_row is not None
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == uid, AuditLog.action == "TRANSIENT_EVIDENCE_DISPOSED").count() == 2
        stored_files = [p.name for p in (storage.base_path / storage.evidence_bucket / "users" / uid).glob("*")]
        assert len(stored_files) == 1 and ev_keep_row.storage_key.endswith(stored_files[0])

    set_flag(test_db_session[0], "photo_food_assist_only", False, actor_id="test")
    est_mode = client.post("/api/v1/nutrition/food-recognition", headers=h, json={"detected_hints": ["rice"]}).json()
    assert est_mode["mode"] == "assisted_estimate" and est_mode["manual_confirm_required"] is True


def test_custom_food_isolation_error_report_and_admin_moderation_rbac(client, test_db_session):
    _, SessionLocal = test_db_session
    _, h_a = _reg(client, "creator_b2@vital.in", "Creator")
    _, h_b = _reg(client, "other_b2@vital.in", "Other")
    mod_id, h_mod = _reg(client, "mod_b2@vital.in", "Mod")
    with SessionLocal() as db:
        db.get(User, mod_id).role = "moderator"
        db.commit()

    bad = client.post("/api/v1/nutrition/foods/custom", headers=h_a, json={"canonical_name": "Bad Macro", "calories_per_100g": 50, "protein_g_per_100g": 30, "carbs_g_per_100g": 30, "fat_g_per_100g": 20})
    assert bad.status_code == 422

    created = client.post(
        "/api/v1/nutrition/foods/custom", headers=h_a,
        json={"canonical_name": "Homemade Besan Ladoo", "category": "snacks", "calories_per_100g": 450, "protein_g_per_100g": 10, "carbs_g_per_100g": 52, "fat_g_per_100g": 22, "fibre_g_per_100g": 4, "dietary_tags": ["vegetarian", "jain_safe"]},
    )
    assert created.status_code == 201, created.text
    cid = created.json()["id"]
    assert created.json()["verified"] is False and created.json()["moderation_status"] == "pending"

    assert any(f["id"] == cid for f in client.get("/api/v1/nutrition/foods/search?q=Besan%20Ladoo", headers=h_a).json()["items"])
    assert any(f["id"] == cid for f in client.get("/api/v1/nutrition/offline-catalog", headers=h_a).json()["foods"])
    assert client.get(f"/api/v1/nutrition/foods/{cid}", headers=h_a).status_code == 200
    assert all(f["id"] != cid for f in client.get("/api/v1/nutrition/foods/search?q=Besan%20Ladoo", headers=h_b).json()["items"])
    assert all(f["id"] != cid for f in client.get("/api/v1/nutrition/offline-catalog").json()["foods"])
    assert client.get(f"/api/v1/nutrition/foods/{cid}", headers=h_b).status_code == 404
    assert client.get(f"/api/v1/nutrition/foods/{cid}", headers=h_mod).status_code == 200

    dal = next(i for i in client.get("/api/v1/nutrition/foods/search?q=Dal%20Tadka").json()["items"] if i["canonical_name"] == "Dal Tadka")
    rep = client.post(
        f"/api/v1/nutrition/foods/{dal['id']}/report-error", headers=h_b,
        json={"issue_type": "nutrition_value", "description": "Protein should be 7.2g per 100g.", "suggested_correction": {"protein_g_per_100g": 7.2}},
    )
    assert rep.status_code == 201 and rep.json()["status"] == "open"
    rid = rep.json()["id"]

    assert client.get("/api/v1/admin/nutrition/queue", headers=h_b).status_code == 403
    assert client.post(f"/api/v1/admin/nutrition/reports/{rid}/resolve", headers=h_b, json={"action": "dismissed"}).status_code == 403
    assert client.post(f"/api/v1/admin/nutrition/foods/{cid}/moderate", headers=h_b, json={"decision": "approve"}).status_code == 403

    q = client.get("/api/v1/admin/nutrition/queue", headers=h_mod)
    assert q.status_code == 200 and q.json()["counts"]["open_reports"] == 1 and q.json()["counts"]["pending_foods"] == 1
    res = client.post(f"/api/v1/admin/nutrition/reports/{rid}/resolve", headers=h_mod, json={"action": "resolved_updated", "protein_g_per_100g": 7.2, "resolution_note": "Verified INDB update"})
    assert res.status_code == 200 and res.json()["status"] == "resolved_updated"
    assert client.get(f"/api/v1/nutrition/foods/{dal['id']}").json()["protein_g_per_100g"] == 7.2

    mod_ok = client.post(f"/api/v1/admin/nutrition/foods/{cid}/moderate", headers=h_mod, json={"decision": "approve", "note": "Verified recipe macros"})
    assert mod_ok.status_code == 200 and mod_ok.json()["verified"] is True and mod_ok.json()["moderation_status"] == "approved"
    assert any(f["id"] == cid for f in client.get("/api/v1/nutrition/foods/search?q=Besan%20Ladoo", headers=h_b).json()["items"])

    rej = client.post(f"/api/v1/admin/nutrition/foods/{cid}/moderate", headers=h_mod, json={"decision": "reject", "note": "Duplicate"})
    assert rej.status_code == 200 and rej.json()["moderation_status"] == "rejected"
    assert all(f["id"] != cid for f in client.get("/api/v1/nutrition/foods/search?q=Besan%20Ladoo", headers=h_a).json()["items"])

    with SessionLocal() as db:
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == mod_id, AuditLog.action == "ADMIN_FOOD_REPORT_RESOLVED").count() == 1
        assert db.query(AuditLog).filter(AuditLog.actor_user_id == mod_id, AuditLog.action == "ADMIN_FOOD_MODERATED").count() == 2
