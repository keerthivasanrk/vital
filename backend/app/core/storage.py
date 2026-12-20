"""Object storage abstraction isolating private verification evidence from public social media."""

from pathlib import Path
import hmac
import hashlib
import time

from app.core.config import get_settings


class ObjectStorageService:
    """Stores private evidence and public social media separately, generating short-lived signed URLs."""

    def __init__(self, base_dir: str | None = None) -> None:
        settings = get_settings()
        self.base_path = Path(base_dir or settings.local_storage_dir)
        self.evidence_bucket = settings.s3_evidence_bucket
        self.social_bucket = settings.s3_social_bucket

    def put_bytes(self, *, bucket: str, key: str, data: bytes) -> str:
        safe_key = key.lstrip("/").replace("..", "_")
        target = self.base_path / bucket / safe_key
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return f"s3://{bucket}/{safe_key}"

    def read_bytes(self, *, bucket: str, key: str) -> bytes | None:
        safe_key = key.lstrip("/").replace("..", "_")
        target = self.base_path / bucket / safe_key
        if not target.exists():
            return None
        return target.read_bytes()

    def delete_object(self, *, bucket: str, key: str) -> bool:
        safe_key = key.lstrip("/").replace("..", "_")
        target = self.base_path / bucket / safe_key
        if target.exists():
            target.unlink()
            return True
        return False

    def create_signed_url(self, *, bucket: str, key: str, expires_seconds: int = 300) -> str:
        settings = get_settings()
        expires = int(time.time()) + expires_seconds
        payload = f"{bucket}:{key}:{expires}".encode("utf-8")
        sig = hmac.new(settings.secret_key.encode("utf-8"), payload, hashlib.sha256).hexdigest()[:24]
        return f"/media/{bucket}/{key}?expires={expires}&sig={sig}"


storage = ObjectStorageService()

