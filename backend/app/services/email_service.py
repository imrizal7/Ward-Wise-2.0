import asyncio
import json
import logging
from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path
import smtplib
from typing import Any, Dict, List, Optional
import httpx

from backend.app.core.config import settings

logger = logging.getLogger("wardwise.email")


class EmailService:
    """Enterprise email delivery service with Dev Outbox, Resend API, and SMTP support."""

    def __init__(self) -> None:
        self.outbox: List[Dict[str, Any]] = []
        self._dev_storage_file = Path(__file__).resolve().parent.parent / "storage" / "dev_emails.jsonl"
        self._ensure_storage_dir()

    def _ensure_storage_dir(self) -> None:
        try:
            self._dev_storage_file.parent.mkdir(parents=True, exist_ok=True)
        except Exception as e:
            logger.warning(f"Could not create email storage directory: {e}")

    def clear_outbox(self) -> None:
        """Clear memory outbox (useful in tests)."""
        self.outbox.clear()

    def get_outbox(self) -> List[Dict[str, Any]]:
        return list(self.outbox)

    def _record_to_dev_outbox(
        self,
        to_email: str,
        subject: str,
        body_text: str,
        body_html: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        record = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "from": f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>",
            "to": to_email,
            "subject": subject,
            "body_text": body_text,
            "body_html": body_html,
            "metadata": metadata or {},
        }
        self.outbox.append(record)

        # Log prominently for developer visibility
        logger.info(
            f"[DEV_EMAIL_OUTBOX] To: {to_email} | Subject: '{subject}' | Meta: {metadata}"
        )
        print(f"\n==================== [DEV EMAIL OUTBOX] ====================")
        print(f"TO:      {to_email}")
        print(f"SUBJECT: {subject}")
        print(f"BODY:\n{body_text.strip()}")
        print(f"===========================================================\n")

        # Persist to local jsonl file
        try:
            with open(self._dev_storage_file, "a", encoding="utf-8") as f:
                f.write(json.dumps(record, ensure_ascii=False) + "\n")
        except Exception as e:
            logger.warning(f"Could not persist email to dev outbox file: {e}")

        return record

    async def _send_via_resend(
        self,
        to_email: str,
        subject: str,
        body_text: str,
        body_html: Optional[str] = None,
    ) -> bool:
        url = "https://api.resend.com/emails"
        headers = {
            "Authorization": f"Bearer {settings.RESEND_API_KEY.strip()}",
            "Content-Type": "application/json",
        }
        payload = {
            "from": f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>",
            "to": [to_email],
            "subject": subject,
            "text": body_text,
            "html": body_html or f"<pre>{body_text}</pre>",
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=payload, headers=headers)
            if resp.status_code in (200, 201):
                logger.info(f"Email sent via Resend to {to_email}")
                return True
            logger.error(f"Resend email delivery failed [{resp.status_code}]: {resp.text}")
            return False

    def _send_via_smtp_sync(
        self,
        to_email: str,
        subject: str,
        body_text: str,
        body_html: Optional[str] = None,
    ) -> bool:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>"
        msg["To"] = to_email

        msg.attach(MIMEText(body_text, "plain", "utf-8"))
        if body_html:
            msg.attach(MIMEText(body_html, "html", "utf-8"))

        try:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
                if settings.SMTP_TLS:
                    server.starttls()
                if settings.SMTP_USER and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
            logger.info(f"Email sent via SMTP to {to_email}")
            return True
        except Exception as e:
            logger.error(f"SMTP email delivery failed to {to_email}: {e}")
            return False

    async def send_email(
        self,
        to_email: str,
        subject: str,
        body_text: str,
        body_html: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> bool:
        """Deliver email via Resend, SMTP, or Dev Outbox."""
        # Always record in memory/dev outbox for audit and test verification
        self._record_to_dev_outbox(to_email, subject, body_text, body_html, metadata)

        # In production or if configured, attempt actual network delivery
        if settings.RESEND_API_KEY:
            try:
                return await self._send_via_resend(to_email, subject, body_text, body_html)
            except Exception as e:
                logger.error(f"Error during Resend delivery: {e}")

        if settings.SMTP_HOST:
            try:
                return await asyncio.to_thread(
                    self._send_via_smtp_sync, to_email, subject, body_text, body_html
                )
            except Exception as e:
                logger.error(f"Error during SMTP delivery: {e}")

        # If running in local dev / test environment without live credentials, dev outbox is considered successful
        return True

    async def send_registration_otp(
        self, to_email: str, full_name: str, otp: str
    ) -> bool:
        subject = f"{otp} is your WardWise Verification Code"
        body_text = (
            f"Namaste {full_name},\n\n"
            f"Welcome to WardWise 2.0 — Nepal's Civic Governance & Community Platform.\n\n"
            f"Your 8-digit verification code is:\n\n"
            f"    {otp}\n\n"
            f"This code will expire in {settings.OTP_EXPIRE_MINUTES} minutes.\n"
            f"If you did not request this account, please ignore this email.\n\n"
            f"Warm regards,\n"
            f"The WardWise Team\n"
            f"Government of Nepal Civic Portal"
        )
        body_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #E5E0D0; border-radius: 8px; background-color: #FCFAF2;">
            <h2 style="color: #1E3D33; margin-top: 0;">WardWise 2.0</h2>
            <p style="color: #4A5D55; font-size: 16px;">Namaste <strong>{full_name}</strong>,</p>
            <p style="color: #4A5D55; font-size: 15px;">Welcome to WardWise 2.0. Please enter the following 8-digit verification code to complete your registration:</p>
            <div style="background-color: #1E3D33; color: #FFFFFF; font-size: 28px; font-weight: bold; letter-spacing: 6px; text-align: center; padding: 16px 24px; border-radius: 6px; margin: 24px 0;">
                {otp}
            </div>
            <p style="color: #718096; font-size: 13px;">This code will expire in {settings.OTP_EXPIRE_MINUTES} minutes. For security, never share this code with anyone.</p>
            <hr style="border: none; border-top: 1px solid #E5E0D0; margin: 24px 0;" />
            <p style="color: #A0AEC0; font-size: 12px; margin-bottom: 0;">WardWise Civic Platform &middot; Nepal</p>
        </div>
        """
        return await self.send_email(
            to_email=to_email,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            metadata={"type": "registration_otp", "otp": otp},
        )

    async def send_password_reset_otp(
        self, to_email: str, full_name: str, otp: str
    ) -> bool:
        subject = f"{otp} is your WardWise Password Reset Code"
        body_text = (
            f"Namaste {full_name},\n\n"
            f"We received a request to reset your WardWise 2.0 account password.\n\n"
            f"Your 8-digit password reset code is:\n\n"
            f"    {otp}\n\n"
            f"This code will expire in {settings.OTP_EXPIRE_MINUTES} minutes.\n"
            f"If you did not request a password reset, please secure your account immediately.\n\n"
            f"Warm regards,\n"
            f"The WardWise Team"
        )
        body_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #E5E0D0; border-radius: 8px; background-color: #FCFAF2;">
            <h2 style="color: #1E3D33; margin-top: 0;">WardWise 2.0</h2>
            <p style="color: #4A5D55; font-size: 16px;">Namaste <strong>{full_name}</strong>,</p>
            <p style="color: #4A5D55; font-size: 15px;">We received a request to reset your account password. Use the 8-digit code below to set a new password:</p>
            <div style="background-color: #8C2424; color: #FFFFFF; font-size: 28px; font-weight: bold; letter-spacing: 6px; text-align: center; padding: 16px 24px; border-radius: 6px; margin: 24px 0;">
                {otp}
            </div>
            <p style="color: #718096; font-size: 13px;">This code will expire in {settings.OTP_EXPIRE_MINUTES} minutes.</p>
            <hr style="border: none; border-top: 1px solid #E5E0D0; margin: 24px 0;" />
            <p style="color: #A0AEC0; font-size: 12px; margin-bottom: 0;">WardWise Civic Platform &middot; Nepal</p>
        </div>
        """
        return await self.send_email(
            to_email=to_email,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            metadata={"type": "password_reset_otp", "otp": otp},
        )

    async def send_welcome_email(self, to_email: str, full_name: str) -> bool:
        subject = "Welcome to WardWise 2.0 — Your Civic Platform"
        body_text = (
            f"Namaste {full_name},\n\n"
            f"Your WardWise account is now verified and active.\n"
            f"You can now file community grievances, view official ward announcements, "
            f"and engage with local civic initiatives in your municipality.\n\n"
            f"Warm regards,\n"
            f"The WardWise Team"
        )
        return await self.send_email(
            to_email=to_email,
            subject=subject,
            body_text=body_text,
            metadata={"type": "welcome"},
        )


email_service = EmailService()
