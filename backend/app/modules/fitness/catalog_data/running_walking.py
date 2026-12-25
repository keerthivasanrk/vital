"""Running, walking, and legacy cardio exercise catalog."""

from typing import Final

from app.modules.fitness.catalog_data.schema import (
    ExerciseRow,
    ExerciseSeedDict,
    expand_exercise_rows,
)

_RUNNING_WALKING_ROWS: Final[tuple[ExerciseRow, ...]] = (
    # Phase 0-3 legacy "cardio" baselines preserved verbatim
    ExerciseRow("Brisk Walk", "cardio", ("cardiovascular", "legs"), "beginner", ("none",), 1, "30 min", 0, ("Outdoor Run",), None, 0, "run_stride"),
    ExerciseRow("Zone-2 Run", "cardio", ("cardiovascular", "legs"), "intermediate", ("none",), 1, "25-40 min", 0, ("Brisk Walk",), None, 0, "run_stride"),
    # Running progression ladder (running_walk_run)
    ExerciseRow("Walk-Jog Interval (1:1)", "running", ("cardiovascular", "legs"), "beginner", ("none",), 1, "20 min (1m/1m)", 0, ("Brisk Walk",), "running_walk_run", 1, "run_stride"),
    ExerciseRow("Run-Walk Progression (3:1)", "running", ("cardiovascular", "calves", "quads"), "beginner", ("none",), 1, "24 min (3m/1m)", 0, ("Walk-Jog Interval (1:1)",), "running_walk_run", 2, "run_stride"),
    ExerciseRow("Continuous Easy 20-Min Run", "running", ("cardiovascular", "legs"), "beginner", ("none",), 1, "20 min", 0, ("Run-Walk Progression (3:1)",), "running_walk_run", 3, "run_stride"),
    ExerciseRow("Tempo Cruise Intervals", "running", ("cardiovascular", "hamstrings", "calves"), "intermediate", ("none",), 4, "5 min tempo", 90, ("Zone-2 Run",), "running_walk_run", 4, "run_stride"),
    ExerciseRow("Long Aerobic Progression Run", "running", ("cardiovascular", "legs", "core"), "advanced", ("none",), 1, "45-60 min", 0, ("Zone-2 Run",), "running_walk_run", 5, "run_stride"),
    # Additional running sessions & drills
    ExerciseRow("Outdoor Run", "running", ("cardiovascular", "legs"), "beginner", ("none",), 1, "20-30 min", 0, ("Brisk Walk",), None, 0, "run_stride"),
    ExerciseRow("Recovery Shakeout Jog", "running", ("cardiovascular", "calves"), "beginner", ("none",), 1, "15-20 min", 0, ("Brisk Walk",), None, 0, "run_stride"),
    ExerciseRow("Fartlek Surge Run", "running", ("cardiovascular", "legs"), "intermediate", ("none",), 1, "25 min", 0, ("Tempo Cruise Intervals",), None, 0, "run_stride"),
    ExerciseRow("400m Track Repeats", "running", ("cardiovascular", "quads", "hamstrings"), "intermediate", ("track",), 6, "400m", 90, ("Fartlek Surge Run",), None, 0, "run_stride"),
    ExerciseRow("800m VO2 Max Intervals", "running", ("cardiovascular", "legs"), "advanced", ("track",), 5, "800m", 120, ("400m Track Repeats",), None, 0, "run_stride"),
    ExerciseRow("1km Threshold Repeats", "running", ("cardiovascular", "legs"), "advanced", ("none",), 4, "1 km", 90, ("Tempo Cruise Intervals",), None, 0, "run_stride"),
    ExerciseRow("Hill Sprint Repeats", "running", ("glutes", "calves", "cardiovascular"), "advanced", ("hill",), 6, "12-15s", 120, ("Uphill Tempo Climb",), None, 0, "run_stride"),
    ExerciseRow("Uphill Tempo Climb", "running", ("glutes", "quads", "calves"), "intermediate", ("hill",), 4, "3 min climb", 90, ("Hill Sprint Repeats",), None, 0, "run_stride"),
    ExerciseRow("Strides & Cadence Pickups", "running", ("calves", "hamstrings", "neuromuscular"), "beginner", ("none",), 4, "80m", 60, ("A-Skip Running Drill",), None, 0, "run_stride"),
    ExerciseRow("A-Skip Running Drill", "running", ("hip_flexors", "calves"), "beginner", ("none",), 3, "25m", 30, ("High-Knee Cadence Drill",), None, 0, "run_stride"),
    ExerciseRow("B-Skip Running Drill", "running", ("hamstrings", "hip_flexors", "calves"), "intermediate", ("none",), 3, "25m", 30, ("A-Skip Running Drill",), None, 0, "run_stride"),
    ExerciseRow("High-Knee Cadence Drill", "running", ("hip_flexors", "calves", "core"), "beginner", ("none",), 3, "20s", 30, ("A-Skip Running Drill",), None, 0, "run_stride"),
    ExerciseRow("Butt-Kick Form Drill", "running", ("hamstrings", "quads"), "beginner", ("none",), 3, "20s", 30, ("High-Knee Cadence Drill",), None, 0, "run_stride"),
    ExerciseRow("Pogo Ankle Bounce Drill", "running", ("calves", "achilles"), "beginner", ("none",), 3, "20-30 hops", 45, ("Single-Leg Calf Raise",), None, 0, "sport_agility"),
    ExerciseRow("Treadmill Incline Jog", "running", ("glutes", "calves", "cardiovascular"), "intermediate", ("treadmill",), 1, "20-30 min", 0, ("Incline Treadmill Walk",), None, 0, "run_stride"),
    ExerciseRow("Negative Split 5K Run", "running", ("cardiovascular", "legs"), "advanced", ("none",), 1, "5 km", 0, ("Long Aerobic Progression Run",), None, 0, "run_stride"),
    ExerciseRow("Trail Aerobic Run", "running", ("ankles", "glutes", "cardiovascular"), "intermediate", ("none",), 1, "30-45 min", 0, ("Outdoor Run",), None, 0, "run_stride"),
    # Walking workouts & gait drills
    ExerciseRow("Post-Meal 10-Min Walk", "walking", ("cardiovascular", "legs"), "beginner", ("none",), 1, "10 min", 0, ("Brisk Walk",), None, 0, "run_stride"),
    ExerciseRow("Morning Sunlight Walk", "walking", ("cardiovascular", "legs"), "beginner", ("none",), 1, "20 min", 0, ("Post-Meal 10-Min Walk",), None, 0, "run_stride"),
    ExerciseRow("Stair Climb Walk", "walking", ("glutes", "quads", "calves"), "intermediate", ("stairs",), 3, "5 min climb", 60, ("Incline Treadmill Walk",), None, 0, "run_stride"),
    ExerciseRow("Incline Treadmill Walk", "walking", ("glutes", "hamstrings", "cardiovascular"), "beginner", ("treadmill",), 1, "25 min", 0, ("Brisk Walk",), None, 0, "run_stride"),
    ExerciseRow("Nordic Pole Walk", "walking", ("legs", "lats", "shoulders"), "beginner", ("trekking_poles",), 1, "30 min", 0, ("Brisk Walk",), None, 0, "run_stride"),
    ExerciseRow("Rucking Weighted Walk", "walking", ("legs", "core", "upper_back"), "intermediate", ("weighted_pack",), 1, "30-45 min", 0, ("Incline Treadmill Walk",), None, 0, "run_stride"),
    ExerciseRow("Pace-Alternating Interval Walk", "walking", ("cardiovascular", "legs"), "beginner", ("none",), 6, "2m fast / 1m easy", 0, ("Brisk Walk",), None, 0, "run_stride"),
    ExerciseRow("Backward Treadmill Walk", "walking", ("quads", "knees"), "beginner", ("treadmill",), 3, "3 min", 60, ("Wall Sit Hold",), None, 0, "lunge_split"),
    ExerciseRow("Lateral Band Monster Walk", "walking", ("glute_medius", "hips"), "beginner", ("resistance_band",), 3, "15 steps each", 45, ("Lateral Lunge",), None, 0, "lunge_split"),
    ExerciseRow("Farmer Carry Walk (Light)", "walking", ("core", "forearms", "posture"), "beginner", ("dumbbells",), 3, "40m", 60, ("Farmer's Walk (Heavy Dumbbells)",), None, 0, "core_brace"),
    ExerciseRow("Park Recovery Walk", "walking", ("cardiovascular", "legs"), "beginner", ("none",), 1, "30-45 min", 0, ("Morning Sunlight Walk",), None, 0, "run_stride"),
    ExerciseRow("Heel-to-Toe Balance Walk", "walking", ("ankles", "balance", "core"), "beginner", ("none",), 3, "15m", 30, ("Tree Pose (Vrksasana)",), None, 0, "yoga_balance"),
    ExerciseRow("Toe-Walk Calf Drill", "walking", ("calves", "feet"), "beginner", ("none",), 3, "25m", 30, ("Single-Leg Calf Raise",), None, 0, "run_stride"),
    ExerciseRow("Heel-Walk Tibialis Drill", "walking", ("tibialis_anterior", "ankles"), "beginner", ("none",), 3, "25m", 30, ("Toe-Walk Calf Drill",), None, 0, "run_stride"),
    ExerciseRow("Long Weekend Endurance Walk", "walking", ("cardiovascular", "legs"), "intermediate", ("none",), 1, "60-75 min", 0, ("Park Recovery Walk",), None, 0, "run_stride"),
    ExerciseRow("Lunchtime Step Booster Walk", "walking", ("cardiovascular", "legs"), "beginner", ("none",), 1, "15 min", 0, ("Post-Meal 10-Min Walk",), None, 0, "run_stride"),
    ExerciseRow("Evening Wind-Down Stroll", "walking", ("cardiovascular", "recovery"), "beginner", ("none",), 1, "15-20 min", 0, ("Post-Meal 10-Min Walk",), None, 0, "run_stride"),
    ExerciseRow("Hill Hike Conditioning", "walking", ("glutes", "calves", "cardiovascular"), "intermediate", ("hill",), 1, "40-60 min", 0, ("Rucking Weighted Walk",), None, 0, "run_stride"),
)

RUNNING_WALKING_EXERCISES: Final[tuple[ExerciseSeedDict, ...]] = expand_exercise_rows(
    _RUNNING_WALKING_ROWS
)
