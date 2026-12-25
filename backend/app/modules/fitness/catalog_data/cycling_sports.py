"""Cycling zones/drills and sports agility/conditioning exercise catalog."""

from typing import Final

from app.modules.fitness.catalog_data.schema import (
    ExerciseRow,
    ExerciseSeedDict,
    expand_exercise_rows,
)

_CYCLING_SPORTS_ROWS: Final[tuple[ExerciseRow, ...]] = (
    # Cycling endurance ladder (cycling_endurance)
    ExerciseRow("Zone-1 Recovery Spin", "cycling", ("cardiovascular", "quads"), "beginner", ("bike",), 1, "20-30 min", 0, ("Active Flush Cool-Down Spin",), "cycling_endurance", 1, "cycle_cadence"),
    ExerciseRow("Zone-2 Endurance Ride", "cycling", ("cardiovascular", "quads", "glutes"), "beginner", ("bike",), 1, "35-50 min", 0, ("Zone-1 Recovery Spin",), "cycling_endurance", 2, "cycle_cadence"),
    ExerciseRow("Sweet Spot Cadence Intervals", "cycling", ("quads", "glutes", "cardiovascular"), "intermediate", ("bike",), 3, "8 min @ 90 rpm", 120, ("Zone-2 Endurance Ride",), "cycling_endurance", 3, "cycle_cadence"),
    ExerciseRow("Threshold Climbing Repeats", "cycling", ("quads", "hamstrings", "cardiovascular"), "intermediate", ("bike",), 4, "5 min climb", 150, ("Sweet Spot Cadence Intervals",), "cycling_endurance", 4, "cycle_cadence"),
    ExerciseRow("VO2 Max Cycling Intervals", "cycling", ("quads", "cardiovascular"), "advanced", ("bike",), 5, "3 min hard", 180, ("Threshold Climbing Repeats",), "cycling_endurance", 5, "cycle_cadence"),
    # Additional cycling drills & zones
    ExerciseRow("High-Cadence Spin-Ups (100+ RPM)", "cycling", ("neuromuscular", "quads"), "beginner", ("bike",), 5, "30s spin-up", 60, ("Zone-1 Recovery Spin",), None, 0, "cycle_cadence"),
    ExerciseRow("Low-Cadence Torque Climb", "cycling", ("quads", "glutes"), "intermediate", ("bike",), 4, "4 min @ 60 rpm", 120, ("Threshold Climbing Repeats",), None, 0, "cycle_cadence"),
    ExerciseRow("Tabata Sprint Bike Intervals", "cycling", ("quads", "cardiovascular"), "advanced", ("bike",), 8, "20s on / 10s off", 10, ("30-30 Anaerobic Bike Repeats",), None, 0, "cycle_cadence"),
    ExerciseRow("30-30 Anaerobic Bike Repeats", "cycling", ("quads", "cardiovascular"), "intermediate", ("bike",), 8, "30s hard / 30s easy", 30, ("Tabata Sprint Bike Intervals",), None, 0, "cycle_cadence"),
    ExerciseRow("Single-Leg Pedal Focus Drill", "cycling", ("hip_flexors", "hamstrings", "quads"), "beginner", ("bike",), 4, "30s each leg", 30, ("High-Cadence Spin-Ups (100+ RPM)",), None, 0, "cycle_cadence"),
    ExerciseRow("Standing Climb Accelerations", "cycling", ("glutes", "core", "quads"), "intermediate", ("bike",), 5, "45s standing", 90, ("Low-Cadence Torque Climb",), None, 0, "cycle_cadence"),
    ExerciseRow("Tempo Steady-State Ride", "cycling", ("cardiovascular", "quads"), "intermediate", ("bike",), 1, "35-45 min", 0, ("Zone-2 Endurance Ride",), None, 0, "cycle_cadence"),
    ExerciseRow("Over-Under Lactate Intervals", "cycling", ("quads", "cardiovascular"), "advanced", ("bike",), 3, "9 min alternating", 180, ("Threshold Climbing Repeats",), None, 0, "cycle_cadence"),
    ExerciseRow("Pyramid Wattage Intervals", "cycling", ("quads", "cardiovascular"), "intermediate", ("bike",), 1, "1-2-3-2-1 min", 90, ("Sweet Spot Cadence Intervals",), None, 0, "cycle_cadence"),
    ExerciseRow("Active Flush Cool-Down Spin", "cycling", ("legs", "recovery"), "beginner", ("bike",), 1, "10 min easy", 0, ("Zone-1 Recovery Spin",), None, 0, "cycle_cadence"),
    ExerciseRow("Recumbent Easy Mobility Ride", "cycling", ("quads", "cardiovascular"), "beginner", ("recumbent_bike",), 1, "20-30 min", 0, ("Zone-1 Recovery Spin",), None, 0, "cycle_cadence"),
    ExerciseRow("Assault Bike Calorie Sprints", "cycling", ("full_body", "cardiovascular"), "advanced", ("air_bike",), 6, "15-20 cal", 90, ("Tabata Sprint Bike Intervals",), None, 0, "cycle_cadence"),
    ExerciseRow("Out-of-Saddle Sprint Bursts", "cycling", ("glutes", "quads", "calves"), "advanced", ("bike",), 6, "15s sprint", 105, ("Standing Climb Accelerations",), None, 0, "cycle_cadence"),
    ExerciseRow("Fat-Max Long Aerobic Ride", "cycling", ("cardiovascular", "quads"), "intermediate", ("bike",), 1, "60-75 min", 0, ("Zone-2 Endurance Ride",), None, 0, "cycle_cadence"),
    ExerciseRow("Time-Trial Pacing Block", "cycling", ("quads", "core", "cardiovascular"), "advanced", ("bike",), 2, "20 min TT", 300, ("Tempo Steady-State Ride",), None, 0, "cycle_cadence"),
    ExerciseRow("Indoor Ergometer Rolling Hills", "cycling", ("quads", "glutes", "cardiovascular"), "beginner", ("bike",), 1, "30 min", 0, ("Zone-2 Endurance Ride",), None, 0, "cycle_cadence"),
    ExerciseRow("Progressive Build Warm-Up Spin", "cycling", ("cardiovascular", "legs"), "beginner", ("bike",), 1, "12 min progressive", 0, ("Zone-1 Recovery Spin",), None, 0, "cycle_cadence"),
    # Sports conditioning & agility drills
    ExerciseRow("Agility Ladder Quick Feet", "sports", ("calves", "ankles", "coordination"), "beginner", ("agility_ladder",), 4, "2 passes", 45, ("Lateral Shuffle Cone Drill",), None, 0, "sport_agility"),
    ExerciseRow("Agility Ladder Icky Shuffle", "sports", ("ankles", "hips", "coordination"), "intermediate", ("agility_ladder",), 4, "2 passes", 45, ("Agility Ladder Quick Feet",), None, 0, "sport_agility"),
    ExerciseRow("Lateral Shuffle Cone Drill", "sports", ("adductors", "glute_medius", "calves"), "beginner", ("cones",), 4, "20m shuttle", 60, ("Lateral Skater Bound",), None, 0, "sport_agility"),
    ExerciseRow("5-10-5 Pro Agility Shuttle", "sports", ("quads", "glutes", "agility"), "intermediate", ("cones",), 4, "1 shuttle", 90, ("Lateral Shuffle Cone Drill",), None, 0, "sport_agility"),
    ExerciseRow("T-Test Change of Direction", "sports", ("legs", "agility", "core"), "intermediate", ("cones",), 4, "1 course", 90, ("5-10-5 Pro Agility Shuttle",), None, 0, "sport_agility"),
    ExerciseRow("Box Jump (Controlled Landing)", "sports", ("quads", "glutes", "calves"), "intermediate", ("box",), 4, "5-6", 90, ("Broad Jump Stick Landing",), None, 0, "sport_agility"),
    ExerciseRow("Depth Drop Landing Mechanics", "sports", ("quads", "ankles", "glutes"), "beginner", ("box",), 3, "5-6", 75, ("Box Jump (Controlled Landing)",), None, 0, "sport_agility"),
    ExerciseRow("Broad Jump Stick Landing", "sports", ("glutes", "quads", "power"), "intermediate", ("none",), 4, "4-6", 90, ("Box Jump (Controlled Landing)",), None, 0, "sport_agility"),
    ExerciseRow("Lateral Skater Bound", "sports", ("glutes", "quads", "ankles"), "intermediate", ("none",), 3, "8 each", 75, ("Lateral Shuffle Cone Drill",), None, 0, "sport_agility"),
    ExerciseRow("Medicine Ball Chest Pass", "sports", ("chest", "shoulders", "core"), "beginner", ("medicine_ball",), 3, "8-10", 60, ("Standard Push-Up",), None, 0, "sport_agility"),
    ExerciseRow("Medicine Ball Rotational Slam", "sports", ("obliques", "hips", "shoulders"), "intermediate", ("medicine_ball",), 3, "8 each", 75, ("Cable Woodchopper",), None, 0, "sport_agility"),
    ExerciseRow("Medicine Ball Overhead Slam", "sports", ("lats", "core", "shoulders"), "beginner", ("medicine_ball",), 3, "10-12", 60, ("Kettlebell Swing",), None, 0, "sport_agility"),
    ExerciseRow("Battle Rope Alternating Waves", "sports", ("shoulders", "core", "cardiovascular"), "intermediate", ("battle_ropes",), 4, "30s", 60, ("Shadow Boxing Conditioning",), None, 0, "sport_agility"),
    ExerciseRow("Rowing Ergometer 500m Repeats", "sports", ("back", "legs", "cardiovascular"), "intermediate", ("rowing_machine",), 4, "500m", 120, ("Rowing Zone-2 Steady Pull",), None, 0, "row_pull"),
    ExerciseRow("Rowing Zone-2 Steady Pull", "sports", ("back", "legs", "cardiovascular"), "beginner", ("rowing_machine",), 1, "20-30 min", 0, ("Rowing Ergometer 500m Repeats",), None, 0, "row_pull"),
    ExerciseRow("Jump Rope Boxer Step", "sports", ("calves", "shoulders", "cardiovascular"), "beginner", ("jump_rope",), 4, "60s", 45, ("Jumping Jack",), None, 0, "sport_agility"),
    ExerciseRow("Jump Rope Double-Under Practice", "sports", ("calves", "wrists", "cardiovascular"), "advanced", ("jump_rope",), 5, "30s", 60, ("Jump Rope Boxer Step",), None, 0, "sport_agility"),
    ExerciseRow("Burpee Broad Jump", "sports", ("full_body", "power", "cardiovascular"), "advanced", ("none",), 3, "6-8", 90, ("Broad Jump Stick Landing",), None, 0, "sport_agility"),
    ExerciseRow("Sprint Acceleration 20m Starts", "sports", ("glutes", "hamstrings", "calves"), "advanced", ("cones",), 5, "20m", 120, ("Hill Sprint Repeats",), None, 0, "run_stride"),
    ExerciseRow("Deceleration Split-Step Drill", "sports", ("quads", "ankles", "balance"), "beginner", ("cones",), 3, "6-8 each", 60, ("Depth Drop Landing Mechanics",), None, 0, "sport_agility"),
)

CYCLING_SPORTS_EXERCISES: Final[tuple[ExerciseSeedDict, ...]] = expand_exercise_rows(
    _CYCLING_SPORTS_ROWS
)
