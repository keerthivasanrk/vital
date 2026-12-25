"""Home strength exercise catalog (bodyweight, dumbbells, kettlebells, and resistance bands)."""

from typing import Final

from app.modules.fitness.catalog_data.schema import (
    ExerciseRow,
    ExerciseSeedDict,
    expand_exercise_rows,
)

_HOME_STRENGTH_ROWS: Final[tuple[ExerciseRow, ...]] = (
    # Phase 0-3 baseline home staples first (preserving exact names/categories/switch_to_home)
    ExerciseRow("Bodyweight Squat", "home", ("quads", "glutes"), "beginner", ("none",), 3, "15-20", 60, ("Goblet Squat",), None, 0, "squat_hinge"),
    ExerciseRow("Lunges", "home", ("quads", "glutes"), "beginner", ("none",), 3, "12 each", 60, ("Bodyweight Squat",), None, 0, "lunge_split"),
    ExerciseRow("Resistance Band Row", "home", ("back", "biceps"), "beginner", ("resistance_band",), 3, "12-15", 60, ("Australian Body Row",), None, 0, "row_pull"),
    # Lower body home
    ExerciseRow("Reverse Lunge", "home", ("quads", "glutes"), "beginner", ("none",), 3, "10-12 each", 60, ("Lunges",), None, 0, "lunge_split"),
    ExerciseRow("Lateral Lunge", "home", ("adductors", "quads", "glutes"), "beginner", ("none",), 3, "10 each", 60, ("Reverse Lunge",), None, 0, "lunge_split"),
    ExerciseRow("Curtsy Lunge", "home", ("glute_medius", "quads"), "beginner", ("none",), 3, "10 each", 60, ("Reverse Lunge",), None, 0, "lunge_split"),
    ExerciseRow("Step-Up (Chair or Box)", "home", ("quads", "glutes"), "beginner", ("box",), 3, "10-12 each", 60, ("Lunges",), None, 0, "lunge_split"),
    ExerciseRow("Wall Sit Hold", "home", ("quads", "glutes"), "beginner", ("wall",), 3, "30-60s", 60, ("Bodyweight Squat",), None, 0, "squat_hinge"),
    ExerciseRow("Sumo Squat (Bodyweight)", "home", ("adductors", "glutes", "quads"), "beginner", ("none",), 3, "15-20", 60, ("Bodyweight Squat",), None, 0, "squat_hinge"),
    ExerciseRow("Dumbbell Goblet Box Squat", "home", ("quads", "glutes"), "beginner", ("dumbbells", "box"), 3, "10-12", 75, ("Goblet Squat",), None, 0, "squat_hinge"),
    ExerciseRow("Kettlebell Swing", "home", ("glutes", "hamstrings", "core"), "intermediate", ("kettlebell",), 4, "12-20", 75, ("Glute Bridge",), None, 0, "squat_hinge"),
    ExerciseRow("Kettlebell Goblet Squat", "home", ("quads", "glutes", "core"), "beginner", ("kettlebell",), 3, "10-15", 75, ("Bodyweight Squat",), None, 0, "squat_hinge"),
    ExerciseRow("Single-Leg Calf Raise", "home", ("calves", "ankle_stabilizers"), "beginner", ("none",), 3, "12-15 each", 45, ("Bodyweight Squat",), None, 0, "squat_hinge"),
    # Upper push home
    ExerciseRow("Knee Push-Up", "home", ("chest", "triceps", "shoulders"), "beginner", ("mat",), 3, "10-15", 60, ("Incline Push-Up",), None, 0, "push_plank"),
    ExerciseRow("Dumbbell Floor Press", "home", ("chest", "triceps"), "beginner", ("dumbbells", "mat"), 3, "10-12", 75, ("Standard Push-Up",), None, 0, "push_plank"),
    ExerciseRow("Dumbbell Squeeze Press", "home", ("chest", "triceps"), "intermediate", ("dumbbells", "mat"), 3, "10-12", 75, ("Dumbbell Floor Press",), None, 0, "push_plank"),
    ExerciseRow("Half-Kneeling Dumbbell Press", "home", ("shoulders", "triceps", "core"), "beginner", ("dumbbells",), 3, "8-12 each", 75, ("Seated Band Overhead Press",), None, 0, "press_overhead"),
    ExerciseRow("Seated Band Overhead Press", "home", ("shoulders", "triceps"), "beginner", ("resistance_band",), 3, "12-15", 60, ("Pike Push-Up",), None, 0, "press_overhead"),
    ExerciseRow("Resistance Band Chest Press", "home", ("chest", "triceps"), "beginner", ("resistance_band",), 3, "12-15", 60, ("Incline Push-Up",), None, 0, "push_plank"),
    ExerciseRow("Resistance Band Chest Fly", "home", ("chest", "front_delts"), "beginner", ("resistance_band",), 3, "12-15", 60, ("Resistance Band Chest Press",), None, 0, "push_plank"),
    ExerciseRow("Dumbbell Front Raise", "home", ("front_delts",), "beginner", ("dumbbells",), 3, "12-15", 60, ("Dumbbell Lateral Raise",), None, 0, "press_overhead"),
    ExerciseRow("Band-Resisted Push-Up", "home", ("chest", "triceps", "core"), "intermediate", ("resistance_band",), 3, "8-12", 75, ("Standard Push-Up",), None, 0, "push_plank"),
    ExerciseRow("Chair Triceps Dip", "home", ("triceps", "front_delts"), "beginner", ("chair",), 3, "10-15", 60, ("Bench Dip",), None, 0, "push_plank"),
    # Upper pull home
    ExerciseRow("Resistance Band Lat Pulldown", "home", ("lats", "biceps"), "beginner", ("resistance_band",), 3, "12-15", 60, ("Lat Pulldown",), None, 0, "pull_hang"),
    ExerciseRow("Resistance Band Face Pull", "home", ("rear_delts", "upper_back"), "beginner", ("resistance_band",), 3, "15-20", 45, ("Face Pull",), None, 0, "row_pull"),
    ExerciseRow("Resistance Band Biceps Curl", "home", ("biceps",), "beginner", ("resistance_band",), 3, "12-15", 45, ("Dumbbell Hammer Curl",), None, 0, "row_pull"),
    ExerciseRow("Dumbbell Hammer Curl", "home", ("brachioradialis", "biceps"), "beginner", ("dumbbells",), 3, "10-12", 60, ("Resistance Band Biceps Curl",), None, 0, "row_pull"),
    ExerciseRow("Dumbbell Bent-Over Row", "home", ("lats", "rhomboids"), "beginner", ("dumbbells",), 3, "10-12", 75, ("Resistance Band Row",), None, 0, "row_pull"),
    ExerciseRow("Dumbbell Rear Delt Raise", "home", ("rear_delts", "mid_traps"), "beginner", ("dumbbells",), 3, "12-15", 60, ("Resistance Band Face Pull",), None, 0, "row_pull"),
    ExerciseRow("Towel Isometric Row", "home", ("back", "biceps", "grip"), "beginner", ("towel",), 3, "20-30s", 60, ("Resistance Band Row",), None, 0, "row_pull"),
    ExerciseRow("Kettlebell Gorilla Row", "home", ("lats", "core", "hamstrings"), "intermediate", ("kettlebell",), 3, "10 each", 75, ("Dumbbell Bent-Over Row",), None, 0, "row_pull"),
    # Core & conditioning home
    ExerciseRow("Superman Back Extension", "home", ("erectors", "glutes", "upper_back"), "beginner", ("mat",), 3, "12-15", 45, ("Bird Dog",), None, 0, "core_brace"),
    ExerciseRow("Bird Dog", "home", ("core", "erectors", "glutes"), "beginner", ("mat",), 3, "8-10 each", 45, ("Dead Bug",), None, 0, "core_brace"),
    ExerciseRow("Bicycle Crunch", "home", ("obliques", "abs"), "beginner", ("mat",), 3, "15 each", 45, ("Dead Bug",), None, 0, "core_brace"),
    ExerciseRow("Mountain Climber", "home", ("core", "hip_flexors", "shoulders"), "beginner", ("none",), 3, "30-40s", 45, ("Plank Hold",), None, 0, "push_plank"),
    ExerciseRow("Bear Crawl", "home", ("core", "shoulders", "quads"), "intermediate", ("none",), 3, "20-30s", 60, ("Mountain Climber",), None, 0, "push_plank"),
    ExerciseRow("Dumbbell Deadbug", "home", ("core", "deep_abs"), "intermediate", ("dumbbells", "mat"), 3, "8-10 each", 60, ("Dead Bug",), None, 0, "core_brace"),
    ExerciseRow("Kettlebell Halo", "home", ("shoulders", "core", "upper_back"), "beginner", ("kettlebell",), 3, "8 each way", 45, ("Dumbbell Front Raise",), None, 0, "mobility_rotation"),
    ExerciseRow("Jumping Jack", "home", ("cardiovascular", "calves", "shoulders"), "beginner", ("none",), 3, "45s", 30, ("Brisk Walk",), None, 0, "sport_agility"),
    ExerciseRow("Shadow Boxing Conditioning", "home", ("shoulders", "core", "cardiovascular"), "beginner", ("none",), 3, "2 min", 45, ("Jumping Jack",), None, 0, "sport_agility"),
)

HOME_STRENGTH_EXERCISES: Final[tuple[ExerciseSeedDict, ...]] = expand_exercise_rows(
    _HOME_STRENGTH_ROWS
)
