# /// script
# requires-python = ">=3.12"
# dependencies = ["pyyaml>=6.0"]
# ///
# ─── How to run ───
# From repo root:
#   python scripts/ci/check_release_readiness.py
"""Blocking Phase 10 CI gate verifying store manifests, assets, Maestro flows, k6 & runbooks."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any, Final

try:
    import yaml
except ModuleNotFoundError as exc:
    raise SystemExit(
        "FAIL: PyYAML is required for check_release_readiness.py (pip install pyyaml)."
    ) from exc

PNG_MAGIC: Final[bytes] = b"\x89PNG\r\n\x1a\n"
REQUIRED_PRIVACY_REASONS: Final[frozenset[str]] = frozenset({"CA92.1", "C617.1", "E174.1"})
REQUIRED_MAESTRO_FILES: Final[tuple[str, ...]] = (
    "config.yaml",
    "01-auth-onboarding.yaml",
    "02-today-fuel-flow.yaml",
    "03-train-rest-wellbeing.yaml",
    "04-pulse-inbox-vita.yaml",
    "05-privacy-locale-coaches.yaml",
)
REQUIRED_RELEASE_DOCS: Final[tuple[str, ...]] = (
    "docs/release/apple-privacy-review-pack.md",
    "docs/release/google-play-data-safety.md",
    "docs/release/accessibility-audit-runbook.md",
    "docs/release/beta-rollout-and-backup-runbook.md",
)
SECRET_RE: Final[re.Pattern[str]] = re.compile(
    r"(?:AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|"
    r"sk_live_[A-Za-z0-9]+|pk_live_[A-Za-z0-9]+|rk_live_[A-Za-z0-9]+|"
    r"rzp_live_[A-Za-z0-9]+|-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|"
    r"eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})"
)
TESTID_LITERAL_RE: Final[re.Pattern[str]] = re.compile(r"""(?:testID\s*=\s*|testID\s*:\s*)["']([^"']+)["']""")
TESTID_TEMPLATE_RE: Final[re.Pattern[str]] = re.compile(r"""testID\s*=\s*\{\s*`([^`]+)`\s*\}""")


def _check_secrets(raw: str, label: str, errors: list[str]) -> None:
    if (hit := SECRET_RE.search(raw)) is not None:
        errors.append(f"{label} contains suspicious secret literal matching {hit.group(0)[:18]}...")


def _check_app_json(root: Path, errors: list[str]) -> None:
    app_path = root / "apps" / "mobile" / "app.json"
    if not app_path.is_file():
        errors.append("Missing apps/mobile/app.json")
        return
    raw = app_path.read_text(encoding="utf-8")
    _check_secrets(raw, "apps/mobile/app.json", errors)
    expo = json.loads(raw).get("expo", {})

    asset_rels = [
        expo.get("icon"),
        (expo.get("splash") or {}).get("image"),
        ((expo.get("android") or {}).get("adaptiveIcon") or {}).get("foregroundImage"),
        (expo.get("web") or {}).get("favicon"),
    ]
    for idx, rel in enumerate(asset_rels):
        if not isinstance(rel, str) or not rel.strip():
            errors.append(f"apps/mobile/app.json missing asset path #{idx + 1}")
            continue
        asset_fp = (root / "apps" / "mobile" / rel).resolve()
        if not asset_fp.is_file():
            errors.append(f"Missing mobile image asset: {rel}")
        elif asset_fp.read_bytes()[:8] != PNG_MAGIC:
            errors.append(f"Asset is not a valid PNG (bad magic header): {rel}")

    ios = expo.get("ios") or {}
    plist = ios.get("infoPlist") or {}
    if plist.get("ITSAppUsesNonExemptEncryption") is not False:
        errors.append("app.json ios.infoPlist.ITSAppUsesNonExemptEncryption must be false")
    for key in ("NSFaceIDUsageDescription", "NSCameraUsageDescription"):
        val = plist.get(key)
        if not isinstance(val, str) or not val.strip():
            errors.append(f"app.json ios.infoPlist.{key} must be non-empty")

    manifest = ios.get("privacyManifests") or {}
    if manifest.get("NSPrivacyTracking") is not False:
        errors.append("app.json ios.privacyManifests.NSPrivacyTracking must be false")
    found_reasons: set[str] = set()
    for entry in manifest.get("NSPrivacyAccessedAPITypes") or []:
        for r in entry.get("NSPrivacyAccessedAPITypeReasons") or []:
            found_reasons.add(str(r))
    missing_reasons = sorted(REQUIRED_PRIVACY_REASONS - found_reasons)
    if missing_reasons:
        errors.append(f"app.json privacyManifests missing API reason codes: {missing_reasons}")


def _check_eas_json(root: Path, errors: list[str]) -> None:
    eas_path = root / "apps" / "mobile" / "eas.json"
    if not eas_path.is_file():
        errors.append("Missing apps/mobile/eas.json")
        return
    raw = eas_path.read_text(encoding="utf-8")
    _check_secrets(raw, "apps/mobile/eas.json", errors)
    data = json.loads(raw)
    build = data.get("build") or {}
    for prof in ("development", "preview", "production"):
        ch = (build.get(prof) or {}).get("channel")
        if not isinstance(ch, str) or not ch.strip():
            errors.append(f"apps/mobile/eas.json build.{prof}.channel must be non-empty")
    prod_submit = (data.get("submit") or {}).get("production")
    if not isinstance(prod_submit, dict) or not prod_submit:
        errors.append("apps/mobile/eas.json submit.production must exist and be non-empty")


def _collect_mobile_testids(root: Path) -> tuple[set[str], list[re.Pattern[str]]]:
    literals: set[str] = set()
    patterns: list[re.Pattern[str]] = []
    for sub in ("apps/mobile/app", "apps/mobile/src"):
        base = root / sub
        if not base.is_dir():
            continue
        for fp in sorted(base.rglob("*.ts*")):
            text = fp.read_text(encoding="utf-8", errors="ignore")
            literals.update(TESTID_LITERAL_RE.findall(text))
            for tmpl in TESTID_TEMPLATE_RE.findall(text):
                parts = re.split(r"\$\{[^}]+\}", tmpl)
                regex_str = "^" + r"[A-Za-z0-9_.-]+".join(re.escape(p) for p in parts) + "$"
                patterns.append(re.compile(regex_str))
    return literals, patterns


def _extract_maestro_ids(node: Any, out: list[str], errors: list[str], fname: str) -> None:
    if isinstance(node, dict):
        if "id" in node:
            val = node["id"]
            if not isinstance(val, str) or not val.strip():
                errors.append(f".maestro/{fname} has empty/non-string 'id:' selector")
            else:
                out.append(val.strip())
        for child in node.values():
            _extract_maestro_ids(child, out, errors, fname)
    elif isinstance(node, list):
        for item in node:
            _extract_maestro_ids(item, out, errors, fname)


def _check_maestro(root: Path, errors: list[str]) -> int:
    maestro_dir = root / ".maestro"
    literals, patterns = _collect_mobile_testids(root)
    verified_ids = 0
    for fname in REQUIRED_MAESTRO_FILES:
        fp = maestro_dir / fname
        if not fp.is_file():
            errors.append(f"Missing Maestro file: .maestro/{fname}")
            continue
        try:
            docs = [d for d in yaml.safe_load_all(fp.read_text(encoding="utf-8")) if d is not None]
        except yaml.YAMLError as exc:
            errors.append(f".maestro/{fname} invalid YAML: {exc}")
            continue
        if not docs:
            errors.append(f".maestro/{fname} parsed empty")
            continue
        ids: list[str] = []
        for doc in docs:
            _extract_maestro_ids(doc, ids, errors, fname)
        if fname != "config.yaml" and not ids:
            errors.append(f".maestro/{fname} must reference at least one verified id: selector")
        for sel in ids:
            if sel in literals or any(p.match(sel) for p in patterns):
                verified_ids += 1
            else:
                errors.append(f".maestro/{fname} references unverified id '{sel}' not in apps/mobile testIDs")
    return verified_ids


def _check_k6_and_docs(root: Path, errors: list[str]) -> None:
    k6_path = root / "k6" / "vital_load_test.js"
    if not k6_path.is_file():
        errors.append("Missing k6/vital_load_test.js")
    else:
        k6_text = k6_path.read_text(encoding="utf-8")
        _check_secrets(k6_text, "k6/vital_load_test.js", errors)
        compact = re.sub(r"\s+", "", k6_text)
        for threshold in ("p(95)<300", "p(95)<500"):
            if threshold not in compact:
                errors.append(f"k6/vital_load_test.js missing threshold '{threshold}'")

    for rel in REQUIRED_RELEASE_DOCS:
        doc_fp = root / rel
        if not doc_fp.is_file() or not doc_fp.read_text(encoding="utf-8").strip():
            errors.append(f"Missing or empty release doc: {rel}")


def main() -> int:
    """Validate app.json, eas.json, Maestro selectors, k6 thresholds, and release docs."""
    root = Path(__file__).resolve().parents[2]
    errors: list[str] = []
    _check_app_json(root, errors)
    _check_eas_json(root, errors)
    verified_ids = _check_maestro(root, errors)
    _check_k6_and_docs(root, errors)

    if errors:
        print(f"FAIL: Release readiness check failed with {len(errors)} violation(s):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(
        f"PASS: Release readiness verified (4 PNG assets, iOS privacy manifests, 3 EAS channels, "
        f"{len(REQUIRED_MAESTRO_FILES)} Maestro YAMLs with {verified_ids} verified selectors, "
        f"k6 p95<300/p95<500 thresholds, and {len(REQUIRED_RELEASE_DOCS)} release runbooks)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
