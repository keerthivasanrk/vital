# /// script
# requires-python = ">=3.12"
# dependencies = ["httpx>=0.28.0", "alembic>=1.14.0", "fastapi>=0.115.0", "sqlalchemy>=2.0.36"]
# ///
# ─── How to run ───
# From repo root:
#   .\backend\.venv\Scripts\python.exe scripts/ci/benchmark_api_latency.py
# Or from backend/:
#   python ../scripts/ci/benchmark_api_latency.py
"""Standalone async ASGI latency benchmark exercising real Alembic SQLite schema & p95 budgets."""

from __future__ import annotations

import asyncio
import json
import os
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

import httpx


def _percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    rank = (len(sorted_vals) - 1) * (pct / 100.0)
    lo = int(rank)
    hi = min(lo + 1, len(sorted_vals) - 1)
    frac = rank - lo
    return sorted_vals[lo] + (sorted_vals[hi] - sorted_vals[lo]) * frac


def _summarize(samples: list[float]) -> dict[str, float | int]:
    ordered = sorted(samples)
    return {
        "count": len(ordered),
        "min_ms": round(ordered[0], 3),
        "p50_ms": round(_percentile(ordered, 50.0), 3),
        "p95_ms": round(_percentile(ordered, 95.0), 3),
        "max_ms": round(ordered[-1], 3),
    }


async def _timed_call(
    client: httpx.AsyncClient,
    method: str,
    path: str,
    *,
    headers: dict[str, str] | None = None,
    json_body: dict[str, Any] | None = None,
) -> float:
    start = time.perf_counter()
    resp = await client.request(method, path, headers=headers, json=json_body)
    elapsed_ms = (time.perf_counter() - start) * 1000.0
    if not (200 <= resp.status_code < 300):
        raise RuntimeError(f"{method} {path} returned HTTP {resp.status_code}: {resp.text}")
    return elapsed_ms


async def _execute_benchmark(repo_root: Path) -> tuple[dict[str, Any], float, float]:
    backend_root = repo_root / "backend"
    if str(backend_root) not in sys.path:
        sys.path.insert(0, str(backend_root))

    with tempfile.TemporaryDirectory(prefix="vital_p10_bench_") as tmp_dir:
        db_file = Path(tmp_dir) / "bench_vital.db"
        storage_dir = Path(tmp_dir) / "storage"
        db_url = f"sqlite:///{db_file}"
        os.environ["VITAL_ENVIRONMENT"] = "development"
        os.environ["VITAL_DATABASE_URL"] = db_url
        os.environ["VITAL_LOCAL_STORAGE_DIR"] = str(storage_dir)
        os.environ["VITAL_RUN_CREATE_ALL_ON_STARTUP"] = "false"

        from alembic import command  # noqa: PLC0415
        from alembic.config import Config  # noqa: PLC0415
        from sqlalchemy import create_engine  # noqa: PLC0415
        from sqlalchemy.orm import sessionmaker  # noqa: PLC0415

        from app.core.config import get_settings  # noqa: PLC0415
        from app.core.database import engine as app_engine  # noqa: PLC0415
        from app.core.database import get_db  # noqa: PLC0415
        from app.core.launch_defaults import (  # noqa: PLC0415
            DEFAULT_API_P95_READ_BUDGET_MS,
            DEFAULT_API_P95_WRITE_BUDGET_MS,
        )
        from app.core.rate_limit import reset_rate_limiter  # noqa: PLC0415
        from app.core.storage import storage  # noqa: PLC0415
        from app.main import app  # noqa: PLC0415

        get_settings.cache_clear()
        reset_rate_limiter()
        alembic_cfg = Config(str(backend_root / "alembic.ini"))
        alembic_cfg.set_main_option("script_location", str(backend_root / "migrations"))
        alembic_cfg.set_main_option("sqlalchemy.url", db_url)
        command.upgrade(alembic_cfg, "head")

        bench_engine = create_engine(db_url, connect_args={"check_same_thread": False}, future=True)
        BenchSessionLocal = sessionmaker(
            bind=bench_engine, autoflush=False, autocommit=False, expire_on_commit=False
        )
        storage.base_path = storage_dir

        def _override_get_db():
            db = BenchSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = _override_get_db
        try:
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
                reg = await client.post(
                    "/api/v1/auth/register",
                    json={
                        "email": "bench_p10@vital.example",
                        "password": "StrongPassword123!",
                        "display_name": "Benchmark Runner",
                        "date_of_birth": "1994-06-15",
                        "country": "IN",
                        "timezone": "Asia/Kolkata",
                        "dpdp_health_consent": True,
                    },
                )
                if reg.status_code != 201:
                    raise RuntimeError(f"Registration failed ({reg.status_code}): {reg.text}")
                hdrs = {"Authorization": f"Bearer {reg.json()['access_token']}"}

                for method, path, body in (
                    ("PUT", "/api/v1/privacy/consents", {"consent_type": "analytics_telemetry", "granted": True}),
                    ("POST", "/api/v1/health/measurements", {"weight_kg": 68.0, "height_cm": 172.0, "activity_level": "moderately_active"}),
                    ("POST", "/api/v1/goals", {"primary_objective": "general_fitness", "experience_level": "beginner"}),
                    ("POST", "/api/v1/workouts/plan/confirm", {"training_style": "calisthenics", "weekly_days": 4, "session_minutes": 40}),
                ):
                    await _timed_call(client, method, path, headers=hdrs, json_body=body)

                read_paths = (
                    "/healthz",
                    "/api/v1/users/me",
                    "/api/v1/nutrition/daily-summary",
                    "/api/v1/nutrition/hydration/today",
                    "/api/v1/workouts/today",
                )
                for path in read_paths:
                    await _timed_call(client, "GET", path, headers=hdrs)

                read_latencies: list[float] = []
                for _ in range(7):
                    for path in read_paths:
                        read_latencies.append(await _timed_call(client, "GET", path, headers=hdrs))

                write_latencies: list[float] = []
                for _ in range(10):
                    write_latencies.append(
                        await _timed_call(
                            client,
                            "POST",
                            "/api/v1/nutrition/hydration/log",
                            headers=hdrs,
                            json_body={"amount_ml": 250, "beverage_type": "water"},
                        )
                    )
                    write_latencies.append(
                        await _timed_call(
                            client,
                            "POST",
                            "/api/v1/platform/telemetry/wellbeing-pulse",
                            headers=hdrs,
                            json_body={"energy_score": 4, "calmness_score": 5, "locale": "en"},
                        )
                    )
                for _ in range(4):
                    write_latencies.append(
                        await _timed_call(
                            client,
                            "POST",
                            "/api/v1/platform/telemetry/events",
                            headers=hdrs,
                            json_body={
                                "event_name": "today_screen_viewed",
                                "locale": "en",
                                "properties": {"surface": "today"},
                            },
                        )
                    )
        finally:
            app.dependency_overrides.clear()
            bench_engine.dispose()
            app_engine.dispose()

        read_stats = _summarize(read_latencies)
        write_stats = _summarize(write_latencies)
        summary = {
            "scope": (
                "Single-node in-process ASGI (httpx ASGITransport) + temporary Alembic-migrated SQLite; "
                "distributed Postgres + TLS k6 load test remains PENDING EXTERNAL/STAGING EXECUTION."
            ),
            "alembic_head": "head",
            "read_budget_ms": float(DEFAULT_API_P95_READ_BUDGET_MS),
            "write_budget_ms": float(DEFAULT_API_P95_WRITE_BUDGET_MS),
            "reads": read_stats,
            "writes": write_stats,
        }
        return summary, float(DEFAULT_API_P95_READ_BUDGET_MS), float(DEFAULT_API_P95_WRITE_BUDGET_MS)


def main() -> int:
    """Run async ASGI latency benchmark and enforce p95 read/write budgets."""
    repo_root = Path(__file__).resolve().parents[2]
    summary, read_budget, write_budget = asyncio.run(_execute_benchmark(repo_root))
    print(json.dumps(summary, indent=2))

    read_p95 = float(summary["reads"]["p95_ms"])
    write_p95 = float(summary["writes"]["p95_ms"])
    failures: list[str] = []
    if read_p95 >= read_budget:
        failures.append(f"reads p95_ms {read_p95:.2f} >= {read_budget:.1f}ms budget")
    if write_p95 >= write_budget:
        failures.append(f"writes p95_ms {write_p95:.2f} >= {write_budget:.1f}ms budget")

    if failures:
        print("FAIL: API latency budget exceeded: " + "; ".join(failures), file=sys.stderr)
        return 1

    print(
        f"PASS: ASGI benchmark satisfied budgets "
        f"(reads n={summary['reads']['count']} p95={read_p95:.2f}ms < {read_budget:.0f}ms; "
        f"writes n={summary['writes']['count']} p95={write_p95:.2f}ms < {write_budget:.0f}ms)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
