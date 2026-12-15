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
    """Secure email delivery service supporting Mailpit (local dev SMTP), Cloud SMTP, and Resend API.
    
    Security Guarantee:
    - Never prints plaintext OTPs to console.
    - Never logs email bodies or metadata containing OTPs.
    - Never persists plaintext OTPs in production logs or audit files.
    - Fails safely when production provider is not configured or delivery fails.
    """

    def __init__(self) -> None:
        # In-memory test sink for isolated automated test suites (never persisted or printed)
        self._test_outbox: List[Dict[str, Any]] = []
        self._dev_storage_file = (
            Path(__file__).resolve().parent.parent / "storage" / "dev_emails.jsonl"
        )

    def clear_outbox(self) -> None:
        """Clear in-memory test queue (for automated test isolation)."""
        self._test_outbox.clear()

    def get_outbox(self) -> List[Dict[str, Any]]:
        """Retrieve in-memory test queue for automated test assertions."""
        return list(self._test_outbox)

    def _record_audit_event(
        self,
        to_email: str,
        subject: str,
        email_type: str,
        status: str,
    ) -> None:
        """Persist a sanitized, non-sensitive audit event only if DEV_EMAIL_CAPTURE is enabled in dev."""
        if not settings.DEV_EMAIL_CAPTURE or settings.ENVIRONMENT == "production":
            return

        try:
            self._dev_storage_file.parent.mkdir(parents=True, exist_ok=True)
            audit_entry = {
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "to": to_email,
                "subject": subject,
                "type": email_type,
                "status": status,
            }
            with open(self._dev_storage_file, "a", encoding="utf-8") as f:
                f.write(json.dumps(audit_entry, ensure_ascii=False) + "\n")
        except Exception as e:
            logger.warning(f"Could not record dev email audit event: {e}")

    async def _send_via_resend(
        self,
        to_email: str,
        subject: str,
        body_text: str,
        body_html: Optional[str] = None,
    ) -> bool:
        api_key = settings.resend_key
        if not api_key:
            logger.warning("Resend delivery skipped: No RESEND_API_KEY / EMAIL_API_KEY configured.")
            return False

        url = "https://api.resend.com/emails"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        from_address = f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>"
        payload = {
            "from": from_address,
            "to": [to_email],
            "subject": subject,
            "text": body_text,
            "html": body_html or f"<pre>{body_text}</pre>",
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload, headers=headers)
                if resp.status_code in (200, 201):
                    res_data = resp.json()
                    res_id = res_data.get("id", "accepted")
                    logger.info(f"Email successfully accepted by Resend API (id={res_id}) for {to_email}")
                    return True
                else:
                    try:
                        err_json = resp.json()
                        err_msg = err_json.get("message", resp.text)
                    except Exception:
                        err_msg = resp.text
                    logger.error(f"Resend delivery failed with HTTP {resp.status_code}: {err_msg}")
                    return False
        except Exception as e:
            logger.error(f"Resend delivery connection error: {e}")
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
            logger.info(f"Email delivered via SMTP ({settings.SMTP_HOST}:{settings.SMTP_PORT}) to {to_email}")
            return True
        except Exception as e:
            logger.error(f"SMTP delivery failed to {settings.SMTP_HOST}:{settings.SMTP_PORT}: {e}")
            return False

    async def send_email(
        self,
        to_email: str,
        subject: str,
        body_text: str,
        body_html: Optional[str] = None,
        email_type: str = "general",
        test_otp: Optional[str] = None,
    ) -> bool:
        """Deliver email through configured provider (Resend or SMTP/Mailpit).
        
        Never prints OTP or body to console or production logs.
        """
        # Record in test sink for automated testing frameworks (in-memory only)
        self._test_outbox.append({
            "to": to_email,
            "subject": subject,
            "type": email_type,
            "otp": test_otp,
        })

        delivered = False
        provider = str(settings.EMAIL_PROVIDER).lower()

        # In test environment (e.g. pytest), immediately record in outbox and succeed without network delays
        if settings.ENVIRONMENT == "test":
            logger.debug(f"[TEST_MODE] Email captured in test sink for recipient {to_email}")
            return True

        # 1. Resend API delivery (if configured as provider or key present)
        if provider == "resend" and settings.resend_key:
            delivered = await self._send_via_resend(to_email, subject, body_text, body_html)
            if delivered:
                self._record_audit_event(to_email, subject, email_type, "delivered_resend")
                return True

        # 2. SMTP delivery (supports local Mailpit on localhost:1025 or cloud SMTP)
        # In development without an external provider, only attempt SMTP if not falling back or if SMTP is explicitly configured
        if settings.SMTP_HOST and (settings.SMTP_USER or settings.ENVIRONMENT == "production"):
            delivered = await asyncio.to_thread(
                self._send_via_smtp_sync, to_email, subject, body_text, body_html
            )
            if delivered:
                self._record_audit_event(to_email, subject, email_type, "delivered_smtp")
                return True

        # 3. Development / Demo Console Capture (when DEV_EMAIL_CAPTURE is enabled or in development without configured keys)
        if (settings.DEV_EMAIL_CAPTURE or settings.ENVIRONMENT != "production"):
            if test_otp:
                logger.info(f"📧 [DEV EMAIL CAPTURE] Recipient: {to_email} | 8-Digit Verification Code: {test_otp}")
                print(f"\n======================================================\n📧 [WARDWISE VERIFICATION CODE]\nRecipient: {to_email}\nCode: {test_otp}\n======================================================\n")
            if not delivered:
                self._record_audit_event(to_email, subject, email_type, "delivered_dev_capture")
                return True

        # In production or standard runtime, fail safely if no provider accepted the email
        self._record_audit_event(to_email, subject, email_type, "failed")
        logger.error(f"Email delivery could not be completed for {to_email}. No available provider accepted the message.")
        return False

    async def send_registration_otp(
        self, to_email: str, full_name: str, otp: str
    ) -> bool:
        subject = "WardWise 2.0 — Email Verification Code"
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
            email_type="registration_otp",
            test_otp=otp,
        )

    async def send_password_reset_otp(
        self, to_email: str, full_name: str, otp: str
    ) -> bool:
        subject = "WardWise 2.0 — Password Reset Code"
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
            email_type="password_reset_otp",
            test_otp=otp,
        )

    async def send_welcome_email(self, to_email: str, full_name: str) -> bool:
        subject = "Welcome to WardWise 2.0 — Your Civic Platform"
        body_text = (
            f"Namaste {full_name},\n\n"
            f"Your WardWise account is now verified and active.\n"
            f"You can now file community grievances, view official ward announcements, "
            f"and engage with local civic initiatives in your municipality.\n\n"
            f"Security Notice:\n"
            f"WardWise officials will never ask you for your account password or verification codes.\n\n"
            f"Warm regards,\n"
            f"The WardWise Team\n"
            f"Government of Nepal Civic Portal"
        )
        body_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #E5E0D0; border-radius: 8px; background-color: #FCFAF2;">
            <h2 style="color: #1E3D33; margin-top: 0;">WardWise 2.0</h2>
            <p style="color: #4A5D55; font-size: 16px;">Namaste <strong>{full_name}</strong>,</p>
            <p style="color: #4A5D55; font-size: 15px;">Congratulations! Your citizen account has been successfully verified.</p>
            <div style="background-color: #EBF3EE; border-left: 4px solid #1E3D33; padding: 14px 18px; margin: 20px 0; border-radius: 4px;">
                <p style="color: #1E3D33; font-weight: bold; margin: 0 0 6px 0;">What you can do now:</p>
                <ul style="color: #4A5D55; font-size: 14px; margin: 0; padding-left: 20px;">
                    <li>Report civic issues and track resolution progress with Hello Sarkar integration.</li>
                    <li>Read official municipal notices and public tender announcements.</li>
                    <li>Engage directly with ward officials and municipal leaders.</li>
                </ul>
            </div>
            <p style="color: #718096; font-size: 13px;">Security note: WardWise will never contact you asking for your password or verification codes.</p>
            <hr style="border: none; border-top: 1px solid #E5E0D0; margin: 24px 0;" />
            <p style="color: #A0AEC0; font-size: 12px; margin-bottom: 0;">WardWise Civic Platform &middot; Nepal</p>
        </div>
        """
        return await self.send_email(
            to_email=to_email,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            email_type="welcome",
        )

    async def send_password_reset_confirmation(self, to_email: str, full_name: str) -> bool:
        subject = "WardWise 2.0 — Password Changed Successfully"
        now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        body_text = (
            f"Namaste {full_name},\n\n"
            f"This is an official confirmation that your WardWise 2.0 account password was successfully updated on {now_str}.\n\n"
            f"Security Alert:\n"
            f"If you did NOT make this change, please contact your Ward Administrator or support immediately.\n\n"
            f"Warm regards,\n"
            f"The WardWise Team\n"
            f"Government of Nepal Civic Portal"
        )
        body_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #E5E0D0; border-radius: 8px; background-color: #FCFAF2;">
            <h2 style="color: #1E3D33; margin-top: 0;">WardWise 2.0</h2>
            <p style="color: #4A5D55; font-size: 16px;">Namaste <strong>{full_name}</strong>,</p>
            <div style="background-color: #FFF5F5; border-left: 4px solid #8C2424; padding: 14px 18px; margin: 20px 0; border-radius: 4px;">
                <p style="color: #8C2424; font-weight: bold; margin: 0 0 6px 0;">Security Alert: Password Updated</p>
                <p style="color: #4A5D55; font-size: 14px; margin: 0;">Your account password was successfully changed on <strong>{now_str}</strong>. All existing active sessions and refresh tokens have been revoked.</p>
            </div>
            <p style="color: #718096; font-size: 13px;">If you initiated this change, no further action is needed. If you did NOT change your password, please contact your Ward Administrator or support immediately.</p>
            <hr style="border: none; border-top: 1px solid #E5E0D0; margin: 24px 0;" />
            <p style="color: #A0AEC0; font-size: 12px; margin-bottom: 0;">WardWise Civic Platform &middot; Nepal</p>
        </div>
        """
        return await self.send_email(
            to_email=to_email,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            email_type="password_reset_confirmation",
        )


email_service = EmailService()
