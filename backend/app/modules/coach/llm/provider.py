"""DPDP-gated provider selector and invocation logging facade."""

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.modules.coach.llm.http_providers import GeminiToolProvider, OpenAiToolProvider
from app.modules.coach.llm.local_provider import LocalGroundedVitaProvider
from app.modules.coach.llm.metering import is_daily_cost_cap_exceeded, record_invocation_log
from app.modules.coach.llm.types import VitaLlmProvider
from app.modules.identity.models import User

__all__ = [
    "is_daily_cost_cap_exceeded",
    "record_invocation_log",
    "select_vita_provider",
]


def select_vita_provider(
    db: Session,
    user: User,
    settings: Settings,
    allow_cloud: bool = False,
) -> VitaLlmProvider:
    """Select OpenAI/Gemini ONLY when configured, cost-capped, AND allow_cloud (ai_personalization) is True."""
    _ = user
    if not allow_cloud:
        return LocalGroundedVitaProvider()
    if settings.llm_provider == "deterministic" or not (settings.llm_api_key and settings.llm_api_key.strip()):
        return LocalGroundedVitaProvider()
    if is_daily_cost_cap_exceeded(db, settings):
        return LocalGroundedVitaProvider()

    match settings.llm_provider:
        case "openai":
            return OpenAiToolProvider(settings, db=db)
        case "gemini":
            return GeminiToolProvider(settings, db=db)
        case _:
            return LocalGroundedVitaProvider()
