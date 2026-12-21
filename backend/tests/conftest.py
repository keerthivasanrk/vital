"""Pytest fixtures for isolated in-memory/temp-file SQLite VITAL backend tests."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import app.models  # noqa: F401
from app.core.database import Base, get_db
from app.core.storage import storage
from app.main import app


@pytest.fixture()
def test_db_session(tmp_path: Path):
    db_file = tmp_path / "test_vital.db"
    test_engine = create_engine(
        f"sqlite:///{db_file}", connect_args={"check_same_thread": False}, future=True
    )
    TestingSessionLocal = sessionmaker(
        bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    Base.metadata.create_all(bind=test_engine)
    storage.base_path = tmp_path / "storage"

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestingSessionLocal() as session:
        yield session, TestingSessionLocal
    app.dependency_overrides.clear()
    test_engine.dispose()


@pytest.fixture()
def client(test_db_session):
    with TestClient(app) as c:
        yield c

