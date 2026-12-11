"""Hand catalogue messages to SES through the mail kit."""

from __future__ import annotations

import os
from dataclasses import replace
from typing import Any

from mail_kit.build import build_mail
from mail_kit.model import Delivery, MailKitError, Message
from mail_kit.send import SendResult, send
from mail_kit.send import submit as kit_submit

from app.services.aws_clients import get_ses_client


class _SesRawClient:
    """Present the kit's send_email(Content.Raw) shape over SES v1."""

    def __init__(self, ses: Any) -> None:
        self._ses = ses

    def send_email(self, **kwargs: Any) -> dict[str, Any]:
        dest = kwargs.get("Destination") or {}
        recipients = list(dest.get("ToAddresses") or [])
        recipients.extend(dest.get("CcAddresses") or [])
        response = self._ses.send_raw_email(
            Source=kwargs["FromEmailAddress"],
            Destinations=recipients,
            RawMessage={"Data": kwargs["Content"]["Raw"]["Data"]},
        )
        return {"MessageId": str(response.get("MessageId") or "")}


def mail_is_production() -> bool:
    return os.getenv("MAIL_ENVIRONMENT", "").strip() != "staging"


def mail_environment() -> str:
    return "production" if mail_is_production() else "staging"


def _mail_ses_client() -> _SesRawClient:
    return _SesRawClient(get_ses_client())


def submit(
    message: Message,
    delivery: Delivery,
    *,
    client: Any | None = None,
) -> SendResult:
    """Build and send. A bad message or a SES refusal is a result, never a raise.

    Customer mail outside production goes to MAIL_STAGING_TO, or is skipped
    when that address is unset. This stack is production unless
    MAIL_ENVIRONMENT=staging.
    """
    production = mail_is_production()
    environment = mail_environment()
    if delivery.environment != environment:
        delivery = replace(delivery, environment=environment)
    ses = client if client is not None else _mail_ses_client()
    staging_to = os.getenv("MAIL_STAGING_TO") or None
    try:
        built = build_mail(message, delivery)
    except (MailKitError, Exception):
        return kit_submit(message, delivery, client=ses, production=production)
    return send(
        built,
        client=ses,
        production=production,
        staging_to=staging_to,
    )
