"""Curated, paraphrased, commercially redistributable wellness guideline RAG package."""

from app.modules.coach.rag.corpus import (
    EMBEDDING_DIM,
    RAG_GUIDELINE_CHUNKS,
    embed_text,
    is_restricted_excerpt_query,
    seed_rag_corpus,
)
from app.modules.coach.rag.retriever import retrieve_guidelines

__all__ = [
    "EMBEDDING_DIM",
    "RAG_GUIDELINE_CHUNKS",
    "embed_text",
    "is_restricted_excerpt_query",
    "retrieve_guidelines",
    "seed_rag_corpus",
]
