"""Phase 0 Track 1 WebSocket authentication and CORS allowlist tests."""

import pytest
from starlette.websockets import WebSocketDisconnect

from app.core.config import get_settings


def test_websocket_live_requires_valid_jwt_and_cors_restricted(client):
    with (
        pytest.raises(WebSocketDisconnect) as missing_exc,
        client.websocket_connect("/ws/live"),
    ):
        pass
    assert missing_exc.value.code == 1008

    with (
        pytest.raises(WebSocketDisconnect) as bad_exc,
        client.websocket_connect("/ws/live?token=invalid.jwt.token"),
    ):
        pass
    assert bad_exc.value.code == 1008

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "wsuser@vital.in",
            "password": "StrongPassword123!",
            "display_name": "WS User",
            "date_of_birth": "1995-01-10",
            "country": "IN",
            "dpdp_health_consent": True,
        },
    )
    assert reg.status_code == 201
    access_token = reg.json()["access_token"]
    user_id = reg.json()["user_id"]

    with client.websocket_connect(f"/ws/live?token={access_token}") as ws:
        ws.send_text("ping")
        ack = ws.receive_json()
        assert ack == {"type": "ack", "user_id": user_id, "echo": "ping"}

    disallowed = client.get("/healthz", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in disallowed.headers

    allowed = client.get("/healthz", headers={"Origin": "http://localhost:3001"})
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:3001"
    assert allowed.headers.get("access-control-allow-credentials") == "true"
    assert get_settings().run_create_all_on_startup is False
