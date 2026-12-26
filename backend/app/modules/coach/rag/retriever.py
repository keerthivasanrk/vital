"""License-safe cosine + keyword retriever for curated VITA clinical guideline chunks."""

import math
import re
from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.coach.models_v2 import VitaRagChunk
from app.modules.coach.rag.corpus import (
    embed_text,
    is_restricted_excerpt_query,
    seed_rag_corpus,
)
from app.modules.coach.safety_output import strip_prompt_injection

_STOPWORDS: Final[frozenset[str]] = frozenset(
    {
        "the", "and", "for", "with", "what", "how", "why", "when", "can", "should",
        "are", "this", "that", "from", "into", "your", "about", "does", "much",
    }
)


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na <= 0.0 or nb <= 0.0:
        return 0.0
    return dot / (na * nb)


def _query_tokens(query: str) -> set[str]:
    clean = strip_prompt_injection(query).lower()
    raw = re.findall(r"[a-z0-9-]+", clean)
    return {tok for tok in raw if len(tok) >= 3 and tok not in _STOPWORDS}


def _keyword_boost(q_tokens: set[str], chunk: VitaRagChunk) -> float:
    if not q_tokens:
        return 0.0
    kw_set = {str(k).lower() for k in (chunk.keywords_json or ())}
    text_tokens = set(re.findall(r"[a-z0-9-]+", f"{chunk.title} {chunk.section} {chunk.summary_text}".lower()))
    sid_tokens = set(re.findall(r"[a-z0-9]+", chunk.source_id.lower()))
    kw_hits = len(q_tokens & kw_set)
    text_hits = len(q_tokens & text_tokens)
    sid_hits = len(q_tokens & sid_tokens)
    return (0.14 * min(4, kw_hits)) + (0.04 * min(5, text_hits)) + (0.18 * min(2, sid_hits))


def retrieve_guidelines(
    db: Session,
    query: str,
    *,
    top_k: int = 3,
    commercial_only: bool = True,
) -> list[dict[str, Any]]:
    """Retrieve license-safe guideline citations via cosine similarity + keyword boost."""
    safe_k = max(1, min(15, int(top_k)))
    if commercial_only and is_restricted_excerpt_query(query):
        return []

    has_any = db.scalar(select(VitaRagChunk.id).limit(1))
    if has_any is None:
        seed_rag_corpus(db, commit=True)

    stmt = select(VitaRagChunk)
    if commercial_only:
        stmt = stmt.where(
            VitaRagChunk.commercial_redistribution_allowed.is_(True),
            VitaRagChunk.is_paraphrased_summary.is_(True),
        )
    chunks = list(db.scalars(stmt).all())
    if not chunks:
        return []

    clean_query = strip_prompt_injection(query)
    q_vec = embed_text(clean_query)
    q_tokens = _query_tokens(clean_query)

    ranked: list[tuple[float, VitaRagChunk]] = []
    for chunk in chunks:
        if commercial_only and (
            not chunk.commercial_redistribution_allowed or not chunk.is_paraphrased_summary
        ):
            continue
        emb = [float(x) for x in (chunk.embedding_json or ())]
        cos = _cosine_similarity(q_vec, emb)
        boost = _keyword_boost(q_tokens, chunk)
        score = cos + boost
        ranked.append((score, chunk))

    ranked.sort(key=lambda item: (-item[0], item[1].source_id))
    return [
        {
            "chunk_id": row.id,
            "source_id": row.source_id,
            "title": row.title,
            "section": row.section,
            "year": row.year,
            "licence": row.licence,
            "url": row.url,
            "summary_text": strip_prompt_injection(row.summary_text),
            "is_paraphrased_summary": row.is_paraphrased_summary,
            "commercial_redistribution_allowed": row.commercial_redistribution_allowed,
            "score": round(score, 4),
        }
        for score, row in ranked[:safe_k]
    ]
