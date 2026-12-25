"""Multimodal voice/NL, barcode, OCR label, custom food, and error-report routes for Nutrition."""

from typing import Any

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.nutrition import service
from app.modules.nutrition.schemas import (
    CustomFoodCreateRequest,
    FoodErrorReportRequest,
    LabelOcrParseRequest,
    VoiceMealParseRequest,
)

router_extras = APIRouter()


@router_extras.post("/meals/parse")
def parse_meal_voice_or_text(
    payload: VoiceMealParseRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.parse_meal_text_for_user(
        db, user, text=payload.text, language=payload.language
    )


@router_extras.get("/foods/barcode/{barcode}")
def get_food_by_barcode(
    barcode: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.lookup_barcode(db, barcode, viewer_user_id=user.id)


@router_extras.post("/foods/ocr-parse")
def parse_food_label_ocr(
    payload: LabelOcrParseRequest,
    _: User = Depends(get_current_user),
) -> dict[str, Any]:
    return service.parse_nutrition_label_ocr(payload.raw_text)


@router_extras.post("/foods/custom", status_code=status.HTTP_201_CREATED)
def create_custom_food(
    payload: CustomFoodCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.submit_custom_food(db, user, payload)


@router_extras.post("/foods/{food_id}/report-error", status_code=status.HTTP_201_CREATED)
def report_food_error(
    food_id: str,
    payload: FoodErrorReportRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.submit_food_error_report(db, user, food_id, payload)
