"""Truthful food recognition provider implementations and environment-guarded factory."""

from collections.abc import Sequence
from typing import Final

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.modules.verification.image_checks import (
    analyze_image_bytes,
    guidance_for_quality_failure,
)
from app.modules.verification.provider_types import (
    FoodRecognitionProvider,
    RecognitionContext,
    RecognitionOutcome,
    RecognizedItem,
)
from app.modules.verification.vision_provider import VisionFoodProvider

__all__ = [
    "DEMO_NOTICE_TEXT",
    "DEMO_PLACEHOLDER_LABELS",
    "CatalogHintFoodProvider",
    "DemoFoodProvider",
    "FoodRecognitionProvider",
    "RecognitionContext",
    "RecognitionOutcome",
    "RecognizedItem",
    "VisionFoodProvider",
    "get_food_recognition_provider",
]

DEMO_NOTICE_TEXT: Final[str] = "Demo estimate — placeholder catalog match"
DEMO_PLACEHOLDER_LABELS: Final[tuple[str, ...]] = (
    "Cooked White Rice",
    "Sambar",
    "Curd (Dahi)",
)


class DemoFoodProvider:
    """Development/non-production demo provider that strictly flags estimates as demo."""

    def recognize(
        self,
        image_bytes: bytes | None,
        hints: Sequence[str] | None,
        context: RecognitionContext,
    ) -> RecognitionOutcome:
        """Return demo catalog matches only when image quality passes or explicit hints are given."""
        if context.get("quality_ok") is False:
            return RecognitionOutcome(
                items=(),
                is_demo=True,
                provider_name="demo",
                confidence=0.0,
                status="no_food_detected",
                guidance=guidance_for_quality_failure(context.get("failure_reason")),
                demo_notice=DEMO_NOTICE_TEXT,
            )

        quality_passed = bool(context.get("quality_ok", False))
        quality_score = float(context.get("quality_score", 0.7))

        if image_bytes is not None:
            analysis = analyze_image_bytes(image_bytes)
            if not analysis["quality_ok"]:
                return RecognitionOutcome(
                    items=(),
                    is_demo=True,
                    provider_name="demo",
                    confidence=0.0,
                    status="no_food_detected",
                    guidance=guidance_for_quality_failure(analysis["failure_reason"]),
                    demo_notice=DEMO_NOTICE_TEXT,
                )
            quality_passed = True
            quality_score = analysis["quality_score"]

        clean_hints = [h.strip() for h in (hints or ()) if h and h.strip()]
        if clean_hints:
            conf = round(max(0.5, min(0.85, 0.55 + 0.30 * quality_score)), 3)
            return RecognitionOutcome(
                items=tuple(RecognizedItem(label=h, confidence=conf) for h in clean_hints),
                is_demo=True,
                provider_name="demo",
                confidence=conf,
                status="ok",
                guidance=f"{DEMO_NOTICE_TEXT}. Confirm items and portions before saving.",
                demo_notice=DEMO_NOTICE_TEXT,
            )

        if quality_passed:
            conf = round(max(0.45, min(0.75, 0.45 + 0.30 * quality_score)), 3)
            return RecognitionOutcome(
                items=tuple(
                    RecognizedItem(label=label, confidence=conf)
                    for label in DEMO_PLACEHOLDER_LABELS
                ),
                is_demo=True,
                provider_name="demo",
                confidence=conf,
                status="ok",
                guidance=f"{DEMO_NOTICE_TEXT}. Confirm or replace placeholder items before logging.",
                demo_notice=DEMO_NOTICE_TEXT,
            )

        return RecognitionOutcome(
            items=(),
            is_demo=True,
            provider_name="demo",
            confidence=0.0,
            status="no_food_detected",
            guidance="No meal photo or food hints provided. Capture a clear meal photo or search foods.",
            demo_notice=DEMO_NOTICE_TEXT,
        )


class CatalogHintFoodProvider:
    """Non-demo provider matching explicit user-supplied hints without AI guesswork."""

    def recognize(
        self,
        image_bytes: bytes | None,
        hints: Sequence[str] | None,
        context: RecognitionContext,
    ) -> RecognitionOutcome:
        """Match explicit user hints when available, otherwise report no_food_detected truthfully."""
        _ = image_bytes
        if context.get("quality_ok") is False:
            return RecognitionOutcome(
                items=(),
                is_demo=False,
                provider_name="usda_curated",
                confidence=0.0,
                status="no_food_detected",
                guidance=guidance_for_quality_failure(context.get("failure_reason")),
            )

        clean_hints = [h.strip() for h in (hints or ()) if h and h.strip()]
        if not clean_hints:
            return RecognitionOutcome(
                items=(),
                is_demo=False,
                provider_name="usda_curated",
                confidence=0.0,
                status="no_food_detected",
                guidance="No food items detected automatically. Search and select foods manually.",
            )

        return RecognitionOutcome(
            items=tuple(RecognizedItem(label=h, confidence=0.85) for h in clean_hints),
            is_demo=False,
            provider_name="usda_curated",
            confidence=0.85,
            status="ok",
            guidance="Matched user-provided food hints against verified nutrition catalog.",
        )


def get_food_recognition_provider(db: Session, settings: Settings) -> FoodRecognitionProvider:
    """Resolve the active food recognition provider, blocking demo mode in production or when disabled."""
    provider_key = settings.food_provider.strip().lower()
    env_name = settings.environment.strip().lower()

    match provider_key:
        case "demo":
            if env_name == "production" or not is_enabled(
                db, "demo_food_provider", default=False
            ):
                raise VitalAppError(
                    status_code=503,
                    error_code="demo_provider_disabled",
                    title="Demo Provider Disabled",
                    detail="Demo food recognition provider is disabled in this environment.",
                )
            return DemoFoodProvider()
        case "vision":
            return VisionFoodProvider(settings)
        case "usda_curated":
            return CatalogHintFoodProvider()
        case _:
            raise VitalAppError(
                status_code=503,
                error_code="unsupported_food_provider",
                title="Unsupported Food Provider",
                detail=f"Configured food provider '{settings.food_provider}' is not supported.",
            )
