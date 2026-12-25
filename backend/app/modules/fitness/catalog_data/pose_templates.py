"""Biomechanics pose archetypes providing deterministic setup cues, mistakes, and precautions."""

from dataclasses import dataclass
from typing import Final, Literal

PoseKey = Literal[
    "push_plank",
    "pull_hang",
    "squat_hinge",
    "lunge_split",
    "press_overhead",
    "row_pull",
    "core_brace",
    "run_stride",
    "cycle_cadence",
    "yoga_balance",
    "yoga_fold",
    "mobility_rotation",
    "sport_agility",
]


@dataclass(frozen=True, slots=True)
class PoseTemplate:
    """Default biomechanics coaching cues and precautions keyed by pose_key."""

    setup_cues: tuple[str, str, str]
    common_mistakes: tuple[str, str]
    contraindications: tuple[str, str]


def _pt(
    cues: tuple[str, str, str],
    mistakes: tuple[str, str],
    contraindications: tuple[str, str],
) -> PoseTemplate:
    return PoseTemplate(
        setup_cues=cues,
        common_mistakes=mistakes,
        contraindications=contraindications,
    )


POSE_TEMPLATES: Final[dict[PoseKey, PoseTemplate]] = {
    "push_plank": _pt(
        (
            "Set hands slightly wider than shoulder-width with active shoulder stability.",
            "Brace abs and glutes so ribs stay stacked over pelvis without lumbar sag.",
            "Keep elbows angled roughly 30-45 degrees from torso through lowering.",
        ),
        ("Allowing hips to sag or piking lower back.", "Flaring elbows straight out to 90 degrees."),
        ("Acute wrist pain (use neutral grip or elevation)", "Active anterior shoulder impingement"),
    ),
    "pull_hang": _pt(
        (
            "Take a firm grip slightly wider than shoulders and depress scapulae gently.",
            "Begin from a controlled hang with ribs tucked and legs steady.",
            "Drive elbows down toward hips rather than shrugging shoulders upward.",
        ),
        ("Swinging legs or kipping with lower-back momentum.", "Craning chin forward at top."),
        ("Acute medial or lateral elbow tendinopathy", "Unstable shoulder labral irritation"),
    ),
    "squat_hinge": _pt(
        (
            "Plant feet firmly with weight balanced across midfoot, heel, and big toe mound.",
            "Brace trunk 360 degrees before initiating hip hinge or knee bend.",
            "Maintain neutral spine and track knees cleanly in line with toes.",
        ),
        ("Allowing knees to cave inward during ascent.", "Rounding lumbar spine at bottom."),
        ("Acute lumbar disc irritation under axial load", "Unresolved sharp anterior knee pain"),
    ),
    "lunge_split": _pt(
        (
            "Take a hip-width staggered stance rather than lining feet on a narrow tightrope.",
            "Keep front foot flat and torso balanced between front and back legs.",
            "Press evenly through the front midfoot and heel to return tall.",
        ),
        ("Stepping too narrow laterally, causing wobble.", "Dropping back knee forcefully onto floor."),
        ("Acute patellofemoral flare-up", "Severe ankle instability without support"),
    ),
    "press_overhead": _pt(
        (
            "Stack wrists over forearms and lock ribs down with glutes lightly engaged.",
            "Press vertically along center of gravity until biceps align near ears.",
            "Lower under 2-second control back to the shoulder or rack start.",
        ),
        ("Leaning back and over-arching the lower back.", "Letting elbows flare forward of wrists."),
        ("Painful overhead shoulder impingement", "Acute cervical or upper-trap spasm"),
    ),
    "row_pull": _pt(
        (
            "Anchor torso stably with a long, neutral spine before initiating each rep.",
            "Lead the pull by gliding shoulder blades smoothly back and down.",
            "Pause briefly near peak contraction before extending arms under control.",
        ),
        ("Jerking torso backward with lower-back momentum.", "Shrugging upper traps toward ears."),
        ("Acute lumbar strain without chest support", "Active biceps tendonitis flare"),
    ),
    "core_brace": _pt(
        (
            "Tuck pelvis subtly toward neutral and draw lower ribs down toward hips.",
            "Maintain steady nasal or pursed-lip breathing behind a gentle abdominal brace.",
            "Keep neck long in neutral alignment with the thoracic spine.",
        ),
        ("Letting lower back arch away from neutral posture.", "Holding breath during timed holds."),
        ("Uncontrolled hypertension (avoid Valsalva breath-holding)", "Acute abdominal wall strain"),
    ),
    "run_stride": _pt(
        (
            "Stand tall with a gentle full-body lean from the ankles, keeping gaze ahead.",
            "Land lightly under center of mass with quick, relaxed cadence.",
            "Swing bent arms compactly front-to-back without crossing the midline.",
        ),
        ("Overstriding ahead of hips with heavy heel brake.", "Hunching shoulders upward."),
        ("Acute tibial stress injury or Achilles tendinopathy", "Unexplained exertional chest symptoms"),
    ),
    "cycle_cadence": _pt(
        (
            "Set saddle height for a 25-35 degree knee bend at the bottom of the stroke.",
            "Keep elbows soft and shoulders relaxed on the handlebars.",
            "Pedal smoothly through full circular strokes at steady target cadence.",
        ),
        ("Mashing overly heavy resistance below 60 rpm.", "Rocking hips side-to-side on saddle."),
        ("Acute patellar tendon flare under heavy gearing", "Severe lumbar flexion intolerance"),
    ),
    "yoga_balance": _pt(
        (
            "Root evenly across heel, big toe base, and pinky toe edge of the standing foot.",
            "Fix a calm, soft gaze on a steady focal point before lifting the free leg.",
            "Engage standing hip stabilizers without hyperextending the knee.",
        ),
        ("Holding breath while balancing.", "Collapsing into the standing hip joint."),
        ("Acute ankle sprain", "Acute vertigo without wall or chair support"),
    ),
    "yoga_fold": _pt(
        (
            "Inhale to lengthen the spine tall before folding from the hip creases.",
            "Bend knees gently as needed to keep length through the lower back.",
            "Link each posture transition smoothly with unhurried nasal breathing.",
        ),
        ("Rounding forcefully from mid-back to chase depth.", "Rushing transitions ahead of breath."),
        ("Acute lumbar disc herniation aggravated by flexion", "Uncontrolled glaucoma in inversions"),
    ),
    "mobility_rotation": _pt(
        (
            "Move deliberately inside a comfortable, pain-free active range of motion.",
            "Stabilize neighboring joints so motion isolates the intended segment.",
            "Exhale slowly as you pause briefly at end range without forcing.",
        ),
        ("Bouncing ballistically into stiff joints.", "Compensating with lower-back twist."),
        ("Sharp joint pinching or radiating nerve symptoms", "Recent acute joint instability"),
    ),
    "sport_agility": _pt(
        (
            "Drop into an athletic quarter-squat ready stance on the balls of the feet.",
            "Keep chest tall and head level while scanning ahead rather than down.",
            "Absorb momentum softly through hips, knees, and ankles on every deceleration.",
        ),
        ("Planting and cutting with stiff, locked knees.", "Torso drifting outside base of support."),
        ("Unrehabilitated ACL or ankle ligament instability", "Skipping warm-up before sprints"),
    ),
}
