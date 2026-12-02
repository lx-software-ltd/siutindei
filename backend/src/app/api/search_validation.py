"""Search query parameter validation."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import NamedTuple

from app.api.admin_validators import _validate_language_code
from app.exceptions import ValidationError
from app.services.listing_kinds import KINDS
from app.services.schedule_dates import parse_schedule_date

_VIEWS = frozenset({"card", "full"})
_SORTS = frozenset({"mixed", "time", "price"})
_MIN_QUERY_LENGTH = 2
_MAX_QUERY_LENGTH = 100


class SearchQueryValidation(NamedTuple):
    """Validated search query values that are not plain filter numbers."""

    languages: list[str]
    text_query: str | None
    view: str
    include_incomplete: bool


class SearchRefinements(NamedTuple):
    """Validated optional refinements: Hong Kong days, trial, price, sort."""

    days_of_week_hkt: tuple[int, ...]
    free_trial: bool
    class_price_max: Decimal | None
    sort: str
    include_total: bool


class ListingFilters(NamedTuple):
    """Validated kind, age range, and parent-verified filters."""

    kinds: tuple[str, ...]
    age_min: int | None
    age_max: int | None
    verified: bool


def validate_search_query_params(
    *,
    age: int | None,
    day_of_week_utc: int | None,
    start_minutes_utc: int | None,
    end_minutes_utc: int | None,
    price_min: Decimal | None,
    price_max: Decimal | None,
    languages: list[str],
    limit: int,
    q: str | None = None,
    view: str | None = None,
    include_incomplete: str | None = None,
) -> SearchQueryValidation:
    """Validate search filters against the OpenAPI contract."""

    if age is not None and age < 0:
        raise ValidationError("age must be >= 0", field="age")

    if day_of_week_utc is not None and not 0 <= day_of_week_utc <= 6:
        raise ValidationError(
            "day_of_week_utc must be between 0 and 6",
            field="day_of_week_utc",
        )

    if start_minutes_utc is not None and not 0 <= start_minutes_utc <= 1439:
        raise ValidationError(
            "start_minutes_utc must be between 0 and 1439",
            field="start_minutes_utc",
        )

    if end_minutes_utc is not None and not 0 <= end_minutes_utc <= 1439:
        raise ValidationError(
            "end_minutes_utc must be between 0 and 1439",
            field="end_minutes_utc",
        )

    if (
        start_minutes_utc is not None
        and end_minutes_utc is not None
        and start_minutes_utc >= end_minutes_utc
    ):
        raise ValidationError(
            "start_minutes_utc must be less than end_minutes_utc",
            field="start_minutes_utc",
        )

    if price_min is not None and price_min < 0:
        raise ValidationError("price_min must be >= 0", field="price_min")

    if price_max is not None and price_max < 0:
        raise ValidationError("price_max must be >= 0", field="price_max")

    if price_min is not None and price_max is not None and price_min > price_max:
        raise ValidationError(
            "price_min must be less than or equal to price_max",
            field="price_min",
        )

    if limit < 1 or limit > 200:
        raise ValidationError("limit must be between 1 and 200", field="limit")

    validated_languages: list[str] = []
    for index, language in enumerate(languages):
        code = _validate_language_code(language, f"language[{index}]")
        if code not in validated_languages:
            validated_languages.append(code)

    return SearchQueryValidation(
        languages=validated_languages,
        text_query=_validate_text_query(q),
        view=_validate_view(view),
        include_incomplete=_validate_flag(include_incomplete, "include_incomplete"),
    )


def validate_search_refinements(
    *,
    days_of_week_hkt: list[int | None],
    free_trial: str | None,
    class_price_max: Decimal | None,
    sort: str | None,
    include_total: str | None,
) -> SearchRefinements:
    """Validate the optional refinement parameters."""

    if class_price_max is not None and class_price_max < 0:
        raise ValidationError("class_price_max must be >= 0", field="class_price_max")

    hk_days: set[int] = set()
    for day in days_of_week_hkt:
        if day is None or not 0 <= day <= 6:
            raise ValidationError(
                "day_of_week_hkt must be between 0 and 6",
                field="day_of_week_hkt",
            )
        hk_days.add(day)

    return SearchRefinements(
        days_of_week_hkt=tuple(sorted(hk_days)),
        free_trial=_validate_flag(free_trial, "free_trial"),
        class_price_max=class_price_max,
        sort=_validate_sort(sort),
        include_total=_validate_flag(include_total, "include_total"),
    )


def validate_listing_filters(
    *,
    kinds: list[str],
    age: int | None,
    age_min: int | None,
    age_max: int | None,
    verified: str | None,
) -> ListingFilters:
    """Validate ``kind``, ``age_min``, ``age_max``, and ``verified``.

    ``kind`` values are comma-separated and may repeat. ``age`` is one
    age; ``age_min`` and ``age_max`` are a range, so the two forms cannot
    be mixed.
    """

    if age is not None and (age_min is not None or age_max is not None):
        raise ValidationError(
            "age cannot be combined with age_min or age_max",
            field="age",
        )
    if age_min is not None and age_min < 0:
        raise ValidationError("age_min must be >= 0", field="age_min")
    if age_max is not None and age_max < 0:
        raise ValidationError("age_max must be >= 0", field="age_max")
    if age_min is not None and age_max is not None and age_min > age_max:
        raise ValidationError(
            "age_min must be less than or equal to age_max",
            field="age_min",
        )

    return ListingFilters(
        kinds=_validate_kinds(kinds),
        age_min=age_min,
        age_max=age_max,
        verified=_validate_flag(verified, "verified"),
    )


def validate_date_window(
    date_from: str | None, date_to: str | None
) -> tuple[date | None, date | None]:
    """Parse ``date_from`` and ``date_to``, Hong Kong calendar days."""
    start = parse_schedule_date(date_from, "date_from")
    end = parse_schedule_date(date_to, "date_to")
    if start is not None and end is not None and start > end:
        raise ValidationError(
            "date_from must be on or before date_to",
            field="date_from",
        )
    return start, end


def _validate_kinds(values: list[str]) -> tuple[str, ...]:
    """Requested kinds in ``KINDS`` order, so equal requests compare equal."""
    requested: set[str] = set()
    for value in values:
        for part in value.split(","):
            kind = part.strip()
            if not kind:
                continue
            if kind not in KINDS:
                raise ValidationError(
                    "kind must be one of: " + ", ".join(KINDS),
                    field="kind",
                )
            requested.add(kind)
    return tuple(kind for kind in KINDS if kind in requested)


def _validate_text_query(q: str | None) -> str | None:
    if q is None:
        return None
    text = q.strip()
    if not text:
        return None
    if len(text) < _MIN_QUERY_LENGTH:
        raise ValidationError("q must be at least 2 characters", field="q")
    if len(text) > _MAX_QUERY_LENGTH:
        raise ValidationError("q must be at most 100 characters", field="q")
    return text


def _validate_flag(value: str | None, field: str) -> bool:
    if value is None or value.strip() == "":
        return False
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes"}:
        return True
    if normalized in {"0", "false", "no"}:
        return False
    raise ValidationError(f"{field} must be a boolean", field=field)


def _validate_sort(sort: str | None) -> str:
    if sort is None or sort.strip() == "":
        return "mixed"
    if sort not in _SORTS:
        raise ValidationError("sort must be mixed, time, or price", field="sort")
    return sort


def _validate_view(view: str | None) -> str:
    if view is None or view == "":
        return "full"
    if view not in _VIEWS:
        raise ValidationError("view must be card or full", field="view")
    return view
