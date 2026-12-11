"""Pytest configuration and fixtures for backend tests.

This module provides shared fixtures for testing the backend application,
including database sessions, sample data factories, and mock services.
"""

from __future__ import annotations

import os
import sys
from collections.abc import Generator
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

import pytest

# Add backend source to path for imports. The copied mail kit imports itself
# as mail_kit, so the app directory must be on the path as well.
_BACKEND_SRC = Path(__file__).resolve().parents[1] / "backend" / "src"
sys.path.insert(0, str(_BACKEND_SRC))
sys.path.insert(0, str(_BACKEND_SRC / "app"))


# --- Database Fixtures ---


def _required_test_database_url() -> str:
    """PostgreSQL URL for the suite. SQLite is not a fallback."""
    url = os.getenv("TEST_DATABASE_URL", "").strip()
    if not url:
        raise pytest.UsageError(
            "TEST_DATABASE_URL is unset. Set "
            "TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/backend_test "
            "and PYTHONPATH=backend/src:backend from the repo root."
        )
    if url.startswith("sqlite"):
        raise pytest.UsageError(
            "SQLite is not supported. Set "
            "TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/backend_test"
        )
    return url


@pytest.fixture(autouse=True)
def _clear_search_region_cache() -> Generator[None, None, None]:
    """Drop a cached region map without importing the search module early."""
    import sys

    module = sys.modules.get("app.api.search")
    if module is not None:
        module.clear_region_area_cache()
    yield
    module = sys.modules.get("app.api.search")
    if module is not None:
        module.clear_region_area_cache()


@pytest.fixture(scope="session")
def test_database_url() -> str:
    """PostgreSQL URL from TEST_DATABASE_URL."""
    return _required_test_database_url()


@pytest.fixture(scope="session")
def test_engine(test_database_url: str):
    """Create a test database engine and schema.

    This fixture creates all tables at the start of the test session
    and tears them down at the end.
    """
    from app.db.base import Base
    from sqlalchemy import create_engine

    engine = create_engine(
        test_database_url,
        echo=os.getenv("TEST_SQL_ECHO", "").lower() == "true",
    )

    # Create all tables
    Base.metadata.create_all(engine)

    yield engine

    from sqlalchemy import text

    with engine.begin() as connection:
        connection.execute(text("DROP VIEW IF EXISTS v_catalog_health"))
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def db_session(test_engine) -> Generator:
    """Create a test database session with automatic rollback.

    The session joins the connection through a SAVEPOINT. ``commit()`` and
    ``rollback()`` inside a test stay inside that savepoint, and this fixture
    rolls back the outer transaction afterwards.
    """
    from sqlalchemy.orm import Session

    connection = test_engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

    yield session

    session.close()
    transaction.rollback()
    connection.close()


# --- Sample Data Factories ---


@pytest.fixture
def sample_organization_data() -> dict:
    """Sample data for creating an organization."""
    return {
        "name": "Test Organization",
        "description": "A test organization for unit tests",
        "manager_id": "00000000-0000-0000-0000-000000000001",
    }


@pytest.fixture
def sample_organization(db_session, sample_organization_data):
    """Create a sample organization in the test database."""
    from app.db.models import Organization

    org = Organization(**sample_organization_data)
    db_session.add(org)
    db_session.flush()
    return org


@pytest.fixture
def sample_activity_category(db_session):
    """Create a sample activity category in the test database."""
    from app.db.models import ActivityCategory

    category = ActivityCategory(name="Test Sport Category", display_order=0)
    db_session.add(category)
    db_session.flush()
    return category


@pytest.fixture
def sample_geographic_area(db_session):
    """Create a sample geographic district area in the test database."""
    from app.db.models import GeographicArea

    area = GeographicArea(
        name="Test Import District",
        level="district",
        active=True,
    )
    db_session.add(area)
    db_session.flush()
    return area


@pytest.fixture
def sample_location_data(sample_organization, sample_geographic_area) -> dict:
    """Sample data for creating a location."""
    return {
        "org_id": sample_organization.id,
        "area_id": sample_geographic_area.id,
        "address": "123 Test Street",
        "lat": Decimal("22.282667"),
        "lng": Decimal("114.158167"),
    }


@pytest.fixture
def sample_location(db_session, sample_location_data):
    """Create a sample location in the test database."""
    from app.db.models import Location

    location = Location(**sample_location_data)
    db_session.add(location)
    db_session.flush()
    return location


@pytest.fixture
def sample_activity_data(sample_organization, sample_activity_category) -> dict:
    """Sample data for creating an activity."""
    from psycopg.types.range import Range

    return {
        "org_id": sample_organization.id,
        "category_id": sample_activity_category.id,
        "name": "Swimming Class",
        "description": "Learn to swim in our heated pool",
        "age_range": Range(5, 12, bounds="[]"),
    }


@pytest.fixture
def sample_activity(db_session, sample_activity_data):
    """Create a sample activity in the test database."""
    from app.db.models import Activity

    activity = Activity(**sample_activity_data)
    db_session.add(activity)
    db_session.flush()
    return activity


@pytest.fixture
def sample_pricing_data(sample_activity, sample_location) -> dict:
    """Sample data for creating activity pricing."""
    from app.db.models import PricingType

    return {
        "activity_id": sample_activity.id,
        "location_id": sample_location.id,
        "pricing_type": PricingType.PER_CLASS,
        "amount": Decimal("150.00"),
        "currency": "HKD",
    }


@pytest.fixture
def sample_pricing(db_session, sample_pricing_data):
    """Create sample pricing in the test database."""
    from app.db.models import ActivityPricing

    pricing = ActivityPricing(**sample_pricing_data)
    db_session.add(pricing)
    db_session.flush()
    return pricing


@pytest.fixture
def sample_schedule_data(sample_activity, sample_location) -> dict:
    """Sample data for creating an activity schedule."""
    from app.db.models import ActivityScheduleEntry, ScheduleType

    return {
        "activity_id": sample_activity.id,
        "location_id": sample_location.id,
        "schedule_type": ScheduleType.WEEKLY,
        "languages": ["en", "zh"],
        "entries": [
            ActivityScheduleEntry(
                day_of_week_utc=1,  # Monday
                start_minutes_utc=600,  # 10:00 AM
                end_minutes_utc=660,  # 11:00 AM
            )
        ],
    }


@pytest.fixture
def sample_schedule(db_session, sample_schedule_data):
    """Create a sample schedule in the test database."""
    from app.db.models import ActivitySchedule

    schedule = ActivitySchedule(**sample_schedule_data)
    db_session.add(schedule)
    db_session.flush()
    return schedule


# --- API Event Fixtures ---


@pytest.fixture
def api_gateway_event() -> dict:
    """Base API Gateway event structure."""
    return {
        "httpMethod": "GET",
        "path": "/v1/activities/search",
        "queryStringParameters": {},
        "multiValueQueryStringParameters": {},
        "headers": {},
        "requestContext": {
            "requestId": str(uuid4()),
            "authorizer": {},
        },
        "body": None,
        "isBase64Encoded": False,
    }


@pytest.fixture
def admin_api_event(api_gateway_event) -> dict:
    """API Gateway event with admin authorization."""
    event = api_gateway_event.copy()
    event["requestContext"] = {
        "requestId": str(uuid4()),
        "authorizer": {
            "claims": {
                "cognito:groups": "admin,staff",
                "sub": str(uuid4()),
                "email": "admin@example.com",
            },
        },
    }
    return event


# --- Mock Fixtures ---


@pytest.fixture
def mock_boto3_client(mocker):
    """Mock boto3 client for AWS service calls."""
    mock = mocker.patch("boto3.client")
    return mock


# --- Utility Functions ---


def make_search_filters(**kwargs) -> dict:
    """Create search filter kwargs with defaults."""
    defaults = {
        "age": None,
        "area_id": None,
        "pricing_type": None,
        "price_min": None,
        "price_max": None,
        "schedule_type": None,
        "day_of_week_utc": None,
        "day_of_month": None,
        "start_minutes_utc": None,
        "end_minutes_utc": None,
        "start_at_utc": None,
        "end_at_utc": None,
        "languages": (),
        "cursor": None,
        "limit": 50,
    }
    defaults.update(kwargs)
    return defaults
