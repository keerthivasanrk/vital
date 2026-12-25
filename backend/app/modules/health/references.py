"""Traceable scientific & behavioural reference registry for VITAL calculation rules."""

from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.health.models import SourceRegistry
from app.modules.health.references_data import (
    SCIENTIFIC_REFERENCES,
    ScientificReferenceEntry,
)

__all__ = [
    "SCIENTIFIC_REFERENCES",
    "SCIENTIFIC_REFERENCES_BY_ID",
    "SCIENTIFIC_REFERENCE_IDS",
    "ScientificReferenceEntry",
    "list_source_registry",
    "sync_source_registry",
]

SCIENTIFIC_REFERENCE_IDS: Final[frozenset[str]] = frozenset(
    entry["id"] for entry in SCIENTIFIC_REFERENCES
)
SCIENTIFIC_REFERENCES_BY_ID: Final[dict[str, ScientificReferenceEntry]] = {
    entry["id"]: entry for entry in SCIENTIFIC_REFERENCES
}

_SYNCED_META_FIELDS: Final[tuple[str, ...]] = (
    "org",
    "title",
    "publication_year",
    "url",
    "version",
    "licence",
    "intended_population",
    "mapped_rule",
    "evidence_limitation",
    "last_verified_at",
    "is_active",
)


def sync_source_registry(db: Session, *, commit: bool = True) -> list[SourceRegistry]:
    """Idempotently upsert SCIENTIFIC_REFERENCES into the source_registry DB table."""
    existing = {row.id: row for row in db.scalars(select(SourceRegistry)).all()}
    changed = False
    ordered_rows: list[SourceRegistry] = []
    for entry in SCIENTIFIC_REFERENCES:
        row = existing.get(entry["id"])
        if row is None:
            row = SourceRegistry(
                id=entry["id"],
                org=entry["org"],
                title=entry["title"],
                publication_year=entry["publication_year"],
                url=entry["url"],
                version=entry["version"],
                licence=entry["licence"],
                intended_population=entry["intended_population"],
                mapped_rule=entry["mapped_rule"],
                evidence_limitation=entry["evidence_limitation"],
                last_verified_at=entry["last_verified_at"],
                reviewer=entry["reviewer"],
                review_status=entry["review_status"],
                review_notes=entry["review_notes"],
                is_active=entry["is_active"],
            )
            db.add(row)
            changed = True
        else:
            for field_name in _SYNCED_META_FIELDS:
                target_val = entry[field_name]
                if getattr(row, field_name) != target_val:
                    setattr(row, field_name, target_val)
                    changed = True
            if row.review_status == "pending_clinical_signoff":
                for rev_field in ("reviewer", "review_notes"):
                    if getattr(row, rev_field) != entry[rev_field]:
                        setattr(row, rev_field, entry[rev_field])
                        changed = True
        ordered_rows.append(row)

    if changed and commit:
        db.commit()
    elif changed:
        db.flush()
    return ordered_rows


def _serialize_source_row(row: SourceRegistry) -> dict[str, Any]:
    static_entry = SCIENTIFIC_REFERENCES_BY_ID.get(row.id)
    return {
        "id": row.id,
        "org": row.org,
        "title": row.title,
        "source": static_entry["source"] if static_entry else row.title,
        "url": row.url,
        "publication_year": row.publication_year,
        "version": row.version,
        "licence": row.licence,
        "intended_population": row.intended_population,
        "mapped_rule": row.mapped_rule,
        "evidence_limitation": row.evidence_limitation,
        "last_verified_at": row.last_verified_at,
        "reviewer": row.reviewer,
        "review_status": row.review_status,
        "review_notes": row.review_notes,
        "is_active": row.is_active,
    }


def list_source_registry(db: Session) -> list[dict[str, Any]]:
    """Sync and read all scientific references from source_registry."""
    rows = sync_source_registry(db, commit=True)
    return [_serialize_source_row(row) for row in rows if row.is_active]
