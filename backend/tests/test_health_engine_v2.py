"""Golden worked fixtures, Conservative Mode matrix, explainers, and invariants for Health Engine v2."""

import itertools

import pytest

from app.modules.health.engine import (
    CALORIE_FLOOR_DEFAULT,
    CALORIE_FLOOR_FEMALE,
    CALORIE_FLOOR_MALE,
    FORMULA_VERSION,
    MICRONUTRIENT_TUL,
    build_aura_plan_explanations,
    build_qualitative_explanations,
    calculate_activity_and_sleep_targets,
    calculate_bmi,
    calculate_bmr,
    calculate_body_metrics_optional,
    calculate_calorie_envelope,
    calculate_hydration_target,
    calculate_nutrition_targets,
    calculate_readiness_score,
    calculate_tdee,
    evaluate_conservative_mode,
)
from app.modules.health.references import SCIENTIFIC_REFERENCE_IDS, SCIENTIFIC_REFERENCES


def test_references_registry_has_19_verified_entries():
    assert len(SCIENTIFIC_REFERENCES) == 19
    assert len(SCIENTIFIC_REFERENCE_IDS) == 19
    assert {"maughan-bhi-2016", "acsm-progression-2009", "movenet-apache-2021"}.issubset(
        SCIENTIFIC_REFERENCE_IDS
    )
    required_keys = {
        "id", "org", "title", "source", "url", "publication_year", "version",
        "licence", "intended_population", "mapped_rule", "evidence_limitation",
        "last_verified_at", "reviewer", "review_status", "review_notes", "is_active",
    }
    for entry in SCIENTIFIC_REFERENCES:
        assert required_keys.issubset(entry.keys())
        assert entry["is_active"] is True
        assert entry["review_status"] == "pending_clinical_signoff"
    assert FORMULA_VERSION == "vital-health-v2.0.0"


@pytest.mark.parametrize(
    ("weight", "height", "age", "sex", "bf", "country", "expected_kcal", "expected_eq", "review"),
    [
        (70.0, 172.0, 30, "male", None, "IN", 1630.0, "mifflin_st_jeor_male", False),
        (58.0, 160.0, 29, "female", None, "US", 1274.0, "mifflin_st_jeor_female", False),
        (70.0, 172.0, 30, "other", None, "IN", 1547.0, "mifflin_st_jeor_midpoint_review", True),
        (80.0, 178.0, 32, "male", 15.0, "IN", 1838.8, "katch_mcardle", False),
    ],
)
def test_golden_bmr_equations_and_south_asian_uncertainty(
    weight: float, height: float, age: int, sex: str, bf: float | None, country: str,
    expected_kcal: float, expected_eq: str, review: bool,
):
    res = calculate_bmr(weight_kg=weight, height_cm=height, age_years=age, biological_sex=sex, body_fat_pct=bf, country=country)
    assert res.bmr_kcal == expected_kcal
    assert res.equation == expected_eq
    assert res.requires_professional_review is review
    assert set(res.source_ids).issubset(SCIENTIFIC_REFERENCE_IDS)
    if country == "IN" and bf is None:
        assert "-5%" in res.bmr_uncertainty_note
        assert "-7%" in res.bmr_uncertainty_note


@pytest.mark.parametrize(
    ("weight_kg", "height_cm", "country", "expected_cat", "expected_who"),
    [
        (66.18, 170.0, "IN", "normal_asian_cutoff", "normal"),
        (66.47, 170.0, "IN", "overweight_asian_cutoff", "normal"),
        (72.25, 170.0, "IN", "obese_asian_cutoff", "overweight"),
        (66.47, 170.0, "US", "normal", "normal"),
    ],
)
def test_golden_bmi_cutoffs_whtr_and_optional_skip(
    weight_kg: float, height_cm: float, country: str, expected_cat: str, expected_who: str
):
    res = calculate_bmi(weight_kg=weight_kg, height_cm=height_cm, country=country, waist_cm=85.0)
    assert res.category == expected_cat
    assert res.standard_who_category == expected_who
    assert res.waist_to_height_ratio == 0.5
    assert res.whtr_risk_band == "increased"
    assert set(res.source_ids).issubset(SCIENTIFIC_REFERENCE_IDS)

    athletic = calculate_bmi(weight_kg=86.0, height_cm=175.0, country="IN", body_fat_pct=14.0)
    assert athletic.lean_mass_guard_triggered is True

    skipped = calculate_body_metrics_optional(weight_kg=None, height_cm=170.0, country="IN")
    assert skipped.mode == "qualitative_no_numbers"
    assert set(skipped.source_ids).issubset(SCIENTIFIC_REFERENCE_IDS)


def test_golden_icmr_micronutrients_tuls_and_dietary_patterns():
    male = calculate_nutrition_targets(
        weight_kg=70.0, bmi=23.6, tdee_kcal=2500.0, primary_objective="general_fitness",
        biological_sex="male", dietary_pattern="jain",
    )
    assert male.micronutrients["iron_mg"] == 19.0
    assert male.micronutrients["calcium_mg"] == 1000.0
    assert male.micronutrients["zinc_mg"] == 17.0
    assert male.micronutrients["magnesium_mg"] == 440.0
    assert male.micronutrients["folate_mcg"] == 300.0
    assert male.micronutrients["vitamin_b12_mcg"] == 2.2
    assert male.micronutrients["vitamin_c_mg"] == 80.0
    assert male.micronutrients["vitamin_d_mcg"] == 15.0
    assert male.micronutrients["vitamin_a_mcg"] == 1000.0
    assert male.micronutrients["sodium_mg"] == 2000.0
    assert male.micronutrients["potassium_mg"] == 3500.0
    assert male.sodium_max_mg == 2000
    assert male.added_sugar_max_g <= round(male.calorie_target_kcal * 0.05 / 4.0) + 1
    assert any("jain" in s.lower() for s in male.safety_adjustments)

    female = calculate_nutrition_targets(
        weight_kg=55.0, bmi=21.5, tdee_kcal=1950.0, primary_objective="general_fitness",
        biological_sex="female", dietary_pattern="vegan",
    )
    assert female.micronutrients["iron_mg"] == 29.0
    assert female.micronutrients["zinc_mg"] == 13.2
    assert female.micronutrients["magnesium_mg"] == 370.0
    assert female.micronutrients["folate_mcg"] == 220.0
    assert female.micronutrients["vitamin_c_mg"] == 65.0
    assert female.micronutrients["vitamin_a_mcg"] == 840.0
    assert any("vegan" in s.lower() for s in female.safety_adjustments)
    assert MICRONUTRIENT_TUL["iron_mg"] == 45.0
    assert MICRONUTRIENT_TUL["calcium_mg"] == 2500.0
    assert MICRONUTRIENT_TUL["vitamin_d_mcg"] == 100.0


def test_golden_hydration_activity_sleep_and_readiness():
    hyd = calculate_hydration_target(70.0, hot_climate=True, exercise_minutes=60)
    assert hyd.baseline_ml == 2450
    assert hyd.hydration_ml == 3300
    assert hyd.hourly_clearance_cap_ml == 800
    assert set(hyd.source_ids).issubset(SCIENTIFIC_REFERENCE_IDS)

    skipped_hyd = calculate_hydration_target(None)
    assert skipped_hyd.hydration_ml == 2000

    act = calculate_activity_and_sleep_targets(is_conservative=False, goal="weight_loss")
    assert act.weekly_aerobic_min_minutes == 150
    assert act.weekly_aerobic_target_minutes == 300
    assert act.weekly_strength_days == 2
    assert (act.sleep_min_hours, act.sleep_max_hours) == (7.0, 9.0)
    assert set(act.source_ids).issubset(SCIENTIFIC_REFERENCE_IDS)

    primed = calculate_readiness_score(8.0, 1, 1, resting_hr_delta=0)
    assert primed.score == 100
    assert primed.band == "primed"
    assert sum(primed.weights.values()) == pytest.approx(1.0)

    recover = calculate_readiness_score(4.0, 5, 5, resting_hr_delta=10)
    assert recover.score < 45
    assert recover.band == "recover"


@pytest.mark.parametrize(
    ("kwargs", "expect_block", "expect_max_def", "expect_no_num", "expect_prot_cap"),
    [
        ({"parq_flagged": True, "parq_red_flags": ["chest_pain"]}, True, 0, False, None),
        ({"parq_flagged": True}, False, 200, False, None),
        ({"pregnancy_or_breastfeeding": True}, True, 0, False, None),
        ({"conditions": ["kidney_disease"]}, False, 200, False, 0.9),
        ({"conditions": ["diabetes", "hypertension"]}, False, 250, False, None),
        ({"conditions": ["thyroid"]}, False, 250, False, None),
        ({"injuries": ["knee_pain"]}, False, 500, False, None),
        ({"ed_safeguard_flag": True}, True, 0, True, None),
        ({"bmi": 17.8}, True, 0, False, None),
    ],
)
def test_conservative_mode_safety_matrix(
    kwargs: dict, expect_block: bool, expect_max_def: int, expect_no_num: bool, expect_prot_cap: float | None
):
    profile = evaluate_conservative_mode(**kwargs)
    assert profile.active is True
    assert profile.block_deficit is expect_block
    assert profile.max_deficit_kcal <= expect_max_def
    assert profile.suggest_no_numbers is expect_no_num
    assert profile.max_protein_per_kg == expect_prot_cap
    assert set(profile.source_ids).issubset(SCIENTIFIC_REFERENCE_IDS)

    if expect_prot_cap is not None:
        capped = calculate_nutrition_targets(
            weight_kg=80.0, bmi=25.0, tdee_kcal=2500.0, primary_objective="muscle_building",
            biological_sex="male", conservative_profile=profile,
        )
        assert capped.protein_g <= round(80.0 * 1.0)
        assert capped.conservative_mode is True


def test_explanations_and_qualitative_no_numbers_mode():
    bmi = calculate_bmi(weight_kg=70.0, height_cm=172.0, country="IN", waist_cm=82.0)
    bmr = calculate_bmr(weight_kg=70.0, height_cm=172.0, age_years=30, biological_sex="male")
    tdee = calculate_tdee(bmr_kcal=bmr.bmr_kcal, activity_level="moderately_active")
    tgt = calculate_nutrition_targets(weight_kg=70.0, bmi=bmi.bmi, tdee_kcal=tdee.tdee_kcal, primary_objective="weight_loss", biological_sex="male")

    expl = build_aura_plan_explanations(bmi_result=bmi, bmr_result=bmr, tdee_result=tdee, target_result=tgt)
    assert set(expl.keys()) == {"calories", "protein_macros", "hydration", "activity_sleep", "body_context"}
    for card in expl.values():
        assert card.formula
        assert card.inputs
        assert card.assumptions
        assert card.limitations
        assert len(card.source_ids) >= 1
        assert set(card.source_ids).issubset(SCIENTIFIC_REFERENCE_IDS)

    qual = build_qualitative_explanations(reason="no_numbers_mode")
    assert qual["calories"].value is None
    assert qual["calories"].range is None
    assert qual["protein_macros"].value is None
    assert qual["body_context"].value is None
    for card in qual.values():
        assert len(card.source_ids) >= 1
        assert set(card.source_ids).issubset(SCIENTIFIC_REFERENCE_IDS)


def test_parameterized_grid_invariants_and_monotonicity():
    for age, weight, height, sex, goal, activity in itertools.product(
        (18, 35, 60, 75), (38.0, 62.0, 95.0, 140.0), (145.0, 170.0, 200.0),
        ("male", "female", "other"), ("weight_loss", "general_fitness", "muscle_building"),
        ("sedentary", "moderately_active", "extremely_active"),
    ):
        bmi = calculate_bmi(weight_kg=weight, height_cm=height, country="IN")
        bmr = calculate_bmr(weight_kg=weight, height_cm=height, age_years=age, biological_sex=sex)
        tdee = calculate_tdee(bmr_kcal=bmr.bmr_kcal, activity_level=activity)
        env = calculate_calorie_envelope(
            weight_kg=weight, bmi=bmi.bmi, tdee_kcal=tdee.tdee_kcal,
            primary_objective=goal, biological_sex=sex, country="IN",
        )
        tgt = calculate_nutrition_targets(
            weight_kg=weight, bmi=bmi.bmi, tdee_kcal=tdee.tdee_kcal,
            primary_objective=goal, biological_sex=sex, country="IN",
        )
        floor = CALORIE_FLOOR_MALE if sex == "male" else CALORIE_FLOOR_FEMALE if sex == "female" else CALORIE_FLOOR_DEFAULT
        assert tgt.calorie_target_kcal >= floor
        assert env.calorie_range_min <= tgt.calorie_target_kcal <= env.calorie_range_max
        assert tgt.protein_g >= 0.8 * weight
        assert tgt.carbs_g >= 30
        assert tgt.fat_g >= 30
        assert 1600 <= tgt.hydration_ml <= 4800

    bmr_light = calculate_bmr(weight_kg=60.0, height_cm=170.0, age_years=30, biological_sex="male")
    bmr_heavy = calculate_bmr(weight_kg=80.0, height_cm=170.0, age_years=30, biological_sex="male")
    assert bmr_heavy.bmr_kcal > bmr_light.bmr_kcal

    bmr_young = calculate_bmr(weight_kg=70.0, height_cm=170.0, age_years=25, biological_sex="female")
    bmr_older = calculate_bmr(weight_kg=70.0, height_cm=170.0, age_years=55, biological_sex="female")
    assert bmr_older.bmr_kcal < bmr_young.bmr_kcal
