"""Apply or dismiss enrichment proposals through the existing write paths."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db.audit import AuditService
from app.db.models import Organization
from app.db.models.org_enrichment import OrgEnrichmentProposal
from app.exceptions import AppError, ValidationError
from app.services.enrichment.apply_media import detach_media, gallery_url
from app.services.enrichment.apply_rows import apply_one
from app.services.enrichment.constants import MAX_APPLY_IDS
from app.utils.logging import get_logger

logger = get_logger(__name__)

CopyImage = Any
_KIND_ORDER = {
    "update_organization": 0,
    "add_media": 1,
    "create_location": 2,
    "create_activity": 3,
    "create_pricing": 4,
    "create_schedule": 5,
}


def apply_proposals(
    session: Session,
    org_id: UUID,
    ids: list[str],
    overrides: dict[str, dict[str, Any]],
    *,
    user_id: str | None,
    request_id: str | None,
    copy_image: CopyImage | None = None,
) -> tuple[list[dict[str, Any]], str | None]:
    if not ids or len(ids) > MAX_APPLY_IDS:
        raise ValidationError("ids must contain 1 to 200 proposals", field="ids")
    org = session.get(Organization, org_id)
    if org is None:
        raise AppError("Organization not found", status_code=404)
    results: list[dict[str, Any]] = []
    pending: list[tuple[int, str, OrgEnrichmentProposal]] = []
    for index, raw_id in enumerate(ids):
        proposal = _load(session, org_id, raw_id)
        if proposal is None:
            results.append({"id": raw_id, "status": "error", "error": "not found"})
            continue
        if not _can_apply(proposal):
            results.append({"id": raw_id, "status": "error", "error": "not pending"})
            continue
        pending.append((index, raw_id, proposal))
    logo_ids = {raw for _index, raw, proposal in pending if _is_logo(proposal)}
    if len(logo_ids) > 1:
        results.extend(
            {"id": raw, "status": "error", "error": "Pick one logo"} for raw in logo_ids
        )
        pending = [item for item in pending if item[1] not in logo_ids]
    pending.sort(key=lambda item: (_KIND_ORDER.get(item[2].kind, 99), item[0]))
    applied: list[OrgEnrichmentProposal] = []
    fields: list[str] = []
    for _index, raw_id, proposal in pending:
        override = overrides.get(raw_id)
        if override is None:
            override = {}
        if not isinstance(override, dict):
            results.append(
                {"id": raw_id, "status": "error", "error": "override must be an object"}
            )
            continue
        try:
            with session.begin_nested():
                _mark_reason(session)
                apply_one(
                    session,
                    org,
                    proposal,
                    override,
                    copy_image=copy_image,
                )
                proposal.status = "applied"
                proposal.decided_by = user_id
                proposal.decided_at = datetime.now(UTC)
                _release_dismissed_hash(session, proposal)
        except (ValidationError, AppError) as exc:
            results.append({"id": raw_id, "status": "error", "error": exc.message})
            continue
        except Exception:
            logger.exception(
                "Enrichment proposal was not applied",
                extra={"proposal_id": raw_id},
            )
            results.append(
                {
                    "id": raw_id,
                    "status": "error",
                    "error": "This change could not be saved.",
                }
            )
            continue
        fields.append(proposal.field or proposal.kind)
        applied.append(proposal)
        results.append({"id": raw_id, "status": "applied"})
    if applied:
        AuditService(session, user_id=user_id, request_id=request_id).log_custom(
            table_name="organizations",
            record_id=str(org_id),
            action="ENRICH_APPLY",
            new_values={
                "fields": fields,
                "proposal_ids": [str(row.id) for row in applied],
            },
        )
        _link_run(session, _linked_run_id(applied))
    session.flush()
    quality_run_id = _stage_quality(session, org_id, applied, user_id)
    return results, quality_run_id


def dismiss_removed_media(
    session: Session,
    org: Organization,
    removed: list[str],
) -> None:
    """A picture taken off the organization is a dismissed proposal."""
    removed_set = {url for url in removed if url}
    if not removed_set:
        return
    rows = session.scalars(
        select(OrgEnrichmentProposal).where(
            OrgEnrichmentProposal.org_id == org.id,
            OrgEnrichmentProposal.kind == "add_media",
            OrgEnrichmentProposal.status == "applied",
        )
    ).all()
    actor = _session_actor(session)
    now = datetime.now(UTC)
    for row in rows:
        proposed = row.proposed_value if isinstance(row.proposed_value, dict) else {}
        if gallery_url(proposed) not in removed_set:
            continue
        row.status = "dismissed"
        row.decided_by = actor
        row.decided_at = now


def _can_apply(proposal: OrgEnrichmentProposal) -> bool:
    """Pending rows, and a website picture an admin dismissed earlier.

    A dismissed leaflet is not included. Its file was deleted on dismiss,
    so apply cannot attach it.
    """
    if proposal.status == "pending":
        return True
    return proposal.status == "dismissed" and _is_reapplicable_picture(proposal)


def _is_reapplicable_picture(proposal: OrgEnrichmentProposal) -> bool:
    if proposal.kind != "add_media":
        return False
    proposed = (
        proposal.proposed_value if isinstance(proposal.proposed_value, dict) else {}
    )
    return not proposed.get("leaflet")


def _release_dismissed_hash(session: Session, proposal: OrgEnrichmentProposal) -> None:
    """Applying a picture clears every dismissed copy of that hash."""
    if proposal.kind != "add_media":
        return
    others = session.scalars(
        select(OrgEnrichmentProposal).where(
            OrgEnrichmentProposal.org_id == proposal.org_id,
            OrgEnrichmentProposal.proposed_hash == proposal.proposed_hash,
            OrgEnrichmentProposal.status == "dismissed",
            OrgEnrichmentProposal.id != proposal.id,
        )
    ).all()
    for row in others:
        row.status = "superseded"
        row.decided_by = proposal.decided_by
        row.decided_at = proposal.decided_at


def _linked_run_id(applied: list[OrgEnrichmentProposal]) -> str:
    """The run a mixed apply should stamp on the catalog version.

    One transaction can include a pending row from the open run and a
    picture dismissed on an older run. The version still needs one run.
    The newest applied row is the open run when both are present.
    """
    newest = max(applied, key=lambda row: (row.created_at, str(row.id)))
    return str(newest.run_id)


def _is_logo(proposal: OrgEnrichmentProposal) -> bool:
    proposed = (
        proposal.proposed_value if isinstance(proposal.proposed_value, dict) else {}
    )
    return proposal.kind == "add_media" and bool(proposed.get("logo"))


def dismiss_proposals(
    session: Session,
    org_id: UUID,
    ids: list[str],
    *,
    user_id: str | None,
) -> list[dict[str, Any]]:
    if not ids or len(ids) > MAX_APPLY_IDS:
        raise ValidationError("ids must contain 1 to 200 proposals", field="ids")
    org = session.get(Organization, org_id)
    results = []
    for raw_id in ids:
        proposal = _load(session, org_id, raw_id)
        if proposal is None or not _can_dismiss(proposal):
            results.append({"id": raw_id, "status": "error", "error": "not pending"})
            continue
        if proposal.kind == "add_media" and proposal.status == "applied":
            _dismiss_applied_picture(session, org, proposal, user_id)
        else:
            proposal.status = "dismissed"
            proposal.decided_by = user_id
            proposal.decided_at = datetime.now(UTC)
        _delete_dismissed_leaflet(session, org_id, proposal)
        results.append({"id": raw_id, "status": "dismissed"})
    session.flush()
    return results


def _can_dismiss(proposal: OrgEnrichmentProposal) -> bool:
    """Pending rows, and a picture that is already on the organization."""
    if proposal.status == "pending":
        return True
    return proposal.status == "applied" and proposal.kind == "add_media"


def _dismiss_applied_picture(
    session: Session,
    org: Organization | None,
    proposal: OrgEnrichmentProposal,
    user_id: str | None,
) -> None:
    """Drop the gallery entry, then remember the picture as dismissed."""
    proposed = (
        proposal.proposed_value if isinstance(proposal.proposed_value, dict) else {}
    )
    url = gallery_url(proposed)
    if org is not None:
        detach_media(session, org, url)
    now = datetime.now(UTC)
    proposal.status = "dismissed"
    proposal.decided_by = user_id
    proposal.decided_at = now
    if org is None or not url:
        return
    others = session.scalars(
        select(OrgEnrichmentProposal).where(
            OrgEnrichmentProposal.org_id == org.id,
            OrgEnrichmentProposal.kind == "add_media",
            OrgEnrichmentProposal.status == "applied",
            OrgEnrichmentProposal.id != proposal.id,
        )
    ).all()
    for other in others:
        other_value = (
            other.proposed_value if isinstance(other.proposed_value, dict) else {}
        )
        if gallery_url(other_value) != url:
            continue
        other.status = "dismissed"
        other.decided_by = user_id
        other.decided_at = now


def _session_actor(session: Session) -> str | None:
    bind = session.get_bind()
    if bind is None or bind.dialect.name != "postgresql":
        return None
    value = session.scalar(text("SELECT current_setting('app.current_user_id', true)"))
    actor = str(value or "").strip()
    return actor or None


def _stage_quality(
    session: Session,
    org_id: UUID,
    applied: list[OrgEnrichmentProposal],
    user_id: str | None,
) -> str | None:
    """Stage the quality run without letting a failure undo the apply."""
    if not applied:
        return None
    from app.services.data_quality.runs import stage_enrichment_run

    try:
        with session.begin_nested():
            return stage_enrichment_run(
                session,
                organization_id=org_id,
                activity_ids=[
                    str(row.entity_id)
                    for row in applied
                    if row.kind == "create_activity" and row.entity_id is not None
                ],
                include_locations=any(
                    row.kind in {"create_location", "create_activity"}
                    for row in applied
                ),
                requested_by=user_id,
            )
    except Exception:
        logger.exception(
            "Enrichment apply did not stage a data-quality run",
            extra={"organization_id": str(org_id)},
        )
        return None


def _load(session: Session, org_id: UUID, raw_id: str) -> OrgEnrichmentProposal | None:
    try:
        proposal_id = UUID(str(raw_id))
    except ValueError:
        return None
    row = session.get(OrgEnrichmentProposal, proposal_id)
    if row is None or str(row.org_id) != str(org_id):
        return None
    return row


def _delete_dismissed_leaflet(
    session: Session, org_id: UUID, proposal: OrgEnrichmentProposal
) -> None:
    """Remove a pending leaflet file that was never attached."""
    proposed = proposal.proposed_value
    if not isinstance(proposed, dict) or not proposed.get("leaflet"):
        return
    key = str(proposed.get("object_key") or "")
    if not key:
        return
    org = session.get(Organization, org_id)
    urls = list(org.media_urls or []) if org is not None else []
    if any(str(url).endswith(key) for url in urls):
        return
    others = session.scalars(
        select(OrgEnrichmentProposal).where(
            OrgEnrichmentProposal.org_id == org_id,
            OrgEnrichmentProposal.status == "pending",
            OrgEnrichmentProposal.id != proposal.id,
        )
    ).all()
    for other in others:
        other_value = other.proposed_value
        if isinstance(other_value, dict) and other_value.get("object_key") == key:
            return
    from app.services.enrichment.leaflet_objects import discard_keys

    discard_keys(org_id, [key])


def _mark_reason(session: Session) -> None:
    bind = session.get_bind()
    if bind is None or bind.dialect.name != "postgresql":
        return
    session.execute(
        text("SELECT set_config('app.catalog_version_reason', 'enrichment', true)")
    )


def _link_run(session: Session, run_id: str | None) -> None:
    bind = session.get_bind()
    if not run_id or bind is None or bind.dialect.name != "postgresql":
        return
    session.execute(
        text(
            "UPDATE catalog_versions SET related_id = :run_id, "
            "reason = CASE WHEN reason IS NULL OR reason = '' "
            "THEN 'enrichment' ELSE reason END "
            "WHERE txid = txid_current() AND related_id IS NULL "
            "AND (reason IS NULL OR reason = '' OR reason = 'enrichment' "
            "OR reason = 'children' OR entity_type = 'media')"
        ),
        {"run_id": run_id},
    )
