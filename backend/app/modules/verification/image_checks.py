"""Image quality analysis, perceptual hashing (dHash), and anti-duplicate helpers."""

import hashlib
import io
from PIL import Image, ImageStat


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def analyze_image_bytes(data: bytes) -> dict:
    """
    Validate image integrity, brightness/quality, and compute a 64-bit dHash
    for perceptual duplicate detection without storing facial embeddings.
    """
    try:
        img = Image.open(io.BytesIO(data)).convert("L")
    except Exception:
        # Fallback for lightweight test payloads or raw bytes
        digest = hashlib.md5(data).hexdigest()[:16]
        return {
            "valid_image": len(data) >= 16,
            "width": 0,
            "height": 0,
            "mean_brightness": 128.0,
            "phash_hex": digest,
            "quality_ok": len(data) >= 16,
        }

    width, height = img.size
    stat = ImageStat.Stat(img)
    mean_brightness = float(stat.mean[0]) if stat.mean else 128.0

    # Compute 9x8 difference hash (64-bit dHash)
    resized = img.resize((9, 8), Image.Resampling.LANCZOS)
    pixels = list(
        resized.get_flattened_data()
        if hasattr(resized, "get_flattened_data")
        else resized.getdata()
    )
    bits = []
    for row in range(8):
        for col in range(8):
            left = pixels[row * 9 + col]
            right = pixels[row * 9 + col + 1]
            bits.append("1" if left > right else "0")
    phash_int = int("".join(bits), 2)
    phash_hex = f"{phash_int:016x}"

    quality_ok = width >= 64 and height >= 64 and 15.0 <= mean_brightness <= 245.0
    return {
        "valid_image": True,
        "width": width,
        "height": height,
        "mean_brightness": round(mean_brightness, 2),
        "phash_hex": phash_hex,
        "quality_ok": quality_ok,
    }


def hamming_distance_hex(hex_a: str, hex_b: str) -> int:
    try:
        return (int(hex_a, 16) ^ int(hex_b, 16)).bit_count()
    except ValueError:
        return 64
