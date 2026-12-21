"""Shared value types and Protocol boundary for food recognition providers."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal, Protocol, TypedDict


class RecognitionContext(TypedDict, total=False):
    """Typed context passed into food recognition providers."""

    quality_ok: bool
    failure_reason: str | None
    quality_score: float
    meal_type: str
    cooking_richness: str


@dataclass(frozen=True, slots=True)
class RecognizedItem:
    """Single recognized food label candidate from a provider."""

    label: str
    confidence: float


@dataclass(frozen=True, slots=True)
class RecognitionOutcome:
    """Structured outcome returned by any FoodRecognitionProvider."""

    items: tuple[RecognizedItem, ...]
    is_demo: bool
    provider_name: str
    confidence: float
    status: Literal["ok", "no_food_detected"]
    guidance: str
    demo_notice: str | None = None


class FoodRecognitionProvider(Protocol):
    """Provider boundary for recognizing food items from camera evidence and hints."""

    def recognize(
        self,
        image_bytes: bytes | None,
        hints: Sequence[str] | None,
        context: RecognitionContext,
    ) -> RecognitionOutcome:
        """Recognize food items from image bytes and/or hints without inventing false positives."""
        ...
