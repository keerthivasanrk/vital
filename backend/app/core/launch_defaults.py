"""Default Phase 10 launch readiness, latency budget, and telemetry retention validators."""

import math
from dataclasses import dataclass
from typing import Final

DEFAULT_LAUNCH_CRASH_FREE_HALT_PCT: Final[float] = 99.5
DEFAULT_API_P95_READ_BUDGET_MS: Final[int] = 300
DEFAULT_API_P95_WRITE_BUDGET_MS: Final[int] = 500
DEFAULT_TELEMETRY_RETENTION_DAYS: Final[int] = 180

MIN_CRASH_FREE_HALT_PCT: Final[float] = 90.0
MAX_CRASH_FREE_HALT_PCT: Final[float] = 100.0
MIN_LATENCY_BUDGET_MS: Final[int] = 50
MIN_TELEMETRY_RETENTION_DAYS: Final[int] = 1


@dataclass(frozen=True, slots=True)
class LaunchSettingsSnapshot:
    """Typed snapshot of Phase 10 launch safety thresholds and latency budgets."""

    launch_crash_free_halt_pct: float
    api_p95_read_budget_ms: int
    api_p95_write_budget_ms: int
    telemetry_retention_days: int


def collect_launch_bounds_violations(cfg: LaunchSettingsSnapshot) -> list[str]:
    """Validate crash-free halt threshold, API p95 latency budgets, and retention bounds."""
    violations: list[str] = []
    pct = cfg.launch_crash_free_halt_pct
    if not math.isfinite(pct) or not (MIN_CRASH_FREE_HALT_PCT <= pct <= MAX_CRASH_FREE_HALT_PCT):
        violations.append(
            f"launch_crash_free_halt_pct must be between {MIN_CRASH_FREE_HALT_PCT} and {MAX_CRASH_FREE_HALT_PCT}"
        )
    if cfg.api_p95_read_budget_ms < MIN_LATENCY_BUDGET_MS:
        violations.append(f"api_p95_read_budget_ms must be >= {MIN_LATENCY_BUDGET_MS}")
    if cfg.api_p95_write_budget_ms < MIN_LATENCY_BUDGET_MS:
        violations.append(f"api_p95_write_budget_ms must be >= {MIN_LATENCY_BUDGET_MS}")
    if cfg.telemetry_retention_days < MIN_TELEMETRY_RETENTION_DAYS:
        violations.append(f"telemetry_retention_days must be >= {MIN_TELEMETRY_RETENTION_DAYS}")
    return violations


def collect_launch_production_violations(cfg: LaunchSettingsSnapshot) -> list[str]:
    """Validate fail-closed Phase 10 launch readiness bounds in production."""
    return collect_launch_bounds_violations(cfg)
