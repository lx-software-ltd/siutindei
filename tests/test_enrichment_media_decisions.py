"""Picture apply and dismiss can be flipped, including from the gallery."""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from app.api.admin_resource_organization import _update_organization
from app.db.models.org_enrichment import OrgEnrichmentRun
from app.db.repositories import OrganizationRepository
from app.services.enrichment.apply import apply_proposals, dismiss_proposals
from app.services.enrichment.store import save_proposals
from test_org_enrichment import _org, _proposal, _read_enrichment

STORED = "https://cdn.example/stored.jpg"
OTHER = "https://cdn.example/keep.jpg"
SOURCE = {"source_url": "https://ok.test/photo.jpg"}


def _copy(_url: str, _org_id: str) -> str:
    return STORED


def _digest(proposed: dict) -> str:
    return hashlib.sha256(
        json.dumps(proposed, sort_keys=True, default=str).encode("utf-8")
    ).hexdigest()


def _ready(session, org, **fields) -> OrgEnrichmentRun:
    run = OrgEnrichmentRun(
        org_id=org.id,
        status="ready",
        seed_url="https://ok.test/",
        **fields,
    )
    session.add(run)
    session.flush()
    return run


def test_applied_picture_can_be_dismissed_and_applied_again(db_session) -> None:
    org = _org(db_session, website="https://ok.test", media_urls=[OTHER])
    run = _ready(db_session, org)
    picture = _proposal(
        run,
        section="Media",
        kind="add_media",
        label="Photo",
        proposed_value={**SOURCE, "logo": True},
        proposed_hash=_digest(SOURCE),
    )
    note = _proposal(
        run,
        field="description",
        label="Description",
        proposed_value={"description": "Saturday art class for children."},
        proposed_hash="hash-applied-note",
        status="applied",
    )
    db_session.add_all([picture, note])
    db_session.flush()

    applied, _quality = apply_proposals(
        db_session,
        org.id,
        [str(picture.id)],
        {},
        user_id="admin",
        request_id="req-apply-photo",
        copy_image=_copy,
    )
    assert applied[0]["status"] == "applied"
    assert picture.proposed_hash == _digest(SOURCE)
    assert picture.proposed_value["stored_url"] == STORED
    assert org.logo_media_url == STORED
    assert STORED in list(org.media_urls or [])
    org.logo_transparent = True

    refused = dismiss_proposals(
        db_session,
        org.id,
        [str(note.id)],
        user_id="admin",
    )
    assert refused == [{"id": str(note.id), "status": "error", "error": "not pending"}]
    assert note.status == "applied"

    dismissed = dismiss_proposals(
        db_session,
        org.id,
        [str(picture.id)],
        user_id="admin",
    )
    assert dismissed == [{"id": str(picture.id), "status": "dismissed"}]
    assert picture.status == "dismissed"
    assert list(org.media_urls or []) == [OTHER]
    assert org.logo_media_url in (None, "")
    assert org.logo_transparent is False
    later = _ready(db_session, org)
    assert (
        save_proposals(
            db_session,
            later,
            [
                {
                    "section": "Media",
                    "kind": "add_media",
                    "label": "Photo",
                    "current": None,
                    "proposed": SOURCE,
                    "confidence": 0.9,
                    "evidence": [],
                }
            ],
            min_confidence=Decimal("0.5"),
        )
        == 0
    )

    again, _quality = apply_proposals(
        db_session,
        org.id,
        [str(picture.id)],
        {},
        user_id="admin",
        request_id="req-reapply-photo",
        copy_image=_copy,
    )
    assert again[0]["status"] == "applied"
    assert picture.status == "applied"
    assert STORED in list(org.media_urls or [])
    assert (
        save_proposals(
            db_session,
            later,
            [
                {
                    "section": "Media",
                    "kind": "add_media",
                    "label": "Photo",
                    "current": None,
                    "proposed": SOURCE,
                    "confidence": 0.9,
                    "evidence": [],
                }
            ],
            min_confidence=Decimal("0.5"),
        )
        == 1
    )


def test_dismissing_one_copy_dismisses_the_same_address(db_session) -> None:
    org = _org(db_session, website="https://ok.test", media_urls=[STORED, OTHER])
    run = _ready(db_session, org)
    first = _proposal(
        run,
        section="Media",
        kind="add_media",
        label="Photo",
        proposed_value={**SOURCE, "stored_url": STORED},
        proposed_hash="hash-copy-a",
        status="applied",
    )
    second = _proposal(
        run,
        section="Media",
        kind="add_media",
        label="Photo again",
        proposed_value={**SOURCE, "stored_url": STORED},
        proposed_hash="hash-copy-b",
        status="applied",
    )
    db_session.add_all([first, second])
    db_session.flush()
    dismiss_proposals(db_session, org.id, [str(first.id)], user_id="admin")
    assert first.status == "dismissed"
    assert second.status == "dismissed"
    assert list(org.media_urls or []) == [OTHER]


def test_removing_the_stored_picture_marks_the_proposal_dismissed(db_session) -> None:
    org = _org(db_session, website="https://ok.test", media_urls=[STORED, OTHER])
    run = _ready(db_session, org)
    picture = _proposal(
        run,
        section="Media",
        kind="add_media",
        label="Photo",
        proposed_value={**SOURCE, "stored_url": STORED},
        proposed_hash="hash-gallery-photo",
        status="applied",
    )
    kept = _proposal(
        run,
        section="Media",
        kind="add_media",
        label="Other",
        proposed_value={"source_url": "https://ok.test/keep.jpg", "stored_url": OTHER},
        proposed_hash="hash-gallery-other",
        status="applied",
    )
    db_session.add_all([picture, kept])
    db_session.flush()
    _update_organization(
        OrganizationRepository(db_session),
        org,
        {"media_urls": [OTHER]},
    )
    assert picture.status == "dismissed"
    assert kept.status == "applied"
    assert STORED not in list(org.media_urls or [])


def test_read_shows_an_older_picture_after_it_leaves_the_gallery(
    db_session, monkeypatch
) -> None:
    org = _org(db_session, website="https://ok.test", media_urls=[STORED])
    old = _ready(
        db_session,
        org,
        created_at=datetime.now(UTC) - timedelta(days=2),
    )
    latest = _ready(
        db_session,
        org,
        created_at=datetime.now(UTC) - timedelta(hours=1),
    )
    picture = _proposal(
        old,
        section="Media",
        kind="add_media",
        label="Photo then",
        proposed_value={**SOURCE, "stored_url": STORED},
        proposed_hash="hash-old-applied",
        status="applied",
        decided_at=datetime.now(UTC) - timedelta(days=2),
    )
    note = _proposal(
        latest,
        field="description",
        label="Description",
        proposed_value={"description": "Saturday art class for children."},
        proposed_hash="hash-current-note",
    )
    db_session.add_all([picture, note])
    db_session.flush()
    before = [
        row["label"]
        for row in _read_enrichment(db_session, monkeypatch, org.id)["proposals"]
    ]
    assert before == ["Description"]
    _update_organization(
        OrganizationRepository(db_session),
        org,
        {"media_urls": []},
    )
    body = _read_enrichment(db_session, monkeypatch, org.id)
    found = {row["label"]: row["status"] for row in body["proposals"]}
    assert found["Photo then"] == "dismissed"
    assert found["Description"] == "pending"


def test_applied_leaflet_is_removed_and_cannot_be_applied(
    db_session, monkeypatch
) -> None:
    org = _org(db_session, website="https://ok.test")
    key = f"organizations/{org.id}/leaflets/photo.jpg"
    stored = f"https://cdn.example/{key}"
    org.media_urls = [stored, OTHER]
    run = _ready(db_session, org, source="leaflet")
    picture = _proposal(
        run,
        section="Media",
        kind="add_media",
        label="Leaflet photo",
        proposed_value={
            "source_url": stored,
            "leaflet": True,
            "object_key": key,
            "stored_url": stored,
        },
        proposed_hash="hash-applied-leaflet",
        status="applied",
    )
    db_session.add(picture)
    db_session.flush()
    deleted: list[str] = []
    monkeypatch.setattr(
        "app.services.enrichment.leaflet_objects.discard_keys",
        lambda _org_id, keys: deleted.extend(keys),
    )
    dismiss_proposals(db_session, org.id, [str(picture.id)], user_id="admin")
    assert picture.status == "dismissed"
    assert list(org.media_urls or []) == [OTHER]
    assert deleted == [key]
    results, _quality = apply_proposals(
        db_session,
        org.id,
        [str(picture.id)],
        {},
        user_id="admin",
        request_id="req-leaflet-again",
    )
    assert results == [
        {"id": str(picture.id), "status": "error", "error": "not pending"}
    ]
