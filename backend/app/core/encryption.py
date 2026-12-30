"""HKDF-SHA256 field encryption, backup-code hashing, and PII masking helpers."""

import base64
import hashlib
import hmac
import ipaddress
import re
import secrets
from typing import Final

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from app.core.config import get_settings
from app.core.errors import VitalAppError

_HKDF_SALT: Final[bytes] = b"vital-field-encryption-v1"
_HKDF_INFO: Final[bytes] = b"fernet-field-cipher"
_BACKUP_ALPHABET: Final[str] = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
_BACKUP_SCHEME: Final[str] = "vital_bc_v1"
_PSEUDONYM_DOMAIN_PREFIX: Final[bytes] = b"vital-telemetry-pseudonym-v1:"
_CODE_CLEAN_RE: Final[re.Pattern[str]] = re.compile(r"[\s-]+")


class EmptyPseudonymSubjectError(ValueError):
    """Raised when pseudonymize_user_id receives an empty or whitespace-only user_id."""

    def __init__(self) -> None:
        super().__init__("user_id must not be empty when deriving a pseudonymous identifier.")


class FieldDecryptionError(VitalAppError):
    """Raised when an encrypted field ciphertext cannot be authenticated or decrypted."""

    def __init__(self) -> None:
        super().__init__(
            status_code=500,
            error_code="field_decryption_failed",
            title="Secret Decryption Failed",
            detail="Stored encrypted credential could not be verified.",
        )


def derive_fernet_key(master_secret: str) -> bytes:
    """Derive a deterministic 32-byte URL-safe Fernet key via HKDF-SHA256."""
    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=_HKDF_SALT,
        info=_HKDF_INFO,
    )
    derived = hkdf.derive(master_secret.encode("utf-8"))
    return base64.urlsafe_b64encode(derived)


def _resolve_key_material(key_material: str | None = None) -> str:
    settings = get_settings()
    if key_material and key_material.strip():
        return key_material.strip()
    return settings.field_encryption_key.strip() or settings.secret_key


def get_field_cipher(key_material: str | None = None) -> Fernet:
    """Return a Fernet AEAD cipher initialized from field_encryption_key or dev secret_key."""
    return Fernet(derive_fernet_key(_resolve_key_material(key_material)))


def pseudonymize_user_id(user_id: str, *, key_material: str | None = None) -> str:
    """Derive a deterministic 64-char HMAC-SHA256 hex pseudonym keyed by field/app secret."""
    cleaned = user_id.strip()
    if not cleaned:
        raise EmptyPseudonymSubjectError()
    secret = _resolve_key_material(key_material).encode("utf-8")
    payload = _PSEUDONYM_DOMAIN_PREFIX + cleaned.encode("utf-8")
    return hmac.new(secret, payload, hashlib.sha256).hexdigest()


def encrypt_secret(plaintext: str, *, key_material: str | None = None) -> str:
    """Encrypt a sensitive credential (e.g. TOTP seed) with Fernet AEAD."""
    return get_field_cipher(key_material).encrypt(plaintext.encode("utf-8")).decode("ascii")


def decrypt_secret(ciphertext: str, *, key_material: str | None = None) -> str:
    """Decrypt a Fernet-protected credential, raising FieldDecryptionError on tampering."""
    try:
        raw = get_field_cipher(key_material).decrypt(ciphertext.encode("ascii"))
    except (InvalidToken, ValueError) as exc:
        raise FieldDecryptionError() from exc
    return raw.decode("utf-8")


def generate_backup_codes(count: int = 8) -> list[str]:
    """Generate human-readable single-use recovery codes avoiding ambiguous characters."""
    codes: list[str] = []
    for _ in range(count):
        chars = "".join(secrets.choice(_BACKUP_ALPHABET) for _ in range(8))
        codes.append(f"{chars[:4]}-{chars[4:]}")
    return codes


def _normalize_backup_code(code: str) -> str:
    return _CODE_CLEAN_RE.sub("", code.strip()).upper()


def hash_backup_code(code: str) -> str:
    """Hash a recovery code with a random 16-byte salt and SHA-256."""
    normalized = _normalize_backup_code(code)
    salt = secrets.token_hex(16)
    digest = hashlib.sha256(f"{salt}:{normalized}".encode()).hexdigest()
    return f"{_BACKUP_SCHEME}${salt}${digest}"


def verify_backup_code(code: str, stored_hash: str) -> bool:
    """Verify a submitted recovery code in constant time against its stored salted digest."""
    try:
        scheme, salt, expected_hex = stored_hash.split("$", 2)
    except ValueError:
        return False
    if scheme != _BACKUP_SCHEME or not salt or not expected_hex:
        return False
    normalized = _normalize_backup_code(code)
    if not normalized:
        return False
    actual = hashlib.sha256(f"{salt}:{normalized}".encode()).hexdigest()
    return hmac.compare_digest(actual, expected_hex)


def mask_email(email: str | None) -> str | None:
    """Mask an email address while preserving first character and domain for session displays."""
    if not email or "@" not in email:
        return None
    local, domain = email.strip().split("@", 1)
    if not local or not domain:
        return None
    if len(local) <= 2:
        return f"{local[0]}***@{domain}"
    return f"{local[0]}***{local[-1]}@{domain}"


def mask_ip_prefix(ip_address: str | None) -> str | None:
    """Coarsen an IPv4/IPv6 address to /24 or /48 network prefix to avoid raw IP storage."""
    if not ip_address or not ip_address.strip():
        return None
    candidate = ip_address.strip().split("%", 1)[0]
    try:
        parsed = ipaddress.ip_address(candidate)
    except ValueError:
        return None
    if isinstance(parsed, ipaddress.IPv4Address):
        return str(ipaddress.ip_network(f"{parsed}/24", strict=False))
    return str(ipaddress.ip_network(f"{parsed}/48", strict=False))
