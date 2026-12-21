"""Image quality analysis, perceptual hashing (dHash), and anti-duplicate helpers."""

import hashlib
import io
from enum import StrEnum
from typing import Final, TypedDict, assert_never

from PIL import Image, ImageChops, ImageFilter, ImageStat, UnidentifiedImageError

MIN_WIDTH_PX: Final[int] = 64
MIN_HEIGHT_PX: Final[int] = 64
MIN_BRIGHTNESS: Final[float] = 32.0
MAX_BRIGHTNESS: Final[float] = 245.0
MIN_LUMA_STD: Final[float] = 10.0
MIN_LAPLACIAN_VARIANCE: Final[float] = 10.0
MIN_GRADIENT_ENERGY: Final[float] = 12.0


class QualityFailureReason(StrEnum):
    """Typed reasons why a submitted capture fails visual quality verification."""

    INVALID_IMAGE_BYTES = "invalid_image_bytes"
    RESOLUTION_TOO_LOW = "resolution_too_low"
    TOO_DARK = "too_dark"
    OVEREXPOSED = "overexposed"
    FLAT_FRAME = "flat_frame"
    BLURRY = "blurry"


class QualityMetrics(TypedDict):
    """Structured image quality metrics persisted on ActivityEvidence."""

    width: int
    height: int
    mean_brightness: float
    luma_std: float
    laplacian_variance: float
    gradient_energy: float
    quality_ok: bool
    failure_reason: str | None


class ImageAnalysisResult(TypedDict):
    """Full image analysis result combining perceptual hashes and quality metrics."""

    valid_image: bool
    width: int
    height: int
    mean_brightness: float
    luma_std: float
    laplacian_variance: float
    gradient_energy: float
    quality_score: float
    phash_hex: str
    quality_ok: bool
    failure_reason: str | None
    quality_metrics: QualityMetrics


def compute_sha256(data: bytes) -> str:
    """Return SHA-256 hex digest of raw capture bytes."""
    return hashlib.sha256(data).hexdigest()


def guidance_for_quality_failure(reason: str | None) -> str:
    """Return truthful, actionable user guidance for a failed image quality check."""
    if reason is None:
        return "Capture meets clarity and lighting requirements."
    try:
        parsed = QualityFailureReason(reason)
    except ValueError:
        return "Capture could not be verified. Retake a clear, well-lit photo."

    match parsed:
        case QualityFailureReason.INVALID_IMAGE_BYTES:
            return "Submitted file is not a valid image. Capture a live photo using the camera."
        case QualityFailureReason.RESOLUTION_TOO_LOW:
            return "Image resolution is too low. Move closer and capture a sharp full-frame photo."
        case QualityFailureReason.TOO_DARK:
            return "Frame is too dark. Enable Torch or move to brighter lighting and retake."
        case QualityFailureReason.OVEREXPOSED:
            return "Frame is overexposed. Avoid direct glare and retake the photo."
        case QualityFailureReason.FLAT_FRAME:
            return "Frame has insufficient detail (flat or covered lens). Uncover the lens and retake."
        case QualityFailureReason.BLURRY:
            return "Frame is too blurry. Steady the camera, let it focus, and retake."
        case unreachable:
            assert_never(unreachable)


def _compute_dhash(gray_img: Image.Image) -> str:
    resized = gray_img.resize((9, 8), Image.Resampling.LANCZOS)
    pixels = list(resized.get_flattened_data())
    bits: list[str] = []
    for row in range(8):
        row_offset = row * 9
        for col in range(8):
            bits.append("1" if pixels[row_offset + col] > pixels[row_offset + col + 1] else "0")
    return f"{int(''.join(bits), 2):016x}"


def _compute_sharpness_metrics(gray_img: Image.Image) -> tuple[float, float]:
    width, height = gray_img.size
    if width <= 2 or height <= 2:
        return 0.0, 0.0

    # Crop 1px border so zero-padding on kernel convolution never inflates flat frames.
    laplacian = gray_img.filter(
        ImageFilter.Kernel((3, 3), (0, 1, 0, 1, -4, 1, 0, 1, 0), 1, 0)
    ).crop((1, 1, width - 1, height - 1))
    lap_var = float(ImageStat.Stat(laplacian).var[0])

    dx = ImageChops.difference(
        gray_img.crop((1, 0, width, height)), gray_img.crop((0, 0, width - 1, height))
    )
    dy = ImageChops.difference(
        gray_img.crop((0, 1, width, height)), gray_img.crop((0, 0, width, height - 1))
    )
    grad_energy = float((ImageStat.Stat(dx).rms[0] ** 2) + (ImageStat.Stat(dy).rms[0] ** 2))
    return lap_var, grad_energy


def _classify_failure(
    *,
    width: int,
    height: int,
    mean_brightness: float,
    luma_std: float,
    lap_var: float,
    grad_energy: float,
) -> QualityFailureReason | None:
    if width < MIN_WIDTH_PX or height < MIN_HEIGHT_PX:
        return QualityFailureReason.RESOLUTION_TOO_LOW
    if mean_brightness < MIN_BRIGHTNESS:
        return QualityFailureReason.TOO_DARK
    if mean_brightness > MAX_BRIGHTNESS:
        return QualityFailureReason.OVEREXPOSED
    if luma_std < MIN_LUMA_STD:
        return QualityFailureReason.FLAT_FRAME
    if lap_var < MIN_LAPLACIAN_VARIANCE or grad_energy < MIN_GRADIENT_ENERGY:
        return QualityFailureReason.BLURRY
    return None


def _compute_quality_score(
    *,
    mean_brightness: float,
    luma_std: float,
    lap_var: float,
    grad_energy: float,
) -> float:
    sharp_score = min(1.0, (lap_var / 100.0 + grad_energy / 100.0) / 2.0)
    contrast_score = min(1.0, luma_std / 64.0)
    exposure_score = max(0.0, 1.0 - abs(mean_brightness - 138.0) / 110.0)
    score = (0.50 * sharp_score) + (0.25 * contrast_score) + (0.25 * exposure_score)
    return round(max(0.0, min(1.0, score)), 4)


def analyze_image_bytes(data: bytes) -> ImageAnalysisResult:
    """Validate image integrity, compute Pillow quality metrics, and generate a 64-bit dHash."""
    try:
        with Image.open(io.BytesIO(data)) as opened:
            img = opened.convert("L")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        fallback_hash = hashlib.sha256(data).hexdigest()[:16]
        metrics: QualityMetrics = {
            "width": 0,
            "height": 0,
            "mean_brightness": 0.0,
            "luma_std": 0.0,
            "laplacian_variance": 0.0,
            "gradient_energy": 0.0,
            "quality_ok": False,
            "failure_reason": QualityFailureReason.INVALID_IMAGE_BYTES.value,
        }
        return {
            "valid_image": False,
            "width": 0,
            "height": 0,
            "mean_brightness": 0.0,
            "luma_std": 0.0,
            "laplacian_variance": 0.0,
            "gradient_energy": 0.0,
            "quality_score": 0.0,
            "phash_hex": fallback_hash,
            "quality_ok": False,
            "failure_reason": QualityFailureReason.INVALID_IMAGE_BYTES.value,
            "quality_metrics": metrics,
        }

    width, height = img.size
    stat = ImageStat.Stat(img)
    mean_brightness = float(stat.mean[0]) if stat.mean else 0.0
    luma_std = float(stat.stddev[0]) if stat.stddev else 0.0
    lap_var, grad_energy = _compute_sharpness_metrics(img)
    phash_hex = _compute_dhash(img)

    failure = _classify_failure(
        width=width,
        height=height,
        mean_brightness=mean_brightness,
        luma_std=luma_std,
        lap_var=lap_var,
        grad_energy=grad_energy,
    )
    quality_ok = failure is None
    failure_str = failure.value if failure is not None else None
    quality_score = _compute_quality_score(
        mean_brightness=mean_brightness,
        luma_std=luma_std,
        lap_var=lap_var,
        grad_energy=grad_energy,
    )

    quality_metrics: QualityMetrics = {
        "width": width,
        "height": height,
        "mean_brightness": round(mean_brightness, 2),
        "luma_std": round(luma_std, 2),
        "laplacian_variance": round(lap_var, 2),
        "gradient_energy": round(grad_energy, 2),
        "quality_ok": quality_ok,
        "failure_reason": failure_str,
    }
    return {
        "valid_image": True,
        "width": width,
        "height": height,
        "mean_brightness": round(mean_brightness, 2),
        "luma_std": round(luma_std, 2),
        "laplacian_variance": round(lap_var, 2),
        "gradient_energy": round(grad_energy, 2),
        "quality_score": quality_score,
        "phash_hex": phash_hex,
        "quality_ok": quality_ok,
        "failure_reason": failure_str,
        "quality_metrics": quality_metrics,
    }


def hamming_distance_hex(hex_a: str, hex_b: str) -> int:
    """Compute bitwise Hamming distance between two 64-bit hex perceptual hashes."""
    try:
        return (int(hex_a, 16) ^ int(hex_b, 16)).bit_count()
    except ValueError:
        return 64
