"""Deterministic read-only Sample Day preview payload (no DB writes)."""

from typing import Any


def build_sample_day_payload() -> dict[str, Any]:
    """Return an illustrative, demo-badged Aura day preview for Welcome Step 1."""
    return {
        "is_demo": True,
        "demo_badge": "Sample Day · Demo Preview",
        "momentum_pct": 68,
        "rhythm_days": 5,
        "rhythm_grace_days_remaining": 2,
        "missions": [
            {
                "id": "sample-wake",
                "scheduled_time": "07:00",
                "activity_type": "wake_up",
                "title": "Morning check-in & light stretch",
                "status": "done",
                "status_label": "Done",
            },
            {
                "id": "sample-breakfast",
                "scheduled_time": "08:30",
                "activity_type": "meal",
                "title": "Fuel · Vegetable Poha + Curd Bowl",
                "status": "done",
                "status_label": "Done",
            },
            {
                "id": "sample-flow",
                "scheduled_time": "11:00",
                "activity_type": "hydration",
                "title": "Flow · Mid-day water (+250 ml)",
                "status": "done",
                "status_label": "Done",
            },
            {
                "id": "sample-train",
                "scheduled_time": "18:00",
                "activity_type": "workout",
                "title": "Train · 20-min Express Home Mobility & Strength",
                "status": "due",
                "status_label": "Still open",
            },
            {
                "id": "sample-dinner",
                "scheduled_time": "20:30",
                "activity_type": "meal",
                "title": "Fuel · Dal Tadka, Rotis & Salad",
                "status": "upcoming",
                "status_label": "Still open",
            },
        ],
        "fuel": {
            "is_demo": True,
            "calories_consumed": 1340,
            "calorie_range_min": 1850,
            "calorie_range_max": 2050,
            "protein_g": 68,
            "protein_target_g": 105,
            "carbs_g": 152,
            "carbs_target_g": 215,
            "fat_g": 42,
            "fat_target_g": 62,
            "fibre_g": 22,
            "fibre_target_g": 28,
            "note": "Illustrative sample macros only; your personal Aura Plan adapts to you.",
        },
        "flow": {
            "is_demo": True,
            "logged_ml": 1500,
            "target_ml": 2250,
            "quick_add_preview_ml": 250,
            "eah_caution": "Sip steadily rather than exceeding ~800 mL/hour.",
        },
        "train": {
            "is_demo": True,
            "title": "20-min Express Home Mobility & Strength",
            "modality": "home",
            "duration_minutes": 20,
            "status_label": "Still open",
            "exercises": [
                {"name": "Thoracic Cat-Cow Flow", "sets": 2, "reps": "8 controlled reps"},
                {"name": "Bodyweight Squat to Chair", "sets": 3, "reps": "10 reps"},
                {"name": "Incline Push-Up", "sets": 3, "reps": "8 reps"},
            ],
        },
        "non_diagnostic_notice": (
            "Sample Day uses illustrative demo values for preview only; VITAL targets are wellness guidance, not medical diagnosis."
        ),
        "source_ids": [
            "who-pa-2020",
            "icmr-nin-dgi-2024",
            "efsa-water-2010",
            "habit-formation-2024",
        ],
    }
