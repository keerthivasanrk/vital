"""Gym upper-body strength exercise catalog (chest, back, shoulders, arms)."""

from typing import Final

from app.modules.fitness.catalog_data.schema import (
    ExerciseRow,
    ExerciseSeedDict,
    expand_exercise_rows,
)

_GYM_UPPER_ROWS: Final[tuple[ExerciseRow, ...]] = (
    # Chest
    ExerciseRow("Barbell Bench Press", "gym", ("chest", "triceps", "front_delts"), "intermediate", ("barbell", "bench"), 4, "6-10", 120, ("Dumbbell Bench Press", "Standard Push-Up"), None, 0, "push_plank"),
    ExerciseRow("Incline Barbell Bench Press", "gym", ("upper_chest", "front_delts", "triceps"), "intermediate", ("barbell", "bench"), 4, "6-10", 120, ("Incline Dumbbell Press",), None, 0, "push_plank"),
    ExerciseRow("Decline Barbell Bench Press", "gym", ("lower_chest", "triceps"), "intermediate", ("barbell", "bench"), 3, "8-12", 120, ("Weighted Dip",), None, 0, "push_plank"),
    ExerciseRow("Dumbbell Bench Press", "gym", ("chest", "triceps", "front_delts"), "beginner", ("dumbbells", "bench"), 3, "8-12", 90, ("Barbell Bench Press",), None, 0, "push_plank"),
    ExerciseRow("Incline Dumbbell Press", "gym", ("upper_chest", "shoulders", "triceps"), "beginner", ("dumbbells", "bench"), 3, "8-12", 90, ("Incline Barbell Bench Press",), None, 0, "push_plank"),
    ExerciseRow("Machine Chest Press", "gym", ("chest", "triceps"), "beginner", ("machine",), 3, "10-12", 75, ("Dumbbell Bench Press",), None, 0, "push_plank"),
    ExerciseRow("Cable Chest Fly", "gym", ("chest", "front_delts"), "beginner", ("cable_machine",), 3, "12-15", 60, ("Pec Deck Machine Fly",), None, 0, "push_plank"),
    ExerciseRow("Pec Deck Machine Fly", "gym", ("chest",), "beginner", ("machine",), 3, "12-15", 60, ("Cable Chest Fly",), None, 0, "push_plank"),
    ExerciseRow("Weighted Dip", "gym", ("lower_chest", "triceps", "shoulders"), "advanced", ("dip_bars", "weight_belt"), 4, "6-10", 120, ("Parallel Bar Dip",), None, 0, "push_plank"),
    # Back
    ExerciseRow("Lat Pulldown", "gym", ("lats", "biceps"), "beginner", ("cable_machine",), 3, "10-12", 90, ("Negative Pull-Up",), None, 0, "pull_hang"),
    ExerciseRow("Wide-Grip Lat Pulldown", "gym", ("lats", "teres_major"), "beginner", ("cable_machine",), 3, "10-12", 90, ("Lat Pulldown",), None, 0, "pull_hang"),
    ExerciseRow("Close-Grip Neutral Lat Pulldown", "gym", ("lats", "biceps", "rhomboids"), "beginner", ("cable_machine",), 3, "10-12", 90, ("Lat Pulldown",), None, 0, "pull_hang"),
    ExerciseRow("Barbell Bent-Over Row", "gym", ("lats", "rhomboids", "rear_delts"), "intermediate", ("barbell",), 4, "6-10", 120, ("Chest-Supported Dumbbell Row",), None, 0, "row_pull"),
    ExerciseRow("Pendlay Row", "gym", ("upper_back", "lats", "posterior_chain"), "advanced", ("barbell",), 4, "5-8", 120, ("Barbell Bent-Over Row",), None, 0, "row_pull"),
    ExerciseRow("Chest-Supported Dumbbell Row", "gym", ("rhomboids", "lats", "rear_delts"), "beginner", ("dumbbells", "bench"), 3, "10-12", 90, ("Seated Cable Row",), None, 0, "row_pull"),
    ExerciseRow("Seated Cable Row", "gym", ("mid_back", "lats", "biceps"), "beginner", ("cable_machine",), 3, "10-12", 90, ("Chest-Supported Dumbbell Row",), None, 0, "row_pull"),
    ExerciseRow("Single-Arm Dumbbell Row", "gym", ("lats", "rhomboids", "core"), "beginner", ("dumbbells", "bench"), 3, "10-12 each", 75, ("Seated Cable Row",), None, 0, "row_pull"),
    ExerciseRow("Straight-Arm Cable Pulldown", "gym", ("lats", "triceps_long_head"), "beginner", ("cable_machine",), 3, "12-15", 60, ("Lat Pulldown",), None, 0, "pull_hang"),
    ExerciseRow("T-Bar Row", "gym", ("mid_back", "lats", "rear_delts"), "intermediate", ("barbell", "landmine"), 4, "8-12", 105, ("Seated Cable Row",), None, 0, "row_pull"),
    # Shoulders
    ExerciseRow("Overhead Barbell Press", "gym", ("shoulders", "triceps", "core"), "intermediate", ("barbell", "rack"), 4, "6-10", 120, ("Seated Dumbbell Shoulder Press",), None, 0, "press_overhead"),
    ExerciseRow("Seated Dumbbell Shoulder Press", "gym", ("shoulders", "triceps"), "beginner", ("dumbbells", "bench"), 3, "8-12", 90, ("Overhead Barbell Press",), None, 0, "press_overhead"),
    ExerciseRow("Machine Shoulder Press", "gym", ("shoulders", "triceps"), "beginner", ("machine",), 3, "10-12", 75, ("Seated Dumbbell Shoulder Press",), None, 0, "press_overhead"),
    ExerciseRow("Arnold Press", "gym", ("front_delts", "lateral_delts", "triceps"), "intermediate", ("dumbbells", "bench"), 3, "8-12", 90, ("Seated Dumbbell Shoulder Press",), None, 0, "press_overhead"),
    ExerciseRow("Dumbbell Lateral Raise", "gym", ("lateral_delts",), "beginner", ("dumbbells",), 3, "12-15", 60, ("Cable Lateral Raise",), None, 0, "press_overhead"),
    ExerciseRow("Cable Lateral Raise", "gym", ("lateral_delts",), "beginner", ("cable_machine",), 3, "12-15 each", 60, ("Dumbbell Lateral Raise",), None, 0, "press_overhead"),
    ExerciseRow("Rear Delt Cable Fly", "gym", ("rear_delts", "upper_back"), "beginner", ("cable_machine",), 3, "12-15", 60, ("Face Pull",), None, 0, "row_pull"),
    ExerciseRow("Reverse Pec Deck Fly", "gym", ("rear_delts", "rhomboids"), "beginner", ("machine",), 3, "12-15", 60, ("Rear Delt Cable Fly",), None, 0, "row_pull"),
    ExerciseRow("Face Pull", "gym", ("rear_delts", "rotator_cuff", "mid_traps"), "beginner", ("cable_machine",), 3, "12-15", 60, ("Reverse Pec Deck Fly",), None, 0, "row_pull"),
    ExerciseRow("Barbell Upright Row", "gym", ("lateral_delts", "upper_traps"), "intermediate", ("barbell",), 3, "10-12", 75, ("Dumbbell Lateral Raise",), None, 0, "row_pull"),
    # Arms & Traps
    ExerciseRow("Barbell Biceps Curl", "gym", ("biceps", "forearms"), "beginner", ("barbell",), 3, "8-12", 75, ("Dumbbell Alternating Curl",), None, 0, "row_pull"),
    ExerciseRow("Dumbbell Alternating Curl", "gym", ("biceps",), "beginner", ("dumbbells",), 3, "10-12 each", 60, ("Barbell Biceps Curl",), None, 0, "row_pull"),
    ExerciseRow("Incline Dumbbell Curl", "gym", ("biceps",), "intermediate", ("dumbbells", "bench"), 3, "10-12", 75, ("Dumbbell Alternating Curl",), None, 0, "row_pull"),
    ExerciseRow("EZ-Bar Preacher Curl", "gym", ("biceps", "brachialis"), "beginner", ("ez_bar", "bench"), 3, "10-12", 75, ("Dumbbell Alternating Curl",), None, 0, "row_pull"),
    ExerciseRow("Cable Hammer Curl", "gym", ("brachioradialis", "biceps"), "beginner", ("cable_machine",), 3, "12-15", 60, ("Dumbbell Hammer Curl",), None, 0, "row_pull"),
    ExerciseRow("Concentration Curl", "gym", ("biceps",), "beginner", ("dumbbells", "bench"), 3, "10-12 each", 60, ("EZ-Bar Preacher Curl",), None, 0, "row_pull"),
    ExerciseRow("Triceps Rope Pushdown", "gym", ("triceps",), "beginner", ("cable_machine",), 3, "12-15", 60, ("Straight-Bar Triceps Pushdown",), None, 0, "push_plank"),
    ExerciseRow("Straight-Bar Triceps Pushdown", "gym", ("triceps",), "beginner", ("cable_machine",), 3, "10-12", 60, ("Triceps Rope Pushdown",), None, 0, "push_plank"),
    ExerciseRow("EZ-Bar Skull Crusher", "gym", ("triceps",), "intermediate", ("ez_bar", "bench"), 3, "8-12", 90, ("Overhead Cable Triceps Extension",), None, 0, "press_overhead"),
    ExerciseRow("Overhead Cable Triceps Extension", "gym", ("triceps",), "beginner", ("cable_machine",), 3, "12-15", 60, ("EZ-Bar Skull Crusher",), None, 0, "press_overhead"),
    ExerciseRow("Single-Arm Dumbbell Overhead Extension", "gym", ("triceps",), "beginner", ("dumbbells",), 3, "10-12 each", 60, ("Overhead Cable Triceps Extension",), None, 0, "press_overhead"),
    ExerciseRow("Close-Grip Barbell Bench Press", "gym", ("triceps", "chest", "front_delts"), "intermediate", ("barbell", "bench"), 3, "6-10", 105, ("Barbell Bench Press",), None, 0, "push_plank"),
    ExerciseRow("Dumbbell Shrug", "gym", ("upper_traps", "forearms"), "beginner", ("dumbbells",), 3, "12-15", 60, ("Farmer's Walk (Heavy Dumbbells)",), None, 0, "row_pull"),
)

GYM_UPPER_EXERCISES: Final[tuple[ExerciseSeedDict, ...]] = expand_exercise_rows(
    _GYM_UPPER_ROWS
)
