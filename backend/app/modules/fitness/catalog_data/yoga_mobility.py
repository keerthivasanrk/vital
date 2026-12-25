"""Yoga asanas/vinyasa flows and somatic mobility protocols catalog."""

from typing import Final

from app.modules.fitness.catalog_data.schema import (
    ExerciseRow,
    ExerciseSeedDict,
    expand_exercise_rows,
)

_YOGA_MOBILITY_ROWS: Final[tuple[ExerciseRow, ...]] = (
    # Phase 0-3 yoga baseline preserved verbatim
    ExerciseRow("Sun Salutation Flow", "yoga", ("full_body", "mobility"), "beginner", ("mat",), 3, "5 rounds", 30, ("Hip Mobility Flow",), None, 0, "yoga_fold"),
    # Yoga vinyasa ladder (yoga_vinyasa)
    ExerciseRow("Cat-Cow Breath Flow", "yoga", ("spine", "core", "breath"), "beginner", ("mat",), 2, "8-10 breaths", 15, ("Sun Salutation Flow",), "yoga_vinyasa", 1, "yoga_fold"),
    ExerciseRow("Half Sun Salutation", "yoga", ("hamstrings", "spine", "shoulders"), "beginner", ("mat",), 3, "4 rounds", 30, ("Sun Salutation Flow",), "yoga_vinyasa", 2, "yoga_fold"),
    ExerciseRow("Sun Salutation B Flow", "yoga", ("quads", "shoulders", "core"), "intermediate", ("mat",), 3, "4 rounds", 45, ("Sun Salutation Flow",), "yoga_vinyasa", 3, "yoga_fold"),
    ExerciseRow("Warrior Flow Sequence", "yoga", ("legs", "hips", "shoulders"), "intermediate", ("mat",), 3, "3 each side", 45, ("Sun Salutation B Flow",), "yoga_vinyasa", 4, "yoga_balance"),
    ExerciseRow("Ashtanga Primary Vinyasa", "yoga", ("full_body", "core", "balance"), "advanced", ("mat",), 2, "20 min flow", 60, ("Warrior Flow Sequence",), "yoga_vinyasa", 5, "yoga_fold"),
    # Additional Yoga asanas (30)
    ExerciseRow("Downward-Facing Dog", "yoga", ("hamstrings", "calves", "shoulders"), "beginner", ("mat",), 3, "5-8 breaths", 20, ("Child's Pose",), None, 0, "yoga_fold"),
    ExerciseRow("Child's Pose", "yoga", ("hips", "lower_back", "shoulders"), "beginner", ("mat",), 2, "60s", 15, ("Puppy Pose (Uttana Shishosana)",), None, 0, "yoga_fold"),
    ExerciseRow("Cobra Pose (Bhujangasana)", "yoga", ("thoracic_spine", "chest"), "beginner", ("mat",), 3, "5 breaths", 20, ("Locust Pose (Salabhasana)",), None, 0, "yoga_fold"),
    ExerciseRow("Upward-Facing Dog", "yoga", ("chest", "spine", "shoulders"), "intermediate", ("mat",), 3, "3-5 breaths", 20, ("Cobra Pose (Bhujangasana)",), None, 0, "yoga_fold"),
    ExerciseRow("Mountain Pose (Tadasana)", "yoga", ("posture", "core", "calves"), "beginner", ("mat",), 2, "6-8 breaths", 15, ("Tree Pose (Vrksasana)",), None, 0, "yoga_balance"),
    ExerciseRow("Standing Forward Fold", "yoga", ("hamstrings", "calves", "lower_back"), "beginner", ("mat",), 2, "6-8 breaths", 15, ("Seated Forward Bend (Paschimottanasana)",), None, 0, "yoga_fold"),
    ExerciseRow("Warrior I (Virabhadrasana I)", "yoga", ("quads", "hip_flexors", "shoulders"), "beginner", ("mat",), 2, "5 breaths each", 20, ("Low Lunge (Anjaneyasana)",), None, 0, "yoga_balance"),
    ExerciseRow("Warrior II (Virabhadrasana II)", "yoga", ("quads", "hips", "shoulders"), "beginner", ("mat",), 2, "5 breaths each", 20, ("Warrior I (Virabhadrasana I)",), None, 0, "yoga_balance"),
    ExerciseRow("Warrior III (Virabhadrasana III)", "yoga", ("glutes", "hamstrings", "balance"), "intermediate", ("mat",), 2, "5 breaths each", 30, ("Half Moon Pose (Ardha Chandrasana)",), None, 0, "yoga_balance"),
    ExerciseRow("Triangle Pose (Trikonasana)", "yoga", ("hamstrings", "obliques", "hips"), "beginner", ("mat",), 2, "5 breaths each", 20, ("Extended Side Angle",), None, 0, "yoga_fold"),
    ExerciseRow("Extended Side Angle", "yoga", ("hips", "quads", "obliques"), "beginner", ("mat",), 2, "5 breaths each", 20, ("Warrior II (Virabhadrasana II)",), None, 0, "yoga_balance"),
    ExerciseRow("Tree Pose (Vrksasana)", "yoga", ("ankles", "hips", "balance"), "beginner", ("mat",), 2, "30-45s each", 15, ("Mountain Pose (Tadasana)",), None, 0, "yoga_balance"),
    ExerciseRow("Eagle Pose (Garudasana)", "yoga", ("shoulders", "hips", "balance"), "intermediate", ("mat",), 2, "5 breaths each", 20, ("Tree Pose (Vrksasana)",), None, 0, "yoga_balance"),
    ExerciseRow("Chair Pose (Utkatasana)", "yoga", ("quads", "glutes", "upper_back"), "beginner", ("mat",), 3, "5 breaths", 30, ("Bodyweight Squat",), None, 0, "yoga_balance"),
    ExerciseRow("Bridge Pose (Setu Bandhasana)", "yoga", ("glutes", "thoracic_spine", "chest"), "beginner", ("mat",), 3, "6-8 breaths", 20, ("Glute Bridge",), None, 0, "squat_hinge"),
    ExerciseRow("Pigeon Pose (Eka Pada Rajakapotasana)", "yoga", ("glutes", "external_hips"), "intermediate", ("mat",), 2, "60s each", 20, ("90/90 Hip Internal-External Switch",), None, 0, "yoga_fold"),
    ExerciseRow("Seated Forward Bend (Paschimottanasana)", "yoga", ("hamstrings", "calves", "spine"), "beginner", ("mat",), 2, "60s", 15, ("Standing Forward Fold",), None, 0, "yoga_fold"),
    ExerciseRow("Supine Spinal Twist", "yoga", ("thoracic_spine", "glutes", "obliques"), "beginner", ("mat",), 2, "45s each", 15, ("Thoracic Open-Book Rotation",), None, 0, "mobility_rotation"),
    ExerciseRow("Boat Pose (Navasana)", "yoga", ("core", "hip_flexors"), "intermediate", ("mat",), 3, "20-30s", 30, ("Hollow Body Hold",), None, 0, "core_brace"),
    ExerciseRow("Crow Pose (Bakasana)", "yoga", ("wrists", "core", "shoulders"), "advanced", ("mat",), 3, "15-25s", 45, ("Plank Hold",), None, 0, "yoga_balance"),
    ExerciseRow("Locust Pose (Salabhasana)", "yoga", ("erectors", "glutes", "upper_back"), "beginner", ("mat",), 3, "5 breaths", 20, ("Superman Back Extension",), None, 0, "core_brace"),
    ExerciseRow("Camel Pose (Ustrasana)", "yoga", ("chest", "hip_flexors", "quads"), "intermediate", ("mat",), 2, "5 breaths", 30, ("Bridge Pose (Setu Bandhasana)",), None, 0, "yoga_fold"),
    ExerciseRow("Garland Squat (Malasana)", "yoga", ("hips", "ankles", "adductors"), "beginner", ("mat",), 2, "45-60s", 20, ("Deep Squat Pry & Hold",), None, 0, "squat_hinge"),
    ExerciseRow("Legs-Up-the-Wall (Viparita Karani)", "yoga", ("hamstrings", "recovery", "nervous_system"), "beginner", ("mat", "wall"), 1, "3-5 min", 0, ("Child's Pose",), None, 0, "yoga_fold"),
    ExerciseRow("Corpse Pose (Savasana)", "yoga", ("recovery", "breath"), "beginner", ("mat",), 1, "3-5 min", 0, ("Diaphragmatic 360 Breathing Reset",), None, 0, "yoga_fold"),
    ExerciseRow("Happy Baby Pose", "yoga", ("hips", "lower_back", "adductors"), "beginner", ("mat",), 2, "45s", 15, ("Child's Pose",), None, 0, "yoga_fold"),
    ExerciseRow("Low Lunge (Anjaneyasana)", "yoga", ("hip_flexors", "quads"), "beginner", ("mat",), 2, "30-45s each", 15, ("Couch Stretch Hip Flexor",), None, 0, "lunge_split"),
    ExerciseRow("Half Moon Pose (Ardha Chandrasana)", "yoga", ("glute_medius", "balance", "hamstrings"), "intermediate", ("mat",), 2, "5 breaths each", 30, ("Warrior III (Virabhadrasana III)",), None, 0, "yoga_balance"),
    ExerciseRow("Thread the Needle Yoga Stretch", "yoga", ("thoracic_spine", "rear_delts"), "beginner", ("mat",), 2, "45s each", 15, ("Quadruped Thoracic Reach",), None, 0, "mobility_rotation"),
    ExerciseRow("Puppy Pose (Uttana Shishosana)", "yoga", ("lats", "thoracic_spine", "shoulders"), "beginner", ("mat",), 2, "45-60s", 15, ("Child's Pose",), None, 0, "yoga_fold"),
    # Somatic mobility, warmup & cooldown protocols (32)
    ExerciseRow("Hip Mobility Flow", "mobility", ("hips", "adductors", "glutes"), "beginner", ("mat",), 2, "5 min flow", 30, ("90/90 Hip Internal-External Switch",), None, 0, "mobility_rotation"),
    ExerciseRow("90/90 Hip Internal-External Switch", "mobility", ("hips", "glutes"), "beginner", ("mat",), 2, "8 each side", 30, ("Hip Mobility Flow",), None, 0, "mobility_rotation"),
    ExerciseRow("World's Greatest Stretch", "mobility", ("hip_flexors", "thoracic_spine", "hamstrings"), "beginner", ("mat",), 2, "6 each side", 30, ("Lizard Pose Thoracic Twist",), None, 0, "mobility_rotation"),
    ExerciseRow("Thoracic Open-Book Rotation", "mobility", ("thoracic_spine", "chest"), "beginner", ("mat",), 2, "8 each side", 20, ("Supine Spinal Twist",), None, 0, "mobility_rotation"),
    ExerciseRow("Quadruped Thoracic Reach", "mobility", ("thoracic_spine", "shoulders"), "beginner", ("mat",), 2, "8 each side", 20, ("Thread the Needle Yoga Stretch",), None, 0, "mobility_rotation"),
    ExerciseRow("Wall Slide Scapular Opener", "mobility", ("scapulae", "serratus", "shoulders"), "beginner", ("wall",), 3, "10-12", 30, ("Shoulder CARs (Controlled Rotations)",), None, 0, "mobility_rotation"),
    ExerciseRow("Shoulder Dislocates (Band or Dowel)", "mobility", ("shoulders", "chest"), "beginner", ("resistance_band",), 2, "10-12", 30, ("Wall Slide Scapular Opener",), None, 0, "mobility_rotation"),
    ExerciseRow("Copenhagen Adductor Mobilization", "mobility", ("adductors", "core"), "intermediate", ("bench",), 2, "20s each", 45, ("Frog Adductor Stretch",), None, 0, "mobility_rotation"),
    ExerciseRow("Couch Stretch Hip Flexor", "mobility", ("hip_flexors", "quads"), "beginner", ("wall", "mat"), 2, "45s each", 20, ("Low Lunge (Anjaneyasana)",), None, 0, "lunge_split"),
    ExerciseRow("Ankle Dorsiflexion Knee-to-Wall", "mobility", ("ankles", "calves"), "beginner", ("wall",), 2, "12 each side", 20, ("Banded Ankle Distraction",), None, 0, "mobility_rotation"),
    ExerciseRow("Jefferson Curl (Light Control)", "mobility", ("hamstrings", "spine"), "intermediate", ("dumbbells",), 2, "6-8 slow", 45, ("Standing Forward Fold",), None, 0, "yoga_fold"),
    ExerciseRow("Scapular Push-Up", "mobility", ("serratus", "scapulae", "core"), "beginner", ("none",), 2, "12-15", 30, ("Wall Slide Scapular Opener",), None, 0, "push_plank"),
    ExerciseRow("Wrist Prep Circles & Extensions", "mobility", ("wrists", "forearms"), "beginner", ("mat",), 2, "10 each dir", 15, ("Wall Push-Up",), None, 0, "mobility_rotation"),
    ExerciseRow("Neck Isometric & Tilt Release", "mobility", ("cervical_spine", "upper_traps"), "beginner", ("none",), 2, "6 each side", 15, ("Diaphragmatic 360 Breathing Reset",), None, 0, "mobility_rotation"),
    ExerciseRow("Deep Squat Pry & Hold", "mobility", ("hips", "ankles", "thoracic_spine"), "beginner", ("none",), 2, "45s", 30, ("Garland Squat (Malasana)",), None, 0, "squat_hinge"),
    ExerciseRow("Hamstring Nerve Glide", "mobility", ("hamstrings", "sciatic_glide"), "beginner", ("mat",), 2, "10 each leg", 15, ("Seated Forward Bend (Paschimottanasana)",), None, 0, "mobility_rotation"),
    ExerciseRow("Frog Adductor Stretch", "mobility", ("adductors", "hips"), "beginner", ("mat",), 2, "45-60s", 20, ("Garland Squat (Malasana)",), None, 0, "mobility_rotation"),
    ExerciseRow("Pectoral Doorway Stretch", "mobility", ("chest", "front_delts"), "beginner", ("wall",), 2, "30-45s each", 15, ("Shoulder Dislocates (Band or Dowel)",), None, 0, "mobility_rotation"),
    ExerciseRow("Lat Wall Prayer Stretch", "mobility", ("lats", "thoracic_spine"), "beginner", ("wall",), 2, "30-45s", 20, ("Puppy Pose (Uttana Shishosana)",), None, 0, "yoga_fold"),
    ExerciseRow("Foam Roller Thoracic Extension", "mobility", ("thoracic_spine",), "beginner", ("foam_roller",), 2, "8-10 reps", 20, ("Thoracic Open-Book Rotation",), None, 0, "mobility_rotation"),
    ExerciseRow("Foam Roller Quad & IT Sweep", "mobility", ("quads", "lateral_thigh"), "beginner", ("foam_roller",), 2, "45s each", 20, ("Couch Stretch Hip Flexor",), None, 0, "mobility_rotation"),
    ExerciseRow("Foam Roller Calf Release", "mobility", ("calves", "soleus"), "beginner", ("foam_roller",), 2, "45s each", 20, ("Ankle Dorsiflexion Knee-to-Wall",), None, 0, "mobility_rotation"),
    ExerciseRow("Lacrosse Ball Glute Release", "mobility", ("glutes", "piriformis"), "beginner", ("lacrosse_ball",), 2, "45s each", 20, ("Pigeon Pose (Eka Pada Rajakapotasana)",), None, 0, "mobility_rotation"),
    ExerciseRow("Banded Ankle Distraction", "mobility", ("ankles", "talocrural_joint"), "beginner", ("resistance_band",), 2, "12 rocks each", 20, ("Ankle Dorsiflexion Knee-to-Wall",), None, 0, "mobility_rotation"),
    ExerciseRow("Banded Hip Capsule Mobilization", "mobility", ("hips", "posterior_capsule"), "intermediate", ("resistance_band",), 2, "30s each", 30, ("90/90 Hip Internal-External Switch",), None, 0, "mobility_rotation"),
    ExerciseRow("Standing Hip CARs", "mobility", ("hips", "glutes", "balance"), "beginner", ("wall",), 2, "5 circles each", 20, ("90/90 Hip Internal-External Switch",), None, 0, "mobility_rotation"),
    ExerciseRow("Shoulder CARs (Controlled Rotations)", "mobility", ("shoulders", "scapulae"), "beginner", ("none",), 2, "5 circles each", 20, ("Wall Slide Scapular Opener",), None, 0, "mobility_rotation"),
    ExerciseRow("Diaphragmatic 360 Breathing Reset", "mobility", ("diaphragm", "pelvic_floor", "recovery"), "beginner", ("mat",), 1, "3 min", 0, ("Corpse Pose (Savasana)",), None, 0, "core_brace"),
    ExerciseRow("Seated Straddle Pancake Reach", "mobility", ("adductors", "hamstrings"), "intermediate", ("mat",), 2, "45s", 20, ("Frog Adductor Stretch",), None, 0, "yoga_fold"),
    ExerciseRow("Shin Box Get-Up Transition", "mobility", ("hips", "glutes", "core"), "intermediate", ("mat",), 2, "6 each side", 30, ("90/90 Hip Internal-External Switch",), None, 0, "mobility_rotation"),
    ExerciseRow("Prone Swimmer Shoulder Mobility", "mobility", ("shoulders", "mid_back", "rotator_cuff"), "beginner", ("mat",), 2, "6-8 slow", 30, ("Shoulder CARs (Controlled Rotations)",), None, 0, "mobility_rotation"),
    ExerciseRow("Lizard Pose Thoracic Twist", "mobility", ("hip_flexors", "thoracic_spine"), "beginner", ("mat",), 2, "5 breaths each", 20, ("World's Greatest Stretch",), None, 0, "mobility_rotation"),
)

YOGA_MOBILITY_EXERCISES: Final[tuple[ExerciseSeedDict, ...]] = expand_exercise_rows(
    _YOGA_MOBILITY_ROWS
)
