# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
# ─── How to run ───
# From repo root:
#   .\backend\.venv\Scripts\python.exe scripts/ci/check_security_baseline.py
# Or on POSIX / CI:
#   python scripts/ci/check_security_baseline.py
"""Blocking Phase 9 CI gate verifying OWASP ASVS/MASVS, DPDP docs, headers, limits & secrets."""

from __future__ import annotations

import ast
import os
import re
import sys
from pathlib import Path
from typing import Final

SKIP_DIRS: Final[frozenset[str]] = frozenset(
    {"node_modules", ".venv", "__pycache__", ".next", "dist", ".git", ".pytest_cache", ".ruff_cache"}
)
SCAN_ROOTS: Final[tuple[str, ...]] = ("apps", "backend", "scripts")
SCAN_EXTS: Final[frozenset[str]] = frozenset(
    {".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".env", ".example", ".yml", ".yaml"}
)
PRIVATE_KEY_RE: Final[re.Pattern[str]] = re.compile(
    r"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE " + r"KEY-----"
)
AWS_KEY_RE: Final[re.Pattern[str]] = re.compile("AKIA" + r"[0-9A-Z]{16}")
TWO_FA_MUTATION_RE: Final[re.Pattern[str]] = re.compile(r"\btwo_factor_enabled\s*:")
TWO_FA_SWITCH_RE: Final[re.Pattern[str]] = re.compile(
    r"switchValue\s*=\s*\{[^}]*two_?fa", re.IGNORECASE
)
RATE_LIMITED_ENDPOINTS: Final[tuple[tuple[str, tuple[str, ...]], ...]] = (
    ("backend/app/modules/identity/router.py", ("login",)),
    (
        "backend/app/modules/identity/auth_routes_v2.py",
        (
            "login_mfa_route", "step_up_route", "otp_request_route", "otp_verify_route",
            "provider_exchange_route", "passkey_login_options_route", "passkey_login_verify_route",
        ),
    ),
    ("backend/app/modules/platform/router.py", ("request_export",)),
)
NEXT_HEADERS: Final[tuple[str, ...]] = (
    "Content-Security-Policy", "Permissions-Policy", "X-Frame-Options", "X-Content-Type-Options",
)
DOC_MARKERS: Final[tuple[str, ...]] = (
    "OWASP MASVS v2", "OWASP ASVS 5.0", "DPDP Act 2023",
    "Incident Response", "Runbook", "PENDING", "react-native-passkeys",
)


def _iter_files(root: Path, rel_dir: str) -> list[Path]:
    base = root / rel_dir
    if not base.is_dir():
        return []
    out: list[Path] = []
    for cur, dirs, files in os.walk(base):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
        cur_path = Path(cur)
        for name in sorted(files):
            fp = cur_path / name
            if name != "api-generated.d.ts" and (fp.suffix in SCAN_EXTS or name.startswith(".env")):
                out.append(fp)
    return out


def _call_name(node: ast.Call) -> str | None:
    if isinstance(node.func, ast.Name):
        return node.func.id
    if isinstance(node.func, ast.Attribute):
        return node.func.attr
    return None


def _check_headers(root: Path, errors: list[str]) -> None:
    main_path = root / "backend/app/main.py"
    hdr_path = root / "backend/app/core/security_headers.py"
    main_tree = ast.parse(main_path.read_text(encoding="utf-8"), filename=str(main_path))
    has_mw = any(
        isinstance(n, ast.Call)
        and _call_name(n) == "add_middleware"
        and any(isinstance(a, ast.Name) and a.id == "SecurityHeadersMiddleware" for a in n.args)
        for n in ast.walk(main_tree)
    )
    if not has_mw:
        errors.append("backend/app/main.py must register SecurityHeadersMiddleware via add_middleware")

    hdr_src = hdr_path.read_text(encoding="utf-8").lower()
    for token in ("nosniff", "deny", "no-store", "strict-transport-security"):
        if token not in hdr_src:
            errors.append(f"backend/app/core/security_headers.py missing header token '{token}'")

    next_cfg = (root / "apps/admin/next.config.ts").read_text(encoding="utf-8")
    for hdr in NEXT_HEADERS:
        if hdr not in next_cfg:
            errors.append(f"apps/admin/next.config.ts missing required security header '{hdr}'")


def _check_rate_limits(root: Path, errors: list[str]) -> None:
    for rel, required_fns in RATE_LIMITED_ENDPOINTS:
        path = root / rel
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        fn_map = {
            n.name: n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef | ast.AsyncFunctionDef)
        }
        for fn_name in required_fns:
            fn_node = fn_map.get(fn_name)
            if fn_node is None:
                errors.append(f"{rel} missing expected route function '{fn_name}'")
                continue
            calls = {_call_name(c) for c in ast.walk(fn_node) if isinstance(c, ast.Call)}
            if "enforce_rate_limit" not in calls:
                errors.append(f"{rel}:{fn_name} must call enforce_rate_limit(...)")


def _check_validators(root: Path, errors: list[str]) -> None:
    cfg_src = (root / "backend/app/core/config.py").read_text(encoding="utf-8")
    cfg_tree = ast.parse(cfg_src)
    val_node = next(
        (n for n in ast.walk(cfg_tree) if isinstance(n, ast.FunctionDef) and n.name == "validate_production_safety"),
        None,
    )
    if val_node is None:
        errors.append("backend/app/core/config.py missing Settings.validate_production_safety")
    else:
        val_seg = ast.get_source_segment(cfg_src, val_node) or ""
        for req in (
            "secret_key", "razorpay_webhook_secret", "revenuecat_webhook_auth",
            "cors_origins", "database_url", "sqlite",
            "collect_billing_production_violations", "collect_security_production_violations",
        ):
            if req not in val_seg:
                errors.append(f"Settings.validate_production_safety missing fail-closed check '{req}'")

    sec_def = (root / "backend/app/core/security_defaults.py").read_text(encoding="utf-8")
    for req in ("auth_provider", "auth_jwks_url", "auth_issuer", "webauthn_rp_id", "webauthn_origin"):
        if req not in sec_def:
            errors.append(f"backend/app/core/security_defaults.py missing validator check '{req}'")

    bil_def = (root / "backend/app/core/billing_defaults.py").read_text(encoding="utf-8")
    for req in ("billing_provider", "razorpay_key_id", "revenuecat_api_key", "sandbox"):
        if req not in bil_def:
            errors.append(f"backend/app/core/billing_defaults.py missing validator check '{req}'")


def _check_docs_and_regressions(root: Path, errors: list[str]) -> int:
    doc_path = root / "docs/security-masvs-asvs-phase9.md"
    if not doc_path.is_file():
        errors.append("Missing docs/security-masvs-asvs-phase9.md")
    else:
        doc_text = doc_path.read_text(encoding="utf-8")
        for marker in DOC_MARKERS:
            if marker not in doc_text:
                errors.append(f"docs/security-masvs-asvs-phase9.md missing '{marker}'")

    rows_path = root / "apps/mobile/src/components/account/AccountSecurityPrivacyRows.tsx"
    if "onOpenSecurityCentre" not in rows_path.read_text(encoding="utf-8"):
        errors.append("AccountSecurityPrivacyRows.tsx must link to Security Centre instead of a bare 2FA toggle")

    scanned = 0
    for rel_dir in SCAN_ROOTS:
        for fp in _iter_files(root, rel_dir):
            scanned += 1
            rel_posix = fp.relative_to(root).as_posix()
            text = fp.read_text(encoding="utf-8", errors="ignore")
            for idx, line in enumerate(text.splitlines(), start=1):
                if PRIVATE_KEY_RE.search(line):
                    errors.append(f"{rel_posix}:{idx} committed private key header detected")
                if AWS_KEY_RE.search(line):
                    errors.append(f"{rel_posix}:{idx} committed AWS access key literal detected")
                if rel_posix.startswith(("apps/mobile/app/", "apps/mobile/src/components/")) and (
                    TWO_FA_MUTATION_RE.search(line) or TWO_FA_SWITCH_RE.search(line)
                ):
                    errors.append(f"{rel_posix}:{idx} raw two_factor_enabled bare-switch regression")
    return scanned


def main() -> int:
    """Execute all Phase 9 static and structural security baseline checks."""
    repo_root = Path(__file__).resolve().parents[2]
    errors: list[str] = []
    _check_headers(repo_root, errors)
    _check_rate_limits(repo_root, errors)
    _check_validators(repo_root, errors)
    scanned = _check_docs_and_regressions(repo_root, errors)

    if errors:
        print(f"FAIL: Security baseline failed with {len(errors)} violation(s):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(
        "PASS: Security baseline verified (headers, CSP, 9 rate-limited endpoints, "
        f"fail-closed prod validators, MASVS/ASVS/DPDP docs, and {scanned} scanned source files)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
