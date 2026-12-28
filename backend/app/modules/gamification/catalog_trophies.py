"""Phase 7 Trophy catalog (>= 64 achievements across 7 pillars) and 12 cosmetic rewards."""

from dataclasses import dataclass
from typing import Final


@dataclass(frozen=True, slots=True)
class TrophySpec:
    """Declarative specification for a VITAL trophy achievement."""

    code: str
    category: str
    name: str
    description: str
    xp_bonus: int
    tier: str
    rarity: str
    icon_key: str
    unlock_rule: str
    target_value: int
    is_secret: bool = False


@dataclass(frozen=True, slots=True)
class CosmeticRewardSpec:
    """Purely cosmetic reward specification (never grants competitive advantage)."""

    code: str
    title: str
    reward_type: str
    required_level: int
    is_competitive_advantage: bool = False


TROPHY_CATALOG: Final[tuple[TrophySpec, ...]] = (
    # Consistency (12)
    TrophySpec("first_workout", "consistency", "First Workout", "Completed your first scheduled workout.", 25, "bronze", "common", "dumbbell", "workouts_completed", 1),
    TrophySpec("three_active_days", "consistency", "Three-Day Spark", "Checked in with a healthy habit across 3 distinct days.", 25, "bronze", "common", "flame_calm", "active_days", 3),
    TrophySpec("seven_active_days", "consistency", "7-Day Rhythm", "Maintained healthy activity across 7 distinct days.", 50, "bronze", "common", "calendar_check", "active_days", 7),
    TrophySpec("fourteen_active_days", "consistency", "Two-Week Anchor", "Built 14 distinct active days at your own pace.", 75, "silver", "uncommon", "compass", "active_days", 14),
    TrophySpec("thirty_active_days", "consistency", "30-Day Habit Builder", "Logged 30 distinct days of nourishing habits.", 120, "gold", "rare", "sun_aura", "active_days", 30),
    TrophySpec("sixty_active_days", "consistency", "60-Day Steady Flame", "Sustained healthy routines across 60 days.", 150, "gold", "epic", "orbit", "active_days", 60),
    TrophySpec("hundred_active_days", "consistency", "Century of Care", "Celebrated 100 distinct healthy days in VITAL.", 200, "platinum", "legendary", "crown_aura", "active_days", 100),
    TrophySpec("rhythm_week", "consistency", "5-Day Rhythm Goal", "Reached a 5-day flexible Rhythm streak.", 40, "bronze", "common", "wave", "best_streak", 5),
    TrophySpec("rhythm_fortnight", "consistency", "14-Day Rhythm Flow", "Sustained a 14-day Rhythm with planned recovery.", 75, "silver", "uncommon", "wave_silver", "best_streak", 14),
    TrophySpec("rhythm_month", "consistency", "30-Day Rhythm Master", "Kept a 30-day Rhythm streak without burnout.", 125, "gold", "rare", "wave_gold", "best_streak", 30),
    TrophySpec("multi_pillar_day_1", "consistency", "Balanced Day", "Nourished 2+ wellness pillars on the same day.", 25, "bronze", "common", "layers", "multi_pillar_days", 1),
    TrophySpec("secret_comeback_spark", "consistency", "Gentle Comeback", "Returned calmly after pausing your Rhythm.", 50, "silver", "rare", "sprout", "secret_comeback", 1, True),
    # Strength (11)
    TrophySpec("first_pullup", "strength", "First Pull-Up", "Achieved your first strict pull-up.", 50, "bronze", "uncommon", "bar_pull", "pullup_prs", 1),
    TrophySpec("workouts_5", "strength", "Five Sessions Strong", "Completed 5 training sessions.", 35, "bronze", "common", "kettlebell", "workouts_completed", 5),
    TrophySpec("workouts_15", "strength", "Fifteen Foundations", "Completed 15 training sessions.", 65, "silver", "uncommon", "barbell", "workouts_completed", 15),
    TrophySpec("workouts_50", "strength", "Fifty Sessions Deep", "Completed 50 training sessions.", 120, "gold", "rare", "shield_iron", "workouts_completed", 50),
    TrophySpec("workouts_100", "strength", "Centurion Mover", "Completed 100 training sessions.", 180, "platinum", "epic", "trophy_iron", "workouts_completed", 100),
    TrophySpec("sets_50", "strength", "50 Working Sets", "Logged 50 completed workout sets.", 35, "bronze", "common", "repeat", "workout_sets_completed", 50),
    TrophySpec("sets_250", "strength", "250 Working Sets", "Logged 250 completed workout sets.", 75, "silver", "uncommon", "layers_iron", "workout_sets_completed", 250),
    TrophySpec("sets_1000", "strength", "1,000 Working Sets", "Logged 1,000 completed workout sets.", 150, "gold", "epic", "anvil", "workout_sets_completed", 1000),
    TrophySpec("first_pr", "strength", "Personal Best", "Recorded your first personal record.", 30, "bronze", "common", "star_pr", "prs_count", 1),
    TrophySpec("pr_collector_5", "strength", "PR Milestone Five", "Logged 5 progressive personal records.", 75, "silver", "rare", "stars_cluster", "prs_count", 5),
    TrophySpec("calisthenics_10", "strength", "Bodyweight Craft", "Completed 10 calisthenics skill sessions.", 60, "silver", "uncommon", "rings", "calisthenics_completed", 10),
    # Endurance (10)
    TrophySpec("walking_milestone", "endurance", "Daily Walker", "Accumulated 8,000 tracked walking steps.", 25, "bronze", "common", "footprints", "total_steps", 8000),
    TrophySpec("steps_50k", "endurance", "50K Strides", "Accumulated 50,000 cumulative steps.", 60, "silver", "uncommon", "trail", "total_steps", 50000),
    TrophySpec("steps_200k", "endurance", "200K Horizon", "Accumulated 200,000 cumulative steps.", 120, "gold", "rare", "mountain_path", "total_steps", 200000),
    TrophySpec("steps_1m", "endurance", "Million-Step Voyager", "Accumulated 1,000,000 cumulative steps.", 200, "platinum", "legendary", "globe_trail", "total_steps", 1000000),
    TrophySpec("first_run", "endurance", "First Run Out", "Logged your first running session.", 25, "bronze", "common", "shoe_run", "running_sessions", 1),
    TrophySpec("distance_25km", "endurance", "25 km Distance", "Covered 25 km across runs, rides, and walks.", 60, "silver", "uncommon", "route", "total_distance_km", 25),
    TrophySpec("distance_100km", "endurance", "100 km Endurance", "Covered 100 km across cardio sessions.", 120, "gold", "rare", "medal_route", "total_distance_km", 100),
    TrophySpec("cycling_starter", "endurance", "Two-Wheel Spin", "Logged your first cycling session.", 25, "bronze", "common", "bike", "cycling_sessions", 1),
    TrophySpec("yoga_flow_5", "endurance", "Mindful Flow Five", "Completed 5 yoga or breath-led flow sessions.", 50, "silver", "uncommon", "lotus", "yoga_completed", 5),
    TrophySpec("secret_dawn_mover", "endurance", "Early Light Mover", "Completed a workout or movement session around dawn.", 50, "silver", "rare", "sunrise", "secret_dawn_workout", 1, True),
    # Nutrition (9)
    TrophySpec("first_meal", "nutrition", "First Nourishing Log", "Logged your first meal in FUEL.", 20, "bronze", "common", "bowl", "meals_logged", 1),
    TrophySpec("first_7_meals", "nutrition", "Nutrition Explorer", "Logged 7 balanced meals in FUEL.", 40, "bronze", "common", "plate", "meals_logged", 7),
    TrophySpec("meals_30", "nutrition", "Mindful Fueling 30", "Logged 30 meals with transparent estimates.", 70, "silver", "uncommon", "thali", "meals_logged", 30),
    TrophySpec("meals_100", "nutrition", "100 Nourished Meals", "Logged 100 meals without obsession or shame.", 130, "gold", "rare", "chef_crown", "meals_logged", 100),
    TrophySpec("protein_builder_5", "nutrition", "Protein Anchor 5", "Logged 5 meals with >= 20 g protein.", 35, "bronze", "common", "protein_leaf", "protein_meals", 5),
    TrophySpec("protein_builder_25", "nutrition", "Protein Builder 25", "Logged 25 protein-rich meals.", 75, "silver", "uncommon", "protein_shield", "protein_meals", 25),
    TrophySpec("fibre_friend_5", "nutrition", "Fibre Forward 5", "Logged 5 meals rich in dietary fibre (>= 6 g).", 35, "bronze", "common", "grain", "fibre_meals", 5),
    TrophySpec("home_chef_3", "nutrition", "Home Kitchen Creator", "Saved 3 custom home recipes.", 50, "silver", "uncommon", "pot", "recipes_created", 3),
    TrophySpec("meal_days_14", "nutrition", "Two-Week Fuel Rhythm", "Logged meals across 14 distinct calendar days.", 100, "gold", "rare", "calendar_bowl", "meal_days", 14),
    # Hydration (8)
    TrophySpec("first_sip", "hydration", "First Hydration Log", "Logged your first hydration entry in FLOW.", 15, "bronze", "common", "droplet", "hydration_logs", 1),
    TrophySpec("hydration_10", "hydration", "Steady Sips 10", "Logged 10 hydration entries.", 35, "bronze", "common", "glass_water", "hydration_logs", 10),
    TrophySpec("hydration_50", "hydration", "Flow Habit 50", "Logged 50 hydration entries.", 75, "silver", "uncommon", "bottle", "hydration_logs", 50),
    TrophySpec("hydration_10l", "hydration", "10 Liters Tracked", "Logged 10 liters of mindful fluid intake.", 35, "bronze", "common", "wave_cyan", "hydration_liters", 10),
    TrophySpec("hydration_50l", "hydration", "50 Liters Hydrated", "Logged 50 liters of cumulative hydration.", 75, "silver", "uncommon", "pitcher", "hydration_liters", 50),
    TrophySpec("hydration_150l", "hydration", "150 Liters Flow", "Logged 150 liters of cumulative hydration.", 120, "gold", "rare", "ocean_aura", "hydration_liters", 150),
    TrophySpec("hydration_days_7", "hydration", "7-Day Hydration Flow", "Tracked hydration across 7 distinct days.", 60, "silver", "uncommon", "calendar_drop", "hydration_days", 7),
    TrophySpec("secret_beverage_explorer", "hydration", "BHI Beverage Explorer", "Logged 2+ distinct hydrating beverage types.", 40, "bronze", "rare", "tea_cup", "secret_hydration_explorer", 1, True),
    # Community (9)
    TrophySpec("first_chaser", "community", "First Chaser", "Connected with your first athlete on Pulse.", 20, "bronze", "common", "user_plus", "chasers_following", 1),
    TrophySpec("circle_five", "community", "Supportive Circle", "Connected with 5 Chasers on Pulse.", 50, "silver", "uncommon", "users", "chasers_following", 5),
    TrophySpec("first_cheer", "community", "First Cheer", "Sent your first encouraging reaction on Pulse.", 15, "bronze", "common", "sparkles", "cheers_given", 1),
    TrophySpec("cheerleader_20", "community", "Cheer Champion", "Shared 20 encouraging reactions with peers.", 55, "silver", "uncommon", "heart_spark", "cheers_given", 20),
    TrophySpec("crew_member", "community", "Crew Teammate", "Joined a supportive VITAL Crew.", 25, "bronze", "common", "flag_crew", "crews_joined", 1),
    TrophySpec("battle_starter", "community", "Fair Battle Starter", "Joined your first category-fair Battle.", 30, "bronze", "common", "shield_versus", "battles_joined", 1),
    TrophySpec("battle_veteran", "community", "Battle Regular", "Participated in 5 category-fair Battles.", 75, "silver", "rare", "banner_team", "battles_joined", 5),
    TrophySpec("flex_sharer", "community", "Milestone Celebrator", "Created your first privacy-safe Flex Card.", 25, "bronze", "common", "card_flex", "flex_cards_exported", 1),
    TrophySpec("secret_kindness_spark", "community", "Kindness Catalyst", "Joined a Crew and shared 5+ Cheers with others.", 75, "gold", "rare", "halo_heart", "secret_kindness_spark", 1, True),
    # Exploration (9)
    TrophySpec("sleep_tracker_3", "exploration", "Rest Listener", "Logged 3 sleep entries in REST.", 25, "bronze", "common", "moon", "sleep_logs", 3),
    TrophySpec("readiness_pro_5", "exploration", "Readiness Aware", "Completed 5 daily readiness check-ins.", 35, "bronze", "common", "pulse_wave", "readiness_checkins", 5),
    TrophySpec("recovery_protocol_3", "exploration", "Calm Protocol Explorer", "Completed 3 guided breathwork or mobility sessions.", 35, "bronze", "common", "wind", "recovery_sessions", 3),
    TrophySpec("planned_rest_1", "exploration", "Guilt-Free Rest", "Took a Planned Recovery Day at 100% Momentum.", 30, "bronze", "common", "feather", "planned_recovery_days", 1),
    TrophySpec("daily_drop_5", "exploration", "Daily Drop Collector", "Claimed 5 bounded Daily Drops.", 50, "silver", "uncommon", "gift_calm", "daily_drops_claimed", 5),
    TrophySpec("verified_trailblazer", "exploration", "Verified Trailblazer", "Recorded 3 accepted non-demo camera captures.", 75, "silver", "rare", "camera_shield", "verified_evidence", 3),
    TrophySpec("secret_rest_sanctuary", "exploration", "Rest Sanctuary", "Paired a Planned Recovery Day with a recovery session.", 50, "silver", "rare", "moon_lotus", "secret_recovery_streak", 1, True),
    TrophySpec("secret_balanced_trio", "exploration", "Full-Circle Day", "Logged workout, meal, and hydration on one calendar day.", 50, "silver", "rare", "triad", "secret_balanced_trio", 1, True),
    TrophySpec("secret_skill_explorer", "exploration", "Multi-Style Mover", "Completed workouts across 2+ training styles.", 50, "silver", "rare", "compass_star", "secret_skill_explorer", 1, True),
    TrophySpec("secret_night_hydration", "exploration", "Evening Hydrator", "Logged hydration during a calm evening wind-down.", 35, "bronze", "rare", "crescent_drop", "secret_night_hydration", 1, True),
)

COSMETIC_REWARD_CATALOG: Final[tuple[CosmeticRewardSpec, ...]] = (
    CosmeticRewardSpec("bronze_frame", "Aura Starter Frame", "frame", 1),
    CosmeticRewardSpec("starter_badge", "First Spark Badge", "badge", 1),
    CosmeticRewardSpec("mover_frame", "Mover Lime Frame", "frame", 5),
    CosmeticRewardSpec("aura_warm_theme", "Aura Warm Light Theme", "theme", 5),
    CosmeticRewardSpec("builder_badge", "Steady Builder Badge", "badge", 10),
    CosmeticRewardSpec("vita_violet_orb", "VITA Violet Halo Orb", "orb_skin", 10),
    CosmeticRewardSpec("aura_midnight_theme", "Aura Midnight Theme", "theme", 15),
    CosmeticRewardSpec("flex_aura_prism", "Flex Prism Skia Card", "flex_style", 15),
    CosmeticRewardSpec("athlete_frame", "Athlete Cyan Frame", "frame", 20),
    CosmeticRewardSpec("athlete_badge", "VITAL Athlete Badge", "badge", 20),
    CosmeticRewardSpec("elite_badge", "Elite Horizon Badge", "badge", 30),
    CosmeticRewardSpec("legend_frame", "Legend Obsidian Frame", "frame", 40),
)
