# VITAL — Refined Product & Technical Architecture

## 1. Bounded Domain Architecture (9 Domains)
Instead of 25 fragmented peer modules, the FastAPI modular monolith is organized into **9 bounded domains** inside `backend/app/modules/`, communicating through explicit service contracts and an asynchronous **transactional outbox** (`outbox_events`):

1. **`identity`** — Authentication (email/phone OTP, JWT + refresh token rotation), 18+ age gate, user profiles, 5-stage conversational onboarding, preferences, DPDP consents, device integrations.
2. **`health`** — Deterministic versioned Health Calculation Engine (`BMI` with regional South Asian & WHO cutoffs + `WHtR`, `Mifflin-St Jeor` & `Katch-McArdle` BMR, `TDEE`, clinical calorie safety floors, macro/micro targets, multi-objective conflict arbitration, progress trends).
3. **`nutrition`** — Food master database with provenance & license gating (`USDA CC0`, curated Indian recipes, `IFCT` gated on commercial permission), regional `food_aliases`, raw-to-cooked `cooking_yield_factors`, editable recipes, bowl capacity modes (Basic/Intermediate/Advanced) + cooking-oil modifiers, AI food recognition pipeline, meal recommendations.
4. **`fitness`** — Exercise library, calisthenics skill progressions, gym/home/running/mobility programmes, dynamic workout generator, customizable workout sessions, personal records, intelligent daily scheduler & dynamic rescheduling.
5. **`verification`** — Nonce-based live capture sessions, offline-resilient capture tokens, private-by-default `activity_evidence` (separate from social media), perceptual hashing (`pHash`) duplicate detection, screen-glare/tamper `fraud_signals`, verification status state machine.
6. **`social`** — Flex posts & 24-hour stories, achievement cards, reactions, comments, friendships/follows, communities, moderation reports, objective-aligned feed ranking.
7. **`gamification`** — Server-derived immutable `xp_ledger` + materialized `user_xp_balances`, levels (1–50+), non-harmful achievements, flexible recovery-aware streaks, category-based leaderboards, 7-day friend battles, cosmetic/partner rewards.
8. **`coach`** — Personal AI Health Coach combining deterministic health/nutrition/fitness context, rule-based safety guardrails, conversational LLM adapter, and the `recommendation_outcomes` feedback loop.
9. **`platform`** — Notifications + quiet hours, Razorpay & RevenueCat subscriptions/entitlements/webhooks, DPDP data export & account deletion jobs, admin & AI observability endpoints, product analytics.

## 2. Key Architectural Decision Records (ADRs)
- **ADR-001 (Modular Monolith + Async Workers)**: FastAPI API server + `outbox_events` dispatcher + worker pool (`food_worker`, `verification_worker`, `notification_worker`, `recommendation_worker`, `privacy_worker`).
- **ADR-002 (Deterministic Health & Nutrition Math)**: All physiological equations, calorie floors, and recipe nutrition arithmetic execute deterministically with `formula_version` and source timestamps. LLMs only explain, suggest variations, and converse.
- **ADR-003 (Privacy & DPDP 2025 Readiness)**: Private verification media (`vital-evidence-private`) is strictly isolated from public social media (`vital-social-public`), no mandatory facial recognition, explicit versioned consent tracking, and cascading deletion/export workflows.
- **ADR-004 (Idempotency & Ledger Integrity)**: Mutating endpoints accept `Idempotency-Key` headers backed by `idempotency_keys`; `xp_ledger` is strictly append-only.
- **ADR-005 (P0 Sequencing)**:
  - **P0-Alpha**: Identity & Onboarding, Health Engine, Daily Schedule, Nutrition & Editable Recipes, Fitness & Workouts, Basic XP/Streaks.
  - **P0-Beta**: Live Camera Verification, Flex Social Feed, Friends, Challenges & 7-Day Friend Battles.

