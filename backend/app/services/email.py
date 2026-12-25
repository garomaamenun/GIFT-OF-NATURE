"""SMTP email notification service (server-side only).

Uses Python's standard library (`smtplib` + `email.message`) so no extra
packages are required. Configure SMTP_* (and optionally CONTACT_NOTIFY_EMAIL)
in backend/.env to deliver contact form submissions to the owner's email inbox
in addition to storing them in the database inbox.
"""

from datetime import datetime, timezone
from email.message import EmailMessage
from email.utils import formataddr
import html
import smtplib
import ssl
from typing import Protocol
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging import get_logger
from app.models.entities import Admin, Portfolio

logger = get_logger("app.email")


def _clean_header(value: str) -> str:
    """Strip CR/LF characters to prevent email header injection."""
    return " ".join(str(value).replace("\r", " ").replace("\n", " ").split())


def resolve_owner_email(db: Session) -> str | None:
    """Resolve the destination email for owner notifications.

    Priority order:
    1. CONTACT_NOTIFY_EMAIL environment variable (explicit override)
    2. Portfolio.email configured in the admin portfolio settings
    3. First active Admin.email in the database
    """
    settings = get_settings()
    if settings.contact_notify_email and settings.contact_notify_email.strip():
        return settings.contact_notify_email.strip().lower()

    portfolio_email = db.scalar(select(Portfolio.email).limit(1))
    if portfolio_email and portfolio_email.strip():
        return portfolio_email.strip().lower()

    admin_email = db.scalar(
        select(Admin.email)
        .where(Admin.is_active.is_(True))
        .order_by(Admin.created_at.asc())
        .limit(1)
    )
    if admin_email and admin_email.strip():
        return admin_email.strip().lower()

    return None


class EmailBackend(Protocol):
    def send_contact_notification(
        self,
        *,
        to_email: str,
        message_id: uuid.UUID,
        sender_name: str,
        sender_email: str,
        subject: str,
        message: str,
        submitted_at: datetime | None = None,
    ) -> bool: ...


class SMTPEmailService:
    def send_contact_notification(
        self,
        *,
        to_email: str,
        message_id: uuid.UUID,
        sender_name: str,
        sender_email: str,
        subject: str,
        message: str,
        submitted_at: datetime | None = None,
    ) -> bool:
        settings = get_settings()
        if not settings.email_enabled:
            logger.info("Email notifications are disabled (EMAIL_ENABLED=false); skipping send.")
            return False

        if not settings.smtp_configured:
            logger.warning(
                "SMTP is not configured (missing SMTP_HOST or SMTP_FROM_EMAIL/SMTP_USERNAME); "
                "contact message %s saved to inbox only.",
                message_id,
            )
            return False

        clean_to = _clean_header(to_email)
        clean_sender_name = _clean_header(sender_name)
        clean_sender_email = _clean_header(sender_email)
        clean_subject = _clean_header(subject)
        app_name = _clean_header(settings.app_name)
        timestamp = (submitted_at or datetime.now(timezone.utc)).astimezone(timezone.utc)
        timestamp_str = timestamp.strftime("%Y-%m-%d %H:%M UTC")
        inbox_url = f"{settings.frontend_url.rstrip('/')}/admin/messages"

        msg = EmailMessage()
        msg["Subject"] = f"[{app_name}] New contact message: {clean_subject}"
        msg["From"] = formataddr((settings.effective_smtp_from_name, settings.effective_smtp_from_email))
        msg["To"] = clean_to
        msg["Reply-To"] = formataddr((clean_sender_name, clean_sender_email))

        plain_body = (
            f"You received a new message from the contact form on {app_name}.\n\n"
            f"From: {clean_sender_name} <{clean_sender_email}>\n"
            f"Subject: {clean_subject}\n"
            f"Submitted: {timestamp_str}\n"
            f"Message ID: {message_id}\n"
            f"\n---\n{message}\n---\n\n"
            f"Reply directly to this email to respond to {clean_sender_name}, "
            f"or view it in your admin inbox: {inbox_url}\n"
        )

        safe_app = html.escape(app_name)
        safe_name = html.escape(clean_sender_name)
        safe_email = html.escape(clean_sender_email)
        safe_subject = html.escape(clean_subject)
        safe_message = html.escape(message).replace("\n", "<br>\n")
        safe_inbox_url = html.escape(inbox_url)

        html_body = (
            "<!DOCTYPE html>"
            "<html><body style=\"font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', "
            "Roboto, sans-serif; color: #0f172a; line-height: 1.5; margin: 0; padding: 24px; "
            "background-color: #f8fafc;\">"
            "<div style=\"max-width: 600px; margin: 0 auto; background: #ffffff; "
            "border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px;\">"
            f"<h2 style=\"margin: 0 0 12px; font-size: 18px; color: #0f172a;\">"
            f"New Contact Message on {safe_app}</h2>"
            "<table style=\"width: 100%; border-collapse: collapse; margin-bottom: 16px; "
            "font-size: 14px; color: #334155;\">"
            f"<tr><td style=\"padding: 4px 0; font-weight: 600; width: 90px;\">From:</td>"
            f"<td style=\"padding: 4px 0;\">{safe_name} &lt;"
            f"<a href=\"mailto:{safe_email}\" style=\"color: #0284c7;\">{safe_email}</a>&gt;</td></tr>"
            f"<tr><td style=\"padding: 4px 0; font-weight: 600;\">Subject:</td>"
            f"<td style=\"padding: 4px 0;\">{safe_subject}</td></tr>"
            f"<tr><td style=\"padding: 4px 0; font-weight: 600;\">Submitted:</td>"
            f"<td style=\"padding: 4px 0;\">{html.escape(timestamp_str)}</td></tr>"
            "</table>"
            "<div style=\"background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; "
            "padding: 16px; font-size: 14px; color: #1e293b;\">"
            f"{safe_message}"
            "</div>"
            "<p style=\"margin: 16px 0 0; font-size: 13px; color: #64748b;\">"
            f"Reply directly to this email to answer {safe_name}, or "
            f"<a href=\"{safe_inbox_url}\" style=\"color: #0284c7;\">open your Admin Inbox</a>."
            "</p>"
            "</div></body></html>"
        )

        msg.set_content(plain_body)
        msg.add_alternative(html_body, subtype="html")

        timeout = settings.smtp_timeout_seconds
        tls_context = ssl.create_default_context()

        if settings.smtp_use_ssl:
            with smtplib.SMTP_SSL(
                settings.smtp_host,
                settings.smtp_port,
                timeout=timeout,
                context=tls_context,
            ) as server:
                if settings.smtp_username and settings.smtp_password:
                    server.login(settings.smtp_username, settings.smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=timeout) as server:
                if settings.smtp_use_tls:
                    server.starttls(context=tls_context)
                if settings.smtp_username and settings.smtp_password:
                    server.login(settings.smtp_username, settings.smtp_password)
                server.send_message(msg)

        logger.info("Contact notification email sent to %s (message_id=%s)", clean_to, message_id)
        return True


def send_contact_notification_safe(
    *,
    to_email: str | None,
    message_id: uuid.UUID,
    sender_name: str,
    sender_email: str,
    subject: str,
    message: str,
    submitted_at: datetime | None = None,
) -> None:
    """Background-safe wrapper that logs errors instead of crashing the request."""
    if not to_email:
        logger.warning(
            "No owner email configured (CONTACT_NOTIFY_EMAIL, portfolio.email, or active admin); "
            "contact message %s saved to inbox only.",
            message_id,
        )
        return

    try:
        get_email_service().send_contact_notification(
            to_email=to_email,
            message_id=message_id,
            sender_name=sender_name,
            sender_email=sender_email,
            subject=subject,
            message=message,
            submitted_at=submitted_at,
        )
    except Exception:
        logger.exception(
            "Failed to send contact notification email to %s (message_id=%s)",
            to_email,
            message_id,
        )


_email_service: EmailBackend | None = None


def get_email_service() -> EmailBackend:
    global _email_service
    if _email_service is None:
        _email_service = SMTPEmailService()
    return _email_service


def set_email_service(service: EmailBackend | None) -> None:
    global _email_service
    _email_service = service
