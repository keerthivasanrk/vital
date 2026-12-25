"""Gym lower-body, posterior-chain, and loaded core exercise catalog."""

from typing import Final

from app.modules.fitness.catalog_data.schema import (
    ExerciseRow,
    ExerciseSeedDict,
    expand_exercise_rows,
)

_GYM_LOWER_CORE_ROWS: Final[tuple[ExerciseRow, ...]] = (
    # Quads, Squat & Lunge
    ExerciseRow("Barbell Back Squat", "gym", ("quads", "glutes", "core"), "intermediate", ("barbell", "rack"), 4, "6-10", 150, ("Goblet Squat", "Bodyweight Squat"), None, 0, "squat_hinge"),
    ExerciseRow("Barbell Front Squat", "gym", ("quads", "upper_back", "core"), "advanced", ("barbell", "rack"), 4, "5-8", 150, ("Goblet Squat",), None, 0, "squat_hinge"),
    ExerciseRow("Goblet Squat", "gym", ("quads", "glutes", "core"), "beginner", ("dumbbells",), 3, "10-15", 90, ("Bodyweight Squat",), None, 0, "squat_hinge"),
    ExerciseRow("Hack Squat Machine", "gym", ("quads", "glutes"), "intermediate", ("machine",), 4, "8-12", 120, ("45-Degree Leg Press",), None, 0, "squat_hinge"),
    ExerciseRow("45-Degree Leg Press", "gym", ("quads", "glutes"), "beginner", ("machine",), 3, "10-15", 90, ("Goblet Squat",), None, 0, "squat_hinge"),
    ExerciseRow("Single-Leg Press", "gym", ("quads", "glutes"), "intermediate", ("machine",), 3, "10-12 each", 75, ("Dumbbell Walking Lunge",), None, 0, "lunge_split"),
    ExerciseRow("Smith Machine Split Squat", "gym", ("quads", "glutes"), "beginner", ("smith_machine",), 3, "10-12 each", 90, ("Dumbbell Walking Lunge",), None, 0, "lunge_split"),
    ExerciseRow("Dumbbell Walking Lunge", "gym", ("quads", "glutes", "hamstrings"), "intermediate", ("dumbbells",), 3, "10 each", 90, ("Lunges",), None, 0, "lunge_split"),
    ExerciseRow("Barbell Bulgarian Split Squat", "gym", ("quads", "glutes", "core"), "advanced", ("barbell", "bench"), 4, "8-10 each", 120, ("Dumbbell Walking Lunge",), None, 0, "lunge_split"),
    ExerciseRow("Leg Extension Machine", "gym", ("quads",), "beginner", ("machine",), 3, "12-15", 60, ("Goblet Squat",), None, 0, "squat_hinge"),
    ExerciseRow("Pendulum Squat", "gym", ("quads", "glutes"), "intermediate", ("machine",), 3, "8-12", 120, ("Hack Squat Machine",), None, 0, "squat_hinge"),
    ExerciseRow("Sissy Squat (Supported)", "gym", ("quads",), "advanced", ("rack",), 3, "10-12", 90, ("Leg Extension Machine",), None, 0, "squat_hinge"),
    ExerciseRow("Box Squat", "gym", ("quads", "glutes", "posterior_chain"), "intermediate", ("barbell", "box", "rack"), 4, "6-8", 120, ("Barbell Back Squat",), None, 0, "squat_hinge"),
    # Posterior Chain & Calves
    ExerciseRow("Dumbbell Romanian Deadlift", "gym", ("hamstrings", "glutes"), "intermediate", ("dumbbells",), 3, "8-12", 120, ("Glute Bridge",), None, 0, "squat_hinge"),
    ExerciseRow("Conventional Barbell Deadlift", "gym", ("hamstrings", "glutes", "erectors"), "advanced", ("barbell",), 4, "4-6", 180, ("Trap Bar Deadlift",), None, 0, "squat_hinge"),
    ExerciseRow("Sumo Barbell Deadlift", "gym", ("glutes", "adductors", "hamstrings"), "advanced", ("barbell",), 4, "4-6", 180, ("Trap Bar Deadlift",), None, 0, "squat_hinge"),
    ExerciseRow("Trap Bar Deadlift", "gym", ("quads", "glutes", "hamstrings"), "intermediate", ("trap_bar",), 4, "5-8", 150, ("Dumbbell Romanian Deadlift",), None, 0, "squat_hinge"),
    ExerciseRow("Barbell Romanian Deadlift", "gym", ("hamstrings", "glutes", "erectors"), "intermediate", ("barbell",), 4, "6-10", 120, ("Dumbbell Romanian Deadlift",), None, 0, "squat_hinge"),
    ExerciseRow("Single-Leg Dumbbell RDL", "gym", ("hamstrings", "glutes", "balance"), "intermediate", ("dumbbells",), 3, "8-10 each", 75, ("Dumbbell Romanian Deadlift",), None, 0, "lunge_split"),
    ExerciseRow("Barbell Hip Thrust", "gym", ("glutes", "hamstrings"), "intermediate", ("barbell", "bench"), 4, "8-12", 120, ("Glute Bridge",), None, 0, "squat_hinge"),
    ExerciseRow("Cable Pull-Through", "gym", ("glutes", "hamstrings"), "beginner", ("cable_machine",), 3, "12-15", 60, ("Barbell Hip Thrust",), None, 0, "squat_hinge"),
    ExerciseRow("45-Degree Back Extension", "gym", ("glutes", "hamstrings", "erectors"), "beginner", ("back_extension_bench",), 3, "12-15", 75, ("Superman Back Extension",), None, 0, "squat_hinge"),
    ExerciseRow("Lying Leg Curl Machine", "gym", ("hamstrings",), "beginner", ("machine",), 3, "10-15", 60, ("Seated Leg Curl Machine",), None, 0, "squat_hinge"),
    ExerciseRow("Seated Leg Curl Machine", "gym", ("hamstrings",), "beginner", ("machine",), 3, "10-15", 60, ("Lying Leg Curl Machine",), None, 0, "squat_hinge"),
    ExerciseRow("Standing Calf Raise Machine", "gym", ("calves",), "beginner", ("machine",), 3, "12-20", 60, ("Seated Calf Raise Machine",), None, 0, "squat_hinge"),
    ExerciseRow("Seated Calf Raise Machine", "gym", ("soleus", "calves"), "beginner", ("machine",), 3, "15-20", 60, ("Standing Calf Raise Machine",), None, 0, "squat_hinge"),
    ExerciseRow("Donkey Calf Raise", "gym", ("calves",), "intermediate", ("machine",), 3, "12-18", 60, ("Standing Calf Raise Machine",), None, 0, "squat_hinge"),
    # Loaded Core & Carry
    ExerciseRow("Cable Crunch", "gym", ("core", "abs"), "beginner", ("cable_machine",), 3, "12-15", 60, ("Plank Hold",), None, 0, "core_brace"),
    ExerciseRow("Ab Wheel Rollout", "gym", ("core", "lats"), "intermediate", ("ab_wheel",), 3, "8-12", 75, ("Hollow Body Hold",), None, 0, "core_brace"),
    ExerciseRow("Pallof Press (Cable)", "gym", ("obliques", "core"), "beginner", ("cable_machine",), 3, "10-12 each", 60, ("Side Plank Hold",), None, 0, "core_brace"),
    ExerciseRow("Weighted Russian Twist", "gym", ("obliques", "core"), "beginner", ("medicine_ball",), 3, "12 each", 60, ("Bicycle Crunch",), None, 0, "core_brace"),
    ExerciseRow("Decline Sit-Up", "gym", ("abs", "hip_flexors"), "intermediate", ("bench",), 3, "10-15", 60, ("Cable Crunch",), None, 0, "core_brace"),
    ExerciseRow("Hanging Leg Raise (Straps)", "gym", ("abs", "hip_flexors"), "intermediate", ("pullup_bar",), 3, "8-12", 75, ("Hanging Knee Raise",), None, 0, "core_brace"),
    ExerciseRow("Back Extension Hold", "gym", ("erectors", "glutes"), "beginner", ("back_extension_bench",), 3, "30-45s", 60, ("45-Degree Back Extension",), None, 0, "core_brace"),
    ExerciseRow("Farmer's Walk (Heavy Dumbbells)", "gym", ("forearms", "core", "traps"), "beginner", ("dumbbells",), 3, "30-40m", 90, ("Suitcase Carry",), None, 0, "core_brace"),
    ExerciseRow("Suitcase Carry", "gym", ("obliques", "forearms", "core"), "beginner", ("kettlebell",), 3, "30m each", 75, ("Farmer's Walk (Heavy Dumbbells)",), None, 0, "core_brace"),
    ExerciseRow("Cable Woodchopper", "gym", ("obliques", "shoulders", "core"), "beginner", ("cable_machine",), 3, "12 each", 60, ("Pallof Press (Cable)",), None, 0, "mobility_rotation"),
    ExerciseRow("Sled Push", "gym", ("quads", "glutes", "calves"), "intermediate", ("sled",), 4, "20-30m", 90, ("45-Degree Leg Press",), None, 0, "sport_agility"),
)

GYM_LOWER_CORE_EXERCISES: Final[tuple[ExerciseSeedDict, ...]] = expand_exercise_rows(
    _GYM_LOWER_CORE_ROWS
)
