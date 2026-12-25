"""Phonetic and fuzzy matching helpers shared by NL meal parsing and catalog search."""

import difflib
import re
from collections.abc import Sequence
from typing import Protocol


class MatchableFood(Protocol):
    """Minimal read interface required to match a food by canonical name or aliases."""

    @property
    def canonical_name(self) -> str: ...

    @property
    def aliases(self) -> Sequence[str]: ...


def clean_food_text(raw: str) -> str:
    """Normalize raw food text to lowercase alphanumeric tokens."""
    return " ".join(re.sub(r"[^a-z0-9./_\s]", " ", raw.lower()).split())


def phonetic_food_key(raw: str) -> str:
    """Build Indian-transliteration-aware phonetic key for fuzzy food matching."""
    s = clean_food_text(raw).replace(" ", "")
    for src, dst in (
        ("aa", "a"), ("ee", "i"), ("oo", "u"),
        ("ph", "f"), ("bh", "b"), ("dh", "d"),
        ("kh", "k"), ("th", "t"), ("sh", "s"),
    ):
        s = s.replace(src, dst)
    return re.sub(r"([a-z])\1+", r"\1", s)


def score_food_candidate(query: str, candidate: str) -> float:
    """Score query similarity against a canonical name or alias in [0.0, 1.0]."""
    q_clean = clean_food_text(query)
    c_clean = clean_food_text(candidate)
    if not q_clean or not c_clean:
        return 0.0
    if q_clean == c_clean:
        return 1.0
    q_tokens = set(q_clean.split())
    c_tokens = set(c_clean.split())
    if q_tokens <= c_tokens:
        return round(min(0.95, 0.84 + 0.11 * (len(q_tokens) / max(1, len(c_tokens)))), 3)
    seq_score = difflib.SequenceMatcher(None, q_clean, c_clean).ratio()
    phon_score = difflib.SequenceMatcher(None, phonetic_food_key(q_clean), phonetic_food_key(c_clean)).ratio()
    overlap = len(q_tokens & c_tokens) / max(1, len(q_tokens | c_tokens))
    return round(max(seq_score, phon_score * 0.96, overlap * 0.9), 3)


def match_food_entry[T: MatchableFood](
    query: str, catalog: Sequence[T], *, min_score: float = 0.72
) -> tuple[T | None, float]:
    """Return best matching catalog item above threshold, or (None, best_score)."""
    q_clean = clean_food_text(query)
    best_entry: T | None = None
    best_score = 0.0
    for entry in catalog:
        canon_score = score_food_candidate(query, entry.canonical_name)
        alias_score = max(
            (score_food_candidate(query, a) for a in entry.aliases),
            default=0.0,
        )
        entry_score = max(canon_score, alias_score)
        if q_clean and canon_score >= min_score:
            canon_clean = clean_food_text(entry.canonical_name)
            if canon_clean.startswith(f"{q_clean} ") and entry_score < 0.99:
                entry_score = round(min(0.98, max(entry_score, canon_score + 0.015)), 3)
        if entry_score > best_score:
            best_score = entry_score
            best_entry = entry
    if best_score < min_score:
        return None, best_score
    return best_entry, best_score
