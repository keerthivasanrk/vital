"""Calisthenics skill-ladder and bodyweight strength exercise catalog."""

from typing import Final

from app.modules.fitness.catalog_data.schema import (
    ExerciseRow,
    ExerciseSeedDict,
    expand_exercise_rows,
)

_CALISTHENICS_ROWS: Final[tuple[ExerciseRow, ...]] = (
    # Push-up ladder (preserving Phase 0-3 orders 1..4 verbatim)
    ExerciseRow("Wall Push-Up", "calisthenics", ("chest", "triceps", "shoulders"), "beginner", ("wall",), 3, "10-15", 60, ("Incline Push-Up",), "pushups", 0, "push_plank"),
    ExerciseRow("Incline Push-Up", "calisthenics", ("chest", "triceps", "shoulders"), "beginner", ("none",), 3, "8-12", 60, ("Wall Push-Up",), "pushups", 1, "push_plank"),
    ExerciseRow("Standard Push-Up", "calisthenics", ("chest", "triceps", "core"), "beginner", ("none",), 3, "10-15", 75, ("Incline Push-Up",), "pushups", 2, "push_plank"),
    ExerciseRow("Diamond Push-Up", "calisthenics", ("triceps", "chest"), "intermediate", ("none",), 3, "8-12", 90, ("Standard Push-Up",), "pushups", 3, "push_plank"),
    ExerciseRow("Archer Push-Up", "calisthenics", ("chest", "shoulders", "triceps"), "advanced", ("none",), 4, "6-10", 120, ("Diamond Push-Up",), "pushups", 4, "push_plank"),
    ExerciseRow("Pseudo-Planche Push-Up", "calisthenics", ("front_delts", "chest", "triceps"), "advanced", ("none",), 4, "6-10", 120, ("Archer Push-Up",), "pushups", 5, "push_plank"),
    ExerciseRow("One-Arm Push-Up Progression", "calisthenics", ("chest", "triceps", "core"), "advanced", ("none",), 4, "3-6 each", 150, ("Archer Push-Up",), "pushups", 6, "push_plank"),
    # Pull-up ladder (preserving Phase 0-3 orders 1..4 verbatim)
    ExerciseRow("Dead Hang & Scapular Pull", "calisthenics", ("lats", "forearms", "upper_back"), "beginner", ("pullup_bar",), 3, "8-12", 60, ("Australian Body Row",), "pullups", 0, "pull_hang"),
    ExerciseRow("Australian Body Row", "calisthenics", ("back", "biceps"), "beginner", ("bar",), 3, "8-12", 75, ("Resistance Band Row",), "pullups", 1, "row_pull"),
    ExerciseRow("Negative Pull-Up", "calisthenics", ("lats", "biceps"), "beginner", ("pullup_bar",), 3, "5-8", 90, ("Australian Body Row",), "pullups", 2, "pull_hang"),
    ExerciseRow("Standard Pull-Up", "calisthenics", ("lats", "biceps", "core"), "intermediate", ("pullup_bar",), 4, "5-10", 120, ("Negative Pull-Up",), "pullups", 3, "pull_hang"),
    ExerciseRow("Muscle-Up", "calisthenics", ("lats", "chest", "triceps"), "advanced", ("pullup_bar",), 4, "3-6", 150, ("Standard Pull-Up",), "pullups", 4, "pull_hang"),
    # Dips ladder
    ExerciseRow("Bench Dip", "calisthenics", ("triceps", "front_delts"), "beginner", ("bench",), 3, "10-15", 60, ("Incline Push-Up",), "dips", 1, "push_plank"),
    ExerciseRow("Parallel Bar Support Hold", "calisthenics", ("shoulders", "triceps", "core"), "beginner", ("dip_bars",), 3, "20-40s", 60, ("Bench Dip",), "dips", 2, "push_plank"),
    ExerciseRow("Negative Parallel Bar Dip", "calisthenics", ("chest", "triceps", "shoulders"), "intermediate", ("dip_bars",), 3, "5-8", 90, ("Parallel Bar Support Hold",), "dips", 3, "push_plank"),
    ExerciseRow("Parallel Bar Dip", "calisthenics", ("chest", "triceps", "front_delts"), "intermediate", ("dip_bars",), 4, "8-12", 120, ("Negative Parallel Bar Dip",), "dips", 4, "push_plank"),
    ExerciseRow("Gymnastic Ring Dip", "calisthenics", ("chest", "triceps", "shoulders"), "advanced", ("rings",), 4, "6-10", 120, ("Parallel Bar Dip",), "dips", 5, "push_plank"),
    # Squat-pistol ladder
    ExerciseRow("Assisted Split Squat", "calisthenics", ("quads", "glutes"), "beginner", ("none",), 3, "10-12 each", 60, ("Bodyweight Squat",), "squat_pistol", 1, "lunge_split"),
    ExerciseRow("Cossack Squat", "calisthenics", ("quads", "adductors", "glutes"), "intermediate", ("none",), 3, "8-10 each", 75, ("Assisted Split Squat",), "squat_pistol", 2, "squat_hinge"),
    ExerciseRow("Shrimp Squat", "calisthenics", ("quads", "glutes", "balance"), "intermediate", ("none",), 3, "6-10 each", 90, ("Cossack Squat",), "squat_pistol", 3, "lunge_split"),
    ExerciseRow("Box Pistol Squat", "calisthenics", ("quads", "glutes", "core"), "advanced", ("box",), 4, "5-8 each", 105, ("Shrimp Squat",), "squat_pistol", 4, "squat_hinge"),
    ExerciseRow("Full Pistol Squat", "calisthenics", ("quads", "glutes", "core"), "advanced", ("none",), 4, "5-8 each", 120, ("Box Pistol Squat",), "squat_pistol", 5, "squat_hinge"),
    # Hinge-bridge ladder
    ExerciseRow("Glute Bridge", "calisthenics", ("glutes", "hamstrings"), "beginner", ("none",), 3, "12-15", 60, ("Single-Leg Glute Bridge",), "hinge_bridge", 1, "squat_hinge"),
    ExerciseRow("Single-Leg Glute Bridge", "calisthenics", ("glutes", "hamstrings", "core"), "beginner", ("none",), 3, "10-12 each", 60, ("Glute Bridge",), "hinge_bridge", 2, "squat_hinge"),
    ExerciseRow("Nordic Curl Eccentric", "calisthenics", ("hamstrings", "glutes"), "intermediate", ("none",), 3, "4-6", 120, ("Single-Leg Glute Bridge",), "hinge_bridge", 3, "squat_hinge"),
    ExerciseRow("Full Nordic Hamstring Curl", "calisthenics", ("hamstrings", "glutes", "calves"), "advanced", ("none",), 4, "4-8", 150, ("Nordic Curl Eccentric",), "hinge_bridge", 4, "squat_hinge"),
    # Core-hold ladder (preserving Phase 0-3 orders 1..2 verbatim)
    ExerciseRow("Plank Hold", "calisthenics", ("core",), "beginner", ("none",), 3, "30-60s", 60, ("Dead Bug",), "core_hold", 1, "core_brace"),
    ExerciseRow("Hollow Body Hold", "calisthenics", ("core",), "intermediate", ("none",), 3, "30-45s", 60, ("Plank Hold",), "core_hold", 2, "core_brace"),
    ExerciseRow("Side Plank Hold", "calisthenics", ("obliques", "core", "glutes"), "beginner", ("none",), 3, "30-45s each", 45, ("Plank Hold",), "core_hold", 3, "core_brace"),
    ExerciseRow("Tuck L-Sit Hold", "calisthenics", ("core", "hip_flexors", "triceps"), "intermediate", ("parallettes",), 4, "15-30s", 90, ("Hollow Body Hold",), "core_hold", 4, "core_brace"),
    ExerciseRow("Full L-Sit Hold", "calisthenics", ("core", "hip_flexors", "shoulders"), "advanced", ("parallettes",), 4, "15-25s", 120, ("Tuck L-Sit Hold",), "core_hold", 5, "core_brace"),
    # Handstand ladder (preserving Wall Handstand Hold order 1 verbatim)
    ExerciseRow("Pike Push-Up", "calisthenics", ("shoulders", "triceps"), "beginner", ("none",), 3, "8-12", 75, ("Wall Handstand Hold",), "handstand", 0, "press_overhead"),
    ExerciseRow("Wall Handstand Hold", "calisthenics", ("shoulders", "core"), "intermediate", ("wall",), 3, "20-45s", 90, ("Pike Push-Up",), "handstand", 1, "press_overhead"),
    ExerciseRow("Wall Handstand Shoulder Tap", "calisthenics", ("shoulders", "core", "obliques"), "intermediate", ("wall",), 3, "8-12 each", 90, ("Wall Handstand Hold",), "handstand", 2, "press_overhead"),
    ExerciseRow("Wall Handstand Push-Up", "calisthenics", ("shoulders", "triceps", "core"), "advanced", ("wall",), 4, "4-8", 120, ("Wall Handstand Shoulder Tap",), "handstand", 3, "press_overhead"),
    # Planche & lever ladder
    ExerciseRow("Planche Lean", "calisthenics", ("front_delts", "core", "wrists"), "intermediate", ("none",), 4, "15-30s", 90, ("Standard Push-Up",), "planche_lever", 1, "push_plank"),
    ExerciseRow("Tuck Front Lever Hold", "calisthenics", ("lats", "core", "upper_back"), "intermediate", ("pullup_bar",), 4, "12-25s", 120, ("Standard Pull-Up",), "planche_lever", 2, "pull_hang"),
    ExerciseRow("Tuck Planche Hold", "calisthenics", ("front_delts", "core", "triceps"), "advanced", ("parallettes",), 4, "10-20s", 120, ("Planche Lean",), "planche_lever", 3, "push_plank"),
    ExerciseRow("Straddle Front Lever Hold", "calisthenics", ("lats", "core", "rear_delts"), "advanced", ("pullup_bar",), 4, "8-15s", 150, ("Tuck Front Lever Hold",), "planche_lever", 4, "pull_hang"),
    # Additional calisthenics staples
    ExerciseRow("Dead Bug", "calisthenics", ("core", "deep_abs"), "beginner", ("none",), 3, "10 each", 45, ("Plank Hold",), None, 0, "core_brace"),
    ExerciseRow("Chin-Up", "calisthenics", ("biceps", "lats"), "intermediate", ("pullup_bar",), 4, "6-10", 120, ("Standard Pull-Up",), None, 0, "pull_hang"),
    ExerciseRow("Neutral-Grip Pull-Up", "calisthenics", ("lats", "biceps", "brachioradialis"), "intermediate", ("pullup_bar",), 4, "6-10", 120, ("Chin-Up",), None, 0, "pull_hang"),
    ExerciseRow("Decline Push-Up", "calisthenics", ("upper_chest", "shoulders", "triceps"), "intermediate", ("box",), 3, "8-12", 75, ("Standard Push-Up",), None, 0, "push_plank"),
    ExerciseRow("Hanging Knee Raise", "calisthenics", ("core", "hip_flexors"), "beginner", ("pullup_bar",), 3, "10-15", 60, ("Hollow Body Hold",), None, 0, "core_brace"),
    ExerciseRow("Toes-to-Bar", "calisthenics", ("core", "lats", "hip_flexors"), "advanced", ("pullup_bar",), 4, "8-12", 90, ("Hanging Knee Raise",), None, 0, "core_brace"),
)

CALISTHENICS_EXERCISES: Final[tuple[ExerciseSeedDict, ...]] = expand_exercise_rows(
    _CALISTHENICS_ROWS
)
