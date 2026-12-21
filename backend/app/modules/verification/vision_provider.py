"""OpenAI-compatible multimodal Vision food recognition provider."""

import base64
import json
from collections.abc import Sequence
from typing import Final, Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.core.config import Settings
from app.core.errors import VitalAppError
from app.modules.verification.image_checks import guidance_for_quality_failure
from app.modules.verification.provider_types import (
    RecognitionContext,
    RecognitionOutcome,
    RecognizedItem,
)

DEFAULT_OPENAI_BASE: Final[str] = "https://api.openai.com/v1"


class _VisionDetectedItem(BaseModel):
    model_config = ConfigDict(frozen=True)

    label: str = Field(min_length=1, max_length=160)
    confidence: float = Field(ge=0.0, le=1.0)


class _VisionResponseSchema(BaseModel):
    model_config = ConfigDict(frozen=True)

    status: Literal["ok", "no_food_detected"]
    items: list[_VisionDetectedItem] = Field(default_factory=list)
    confidence: float = Field(ge=0.0, le=1.0)
    guidance: str = Field(default="", max_length=500)


class VisionFoodProvider:
    """OpenAI-compatible multimodal JSON-schema food recognition provider."""

    def __init__(self, settings: Settings) -> None:
        if not settings.vision_api_key:
            raise VitalAppError(
                status_code=503,
                error_code="vision_provider_unconfigured",
                title="Vision Provider Unconfigured",
                detail="Vision food recognition requires VITAL_VISION_API_KEY.",
            )
        self._api_key = settings.vision_api_key
        self._base_url = (settings.vision_api_base or DEFAULT_OPENAI_BASE).rstrip("/")
        self._model = settings.vision_model

    def recognize(
        self,
        image_bytes: bytes | None,
        hints: Sequence[str] | None,
        context: RecognitionContext,
    ) -> RecognitionOutcome:
        """Call multimodal vision model with strict JSON schema validation and timeout."""
        if context.get("quality_ok") is False:
            return RecognitionOutcome(
                items=(),
                is_demo=False,
                provider_name="vision",
                confidence=0.0,
                status="no_food_detected",
                guidance=guidance_for_quality_failure(context.get("failure_reason")),
            )
        if image_bytes is None:
            return RecognitionOutcome(
                items=(),
                is_demo=False,
                provider_name="vision",
                confidence=0.0,
                status="no_food_detected",
                guidance="A live meal photo is required for vision food recognition.",
            )

        b64_img = base64.b64encode(image_bytes).decode("ascii")
        hint_text = ", ".join(h.strip() for h in (hints or ()) if h.strip())
        prompt = (
            "Identify visible foods in this meal photo. If no food is clearly visible, "
            "return status='no_food_detected' with items=[] and clear guidance."
        )
        if hint_text:
            prompt += f" User hints: {hint_text}."

        payload = {
            "model": self._model,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:image/jpeg;base64,{b64_img}"},
                        },
                    ],
                }
            ],
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": "food_recognition",
                    "strict": True,
                    "schema": _VisionResponseSchema.model_json_schema(),
                },
            },
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        try:
            with httpx.Client(timeout=httpx.Timeout(12.0, connect=5.0)) as client:
                resp = client.post(
                    f"{self._base_url}/chat/completions", json=payload, headers=headers
                )
                resp.raise_for_status()
                body = resp.json()
                raw_content = body["choices"][0]["message"]["content"]
                parsed = _VisionResponseSchema.model_validate(
                    json.loads(raw_content) if isinstance(raw_content, str) else raw_content
                )
        except (
            httpx.HTTPError,
            KeyError,
            IndexError,
            TypeError,
            ValueError,
            ValidationError,
        ) as exc:
            raise VitalAppError(
                status_code=502,
                error_code="vision_provider_failed",
                title="Food Recognition Failed",
                detail=f"Vision recognition request failed: {exc}",
            ) from exc

        items = tuple(RecognizedItem(label=i.label, confidence=i.confidence) for i in parsed.items)
        if parsed.status == "no_food_detected" or not items:
            return RecognitionOutcome(
                items=(),
                is_demo=False,
                provider_name="vision",
                confidence=0.0,
                status="no_food_detected",
                guidance=parsed.guidance or "No food clearly visible. Retake a brighter meal photo.",
            )
        return RecognitionOutcome(
            items=items,
            is_demo=False,
            provider_name="vision",
            confidence=parsed.confidence,
            status="ok",
            guidance=parsed.guidance or "Confirm recognized items and portions before saving.",
        )
