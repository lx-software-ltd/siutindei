"""Compatibility exports for email templates."""

from app.templates.access_request import (
    new_access_request_mail,
    render_new_request_email,
)
from app.templates.feedback import new_feedback_mail, render_new_feedback_email
from app.templates.request_decision import (
    render_request_decision_email,
    request_decision_mail,
)
from app.templates.suggestion import new_suggestion_mail, render_new_suggestion_email
from app.templates.types import EmailContent

__all__ = [
    "EmailContent",
    "new_access_request_mail",
    "new_feedback_mail",
    "new_suggestion_mail",
    "render_new_request_email",
    "render_new_feedback_email",
    "render_new_suggestion_email",
    "render_request_decision_email",
    "request_decision_mail",
]
