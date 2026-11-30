"""Activity-related models."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING

import sqlalchemy as sa
from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, INT4RANGE, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import TIMESTAMP

from app.db.base import Base
from app.db.models.enums import PricingType, ScheduleType

if TYPE_CHECKING:
    from app.db.models.activity_category import ActivityCategory
    from app.db.models.location import Location
    from app.db.models.organization import Organization


class Activity(Base):
    """Activity offered by an organization."""

    __tablename__ = "activities"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    org_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    category_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("activity_categories.id", ondelete="RESTRICT"),
        nullable=False,
        comment="FK to activity_categories",
    )
    name: Mapped[str] = mapped_column(Text(), nullable=False)
    description: Mapped[str | None] = mapped_column(Text(), nullable=True)
    name_translations: Mapped[dict[str, str]] = mapped_column(
        sa.dialects.postgresql.JSONB(),
        nullable=False,
        default=dict,
        server_default=text("'{}'::jsonb"),
        comment="Language map for non-English name translations",
    )
    description_translations: Mapped[dict[str, str]] = mapped_column(
        sa.dialects.postgresql.JSONB(),
        nullable=False,
        default=dict,
        server_default=text("'{}'::jsonb"),
        comment="Language map for non-English description translations",
    )
    source_url: Mapped[str | None] = mapped_column(Text(), nullable=True)
    source_note: Mapped[str | None] = mapped_column(Text(), nullable=True)
    source_category_name: Mapped[str | None] = mapped_column(
        Text(),
        nullable=True,
    )
    age_range: Mapped[object] = mapped_column(INT4RANGE(), nullable=False)
    kind: Mapped[str] = mapped_column(
        Text(),
        nullable=False,
        default="class",
        server_default=text("'class'"),
        comment="Listing kind: decides what the card and page show",
    )
    facts: Mapped[dict[str, bool]] = mapped_column(
        sa.dialects.postgresql.JSONB(),
        nullable=False,
        default=dict,
        server_default=text("'{}'::jsonb"),
        comment="Parent-checked facts: true seen, false seen missing",
    )
    tile_media_url: Mapped[str | None] = mapped_column(
        Text(),
        nullable=True,
        comment="Pinned tile photo. One of the organisation media URLs, not the logo.",
    )
    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True),
        nullable=False,
        server_default=text("now()"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        TIMESTAMP(timezone=True),
        nullable=False,
        server_default=text("now()"),
    )
    version: Mapped[int] = mapped_column(
        Integer(),
        nullable=False,
        default=1,
        server_default=text("1"),
    )

    organization: Mapped[Organization] = relationship(back_populates="activities")
    category: Mapped[ActivityCategory] = relationship(back_populates="activities")
    locations: Mapped[list[ActivityLocation]] = relationship(
        back_populates="activity",
        cascade="all, delete-orphan",
    )
    pricing: Mapped[list[ActivityPricing]] = relationship(
        back_populates="activity",
        cascade="all, delete-orphan",
    )
    schedules: Mapped[list[ActivitySchedule]] = relationship(
        back_populates="activity",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        CheckConstraint(
            "kind IN ('class', 'camp', 'place', 'preschool', 'eat')",
            name="activities_kind_check",
        ),
        CheckConstraint(
            "jsonb_typeof(facts) = 'object'",
            name="activities_facts_object_check",
        ),
        CheckConstraint(
            "lower(age_range) >= 0 AND lower(age_range) <= 18 "
            "AND upper(age_range) <= 19",
            name="activities_age_range_check",
        ),
        Index("activities_kind_idx", "kind"),
    )


class ActivityLocation(Base):
    """Association between activities and locations."""

    __tablename__ = "activity_locations"

    activity_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("activities.id", ondelete="CASCADE"),
        primary_key=True,
    )
    location_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("locations.id", ondelete="CASCADE"),
        primary_key=True,
    )

    activity: Mapped[Activity] = relationship(back_populates="locations")
    location: Mapped[Location] = relationship()


class ActivityPricing(Base):
    """Pricing for an activity at a specific location."""

    __tablename__ = "activity_pricing"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    activity_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("activities.id", ondelete="CASCADE"),
        nullable=False,
    )
    location_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("locations.id", ondelete="CASCADE"),
        nullable=False,
    )
    pricing_type: Mapped[PricingType] = mapped_column(
        sa.Enum(
            PricingType,
            name="pricing_type",
            values_callable=lambda x: [e.value for e in x],
        ),
        nullable=False,
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    amount_max: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    currency: Mapped[str] = mapped_column(Text(), nullable=False, server_default="HKD")
    sessions_count: Mapped[int | None] = mapped_column(Integer(), nullable=True)
    free_trial_class_offered: Mapped[bool] = mapped_column(
        sa.Boolean(),
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    version: Mapped[int] = mapped_column(
        Integer(),
        nullable=False,
        default=1,
        server_default=text("1"),
    )

    __table_args__ = (
        CheckConstraint(
            "(pricing_type <> 'per_sessions') OR "
            "(sessions_count IS NOT NULL AND sessions_count > 0)",
            name="pricing_sessions_count_check",
        ),
        CheckConstraint(
            "(pricing_type = 'free' AND amount_max IS NULL) OR "
            "(pricing_type <> 'free' AND (amount_max IS NULL OR amount_max > amount))",
            name="pricing_amount_max_check",
        ),
    )

    activity: Mapped[Activity] = relationship(back_populates="pricing")
    location: Mapped[Location] = relationship(back_populates="activity_pricing")


class ActivitySchedule(Base):
    """Schedule definition for an activity at a location."""

    __tablename__ = "activity_schedule"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    activity_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("activities.id", ondelete="CASCADE"),
        nullable=False,
    )
    location_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("locations.id", ondelete="CASCADE"),
        nullable=False,
    )
    schedule_type: Mapped[ScheduleType] = mapped_column(
        sa.Enum(
            ScheduleType,
            name="schedule_type",
            values_callable=lambda x: [e.value for e in x],
        ),
        nullable=False,
    )
    languages: Mapped[list[str]] = mapped_column(
        ARRAY(Text()),
        nullable=False,
        server_default=text("'{}'::text[]"),
    )
    version: Mapped[int] = mapped_column(
        Integer(),
        nullable=False,
        default=1,
        server_default=text("1"),
    )
    starts_on: Mapped[date | None] = mapped_column(
        sa.Date(),
        nullable=True,
        comment="First day of a dated session, Hong Kong calendar",
    )
    ends_on: Mapped[date | None] = mapped_column(
        sa.Date(),
        nullable=True,
        comment="Last day of a dated session, Hong Kong calendar",
    )

    __table_args__ = (
        CheckConstraint(
            "schedule_type = 'weekly'",
            name="schedule_type_weekly_only",
        ),
        CheckConstraint(
            "(starts_on IS NULL AND ends_on IS NULL) OR "
            "(starts_on IS NOT NULL AND ends_on IS NOT NULL AND ends_on >= starts_on)",
            name="schedule_dates_check",
        ),
        Index(
            "schedule_unique_activity_location_languages_start",
            "activity_id",
            "location_id",
            "languages",
            "starts_on",
            unique=True,
            postgresql_nulls_not_distinct=True,
        ),
        Index(
            "activity_schedule_ends_on_idx",
            "ends_on",
            postgresql_where=text("ends_on IS NOT NULL"),
        ),
    )

    activity: Mapped[Activity] = relationship(back_populates="schedules")
    location: Mapped[Location] = relationship(back_populates="activity_schedules")
    entries: Mapped[list[ActivityScheduleEntry]] = relationship(
        back_populates="schedule",
        cascade="all, delete-orphan",
        order_by=(
            "ActivityScheduleEntry.day_of_week_utc, "
            "ActivityScheduleEntry.start_minutes_utc, "
            "ActivityScheduleEntry.id"
        ),
    )


class ActivityScheduleEntry(Base):
    """Weekly schedule entry for a schedule definition."""

    __tablename__ = "activity_schedule_entries"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    schedule_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("activity_schedule.id", ondelete="CASCADE"),
        nullable=False,
    )
    day_of_week_utc: Mapped[int] = mapped_column(SmallInteger(), nullable=False)
    start_minutes_utc: Mapped[int] = mapped_column(Integer(), nullable=False)
    end_minutes_utc: Mapped[int] = mapped_column(Integer(), nullable=False)

    schedule: Mapped[ActivitySchedule] = relationship(back_populates="entries")

    __table_args__ = (
        CheckConstraint(
            "day_of_week_utc BETWEEN 0 AND 6",
            name="schedule_entry_day_range",
        ),
        CheckConstraint(
            "start_minutes_utc BETWEEN 0 AND 1439",
            name="schedule_entry_start_minutes_range",
        ),
        CheckConstraint(
            "end_minutes_utc BETWEEN 0 AND 1439",
            name="schedule_entry_end_minutes_range",
        ),
        CheckConstraint(
            "start_minutes_utc != end_minutes_utc",
            name="schedule_entry_minutes_order",
        ),
        UniqueConstraint(
            "schedule_id",
            "day_of_week_utc",
            "start_minutes_utc",
            "end_minutes_utc",
            name="schedule_entry_unique",
        ),
        Index(
            "activity_schedule_entries_order_idx",
            "schedule_id",
            "day_of_week_utc",
            "start_minutes_utc",
            "id",
        ),
    )
