import hashlib
import logging
import secrets
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.config import settings
from backend.app.core.dependencies import get_current_user, get_db
from backend.app.core.rate_limit import rate_limit
from backend.app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
    generate_reset_token,
    get_password_hash,
    hash_token,
)
from backend.app.models.auth import EmailVerificationOTP, PasswordResetToken, RefreshToken
from backend.app.models.user import User
from backend.app.schemas.user import (
    ForgotPasswordRequest,
    LogoutRequest,
    MessageResponse,
    OtpResponse,
    PasswordResetConfirm,
    PasswordResetRequest,
    RefreshTokenRequest,
    RegistrationResponse,
    ResetPasswordWithOtpRequest,
    Token,
    TokenPair,
    UserLogin,
    UserRegister,
    UserResponse,
    VerifyOtpRequest,
    ResendOtpRequest,
)
from backend.app.services.email_service import email_service
from backend.app.services.user_service import user_service

logger = logging.getLogger("wardwise.auth")
router = APIRouter()


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _access_claims(user: User) -> dict:
    return {
        "role": user.role.value,
        "username": user.username,
        "tv": user.token_version,
    }


def _generate_otp() -> str:
    """Generate cryptographically secure 8-digit numeric OTP."""
    return f"{secrets.randbelow(90000000) + 10000000}"


def _hash_otp(otp: str) -> str:
    """Hash OTP code using SHA-256."""
    return hashlib.sha256(otp.encode("utf-8")).hexdigest()


async def _issue_refresh_token(db: AsyncSession, user: User) -> str:
    refresh_token, jti, expires_at = create_refresh_token(subject=user.id)
    db.add(
        RefreshToken(
            user_id=user.id,
            jti=jti,
            token_hash=hash_token(refresh_token),
            expires_at=expires_at,
        )
    )
    await db.commit()
    return refresh_token


async def _revoke_all_user_refresh_tokens(
    db: AsyncSession,
    user_id: str,
    now: datetime,
) -> None:
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )


@router.post(
    "/register",
    response_model=RegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit())],
)
async def register(user_in: UserRegister, db: AsyncSession = Depends(get_db)):
    """Register an unverified citizen account, dispatch 8-digit OTP, and prompt verification."""
    user = await user_service.create_user(db, user_in)

    # Generate and store 8-digit OTP
    otp = _generate_otp()
    now = _utc_now()
    otp_record = EmailVerificationOTP(
        user_id=user.id,
        email=user.email,
        otp_hash=_hash_otp(otp),
        purpose="registration",
        attempts=0,
        expires_at=now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
        last_sent_at=now,
    )
    db.add(otp_record)
    await db.commit()

    # Send registration OTP via email service
    delivered = False
    try:
        delivered = await email_service.send_registration_otp(user.email, user.full_name, otp)
    except Exception as e:
        logger.error(f"Failed to dispatch registration OTP email: {e}")

    if not delivered:
        logger.error(f"Email delivery failed for new registration: {user.email}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Registration recorded, but unable to dispatch verification email. Please use the resend code option or verify your mail setup.",
        )

    return RegistrationResponse(
        message="Registration successful. An 8-digit verification code has been sent to your email. Please verify your email to activate your account.",
        email=user.email,
        user=user,
    )


@router.post(
    "/verify-otp",
    response_model=Token,
    dependencies=[Depends(rate_limit())],
)
async def verify_otp(
    payload: VerifyOtpRequest,
    db: AsyncSession = Depends(get_db),
):
    """Verify 8-digit email OTP and activate user account."""
    email_norm = payload.email.strip().lower()
    user_res = await db.execute(select(User).where(User.email == email_norm))
    user = user_res.scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account with this email does not exist",
        )

    if user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Account is already verified. Please sign in.",
        )

    purpose = "registration"
    res = await db.execute(
        select(EmailVerificationOTP)
        .where(
            EmailVerificationOTP.user_id == user.id,
            EmailVerificationOTP.purpose == purpose,
            EmailVerificationOTP.used_at.is_(None),
        )
        .order_by(EmailVerificationOTP.created_at.desc())
    )
    otp_record = res.scalars().first()
    if not otp_record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active verification code found. Please request a new code.",
        )

    now = _utc_now()
    if otp_record.attempts >= settings.OTP_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum verification attempts exceeded. Please request a new code.",
        )

    if _ensure_utc(otp_record.expires_at) <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired. Please request a new one.",
        )

    entered_hash = _hash_otp(payload.otp.strip())
    if otp_record.otp_hash != entered_hash:
        otp_record.attempts += 1
        await db.commit()
        remaining = settings.OTP_MAX_ATTEMPTS - otp_record.attempts
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid verification code. {remaining} attempt(s) remaining.",
        )

    # Valid OTP: mark used and set user.is_verified
    otp_record.used_at = now
    user.is_verified = True
    await db.commit()
    await db.refresh(user)

    # Send welcome email asynchronously
    try:
        await email_service.send_welcome_email(user.email, user.full_name)
    except Exception as e:
        logger.warning(f"Failed to dispatch welcome email: {e}")

    access_token = create_access_token(
        subject=user.id,
        additional_claims=_access_claims(user),
    )
    refresh_token = await _issue_refresh_token(db, user)
    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        user=user,
    )


@router.post(
    "/resend-otp",
    response_model=OtpResponse,
    dependencies=[Depends(rate_limit())],
)
async def resend_otp(
    payload: ResendOtpRequest,
    db: AsyncSession = Depends(get_db),
):
    """Resend 8-digit verification OTP with 60-second cooldown protection."""
    email_norm = payload.email.strip().lower()
    user_res = await db.execute(select(User).where(User.email == email_norm))
    user = user_res.scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account with this email does not exist",
        )

    purpose = payload.purpose or "registration"
    if purpose not in ("registration", "password_reset"):
        raise HTTPException(status_code=400, detail="Invalid OTP purpose")

    if purpose == "registration" and user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Account is already verified. Please sign in.",
        )

    if purpose == "password_reset" and (not user.is_active or not user.is_verified):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset is only available for active, verified accounts",
        )

    now = _utc_now()

    # Check for cooldown on the latest sent OTP
    res = await db.execute(
        select(EmailVerificationOTP)
        .where(
            EmailVerificationOTP.user_id == user.id,
            EmailVerificationOTP.purpose == purpose,
        )
        .order_by(EmailVerificationOTP.last_sent_at.desc())
    )
    latest_otp = res.scalars().first()
    if latest_otp is not None:
        elapsed = (now - _ensure_utc(latest_otp.last_sent_at)).total_seconds()
        if elapsed < settings.OTP_COOLDOWN_SECONDS:
            wait_seconds = int(settings.OTP_COOLDOWN_SECONDS - elapsed)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {wait_seconds} seconds before requesting a new code.",
            )

    # Invalidate previous active OTPs
    await db.execute(
        update(EmailVerificationOTP)
        .where(
            EmailVerificationOTP.user_id == user.id,
            EmailVerificationOTP.purpose == purpose,
            EmailVerificationOTP.used_at.is_(None),
        )
        .values(used_at=now)
    )

    # Generate new 8-digit OTP
    new_otp = _generate_otp()
    new_record = EmailVerificationOTP(
        user_id=user.id,
        email=user.email,
        otp_hash=_hash_otp(new_otp),
        purpose=purpose,
        attempts=0,
        expires_at=now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
        last_sent_at=now,
    )
    db.add(new_record)
    await db.commit()

    delivered = False
    if purpose == "password_reset":
        delivered = await email_service.send_password_reset_otp(user.email, user.full_name, new_otp)
    else:
        delivered = await email_service.send_registration_otp(user.email, user.full_name, new_otp)

    if not delivered:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to dispatch verification email. Please check your email configuration.",
        )

    return OtpResponse(
        message="A new 8-digit verification code has been sent to your email.",
        email=user.email,
        expires_in_seconds=settings.OTP_EXPIRE_MINUTES * 60,
    )


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit())],
)
async def forgot_password(
    payload: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    """Issue 8-digit password reset OTP to user's email."""
    email_norm = payload.email.strip().lower()
    user_res = await db.execute(select(User).where(User.email == email_norm))
    user = user_res.scalar_one_or_none()

    if user is not None and user.is_active and user.is_verified:
        now = _utc_now()
        # Cooldown check
        res = await db.execute(
            select(EmailVerificationOTP)
            .where(
                EmailVerificationOTP.user_id == user.id,
                EmailVerificationOTP.purpose == "password_reset",
            )
            .order_by(EmailVerificationOTP.last_sent_at.desc())
        )
        latest_otp = res.scalars().first()
        cooldown_active = False
        if latest_otp is not None:
            elapsed = (now - _ensure_utc(latest_otp.last_sent_at)).total_seconds()
            if elapsed < settings.OTP_COOLDOWN_SECONDS:
                cooldown_active = True

        if not cooldown_active:
            # Invalidate older password reset tokens
            await db.execute(
                update(EmailVerificationOTP)
                .where(
                    EmailVerificationOTP.user_id == user.id,
                    EmailVerificationOTP.purpose == "password_reset",
                    EmailVerificationOTP.used_at.is_(None),
                )
                .values(used_at=now)
            )

            new_otp = _generate_otp()
            db.add(
                EmailVerificationOTP(
                    user_id=user.id,
                    email=user.email,
                    otp_hash=_hash_otp(new_otp),
                    purpose="password_reset",
                    attempts=0,
                    expires_at=now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
                    last_sent_at=now,
                )
            )
            await db.commit()
            try:
                await email_service.send_password_reset_otp(user.email, user.full_name, new_otp)
            except Exception as e:
                logger.error(f"Failed to send password reset OTP: {e}")

    # Generic response to prevent user enumeration
    return MessageResponse(
        message="If an account with that email exists, an 8-digit verification code has been sent."
    )


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit())],
)
async def reset_password_with_otp(
    payload: ResetPasswordWithOtpRequest,
    db: AsyncSession = Depends(get_db),
):
    """Verify 8-digit OTP and reset account password."""
    email_norm = payload.email.strip().lower()
    user_res = await db.execute(select(User).where(User.email == email_norm))
    user = user_res.scalar_one_or_none()
    if not user or not user.is_active or not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid email or verification code",
        )

    res = await db.execute(
        select(EmailVerificationOTP)
        .where(
            EmailVerificationOTP.user_id == user.id,
            EmailVerificationOTP.purpose == "password_reset",
            EmailVerificationOTP.used_at.is_(None),
        )
        .order_by(EmailVerificationOTP.created_at.desc())
    )
    otp_record = res.scalars().first()
    if not otp_record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active password reset request found. Please request a new code.",
        )

    now = _utc_now()
    if otp_record.attempts >= settings.OTP_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum verification attempts exceeded. Please request a new code.",
        )

    if _ensure_utc(otp_record.expires_at) <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired. Please request a new one.",
        )

    entered_hash = _hash_otp(payload.otp.strip())
    if otp_record.otp_hash != entered_hash:
        otp_record.attempts += 1
        await db.commit()
        remaining = settings.OTP_MAX_ATTEMPTS - otp_record.attempts
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid verification code. {remaining} attempt(s) remaining.",
        )

    # Valid: reset password
    user.hashed_password = get_password_hash(payload.new_password)
    user.token_version += 1
    otp_record.used_at = now
    await _revoke_all_user_refresh_tokens(db, user.id, now)
    await db.commit()

    # Send password reset confirmation email
    try:
        await email_service.send_password_reset_confirmation(user.email, user.full_name)
    except Exception as e:
        logger.warning(f"Failed to dispatch password reset confirmation email: {e}")

    return MessageResponse(message="Password has been reset successfully. You may now sign in.")


@router.post("/login", response_model=Token, dependencies=[Depends(rate_limit())])
async def login(credentials: UserLogin, db: AsyncSession = Depends(get_db)):
    """Authenticate user with email or username and password."""
    user = await user_service.authenticate(
        db, credentials.email_or_username, credentials.password
    )
    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email verification required. Please verify your email with the 8-digit code sent to you.",
        )
    access_token = create_access_token(
        subject=user.id,
        additional_claims=_access_claims(user),
    )
    refresh_token = await _issue_refresh_token(db, user)
    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        user=user,
    )


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    """Get profile of current authenticated user."""
    return current_user


@router.post("/refresh", response_model=TokenPair, dependencies=[Depends(rate_limit())])
async def refresh_tokens(
    payload: RefreshTokenRequest,
    db: AsyncSession = Depends(get_db),
):
    """Rotate a valid refresh token; detect reuse and revoke the token family."""
    claims = decode_refresh_token(payload.refresh_token)
    if not claims:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

    jti = str(claims["jti"])
    user_id = str(claims["sub"])

    result = await db.execute(select(RefreshToken).where(RefreshToken.jti == jti))
    stored = result.scalar_one_or_none()
    if stored is None or stored.token_hash != hash_token(payload.refresh_token):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

    now = _utc_now()
    if stored.revoked_at is not None:
        await _revoke_all_user_refresh_tokens(db, stored.user_id, now)
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

    if _ensure_utc(stored.expires_at) <= now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

    user_res = await db.execute(select(User).where(User.id == user_id))
    user = user_res.scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended",
        )
    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email verification required",
        )

    access_token = create_access_token(
        subject=user.id,
        additional_claims=_access_claims(user),
    )
    new_refresh, new_jti, new_expires_at = create_refresh_token(subject=user.id)
    stored.revoked_at = now
    stored.replaced_by_jti = new_jti
    db.add(
        RefreshToken(
            user_id=user.id,
            jti=new_jti,
            token_hash=hash_token(new_refresh),
            expires_at=new_expires_at,
        )
    )
    await db.commit()

    return TokenPair(access_token=access_token, refresh_token=new_refresh)


@router.post("/logout", response_model=MessageResponse)
async def logout(
    payload: LogoutRequest,
    db: AsyncSession = Depends(get_db),
):
    """Revoke the provided refresh token (idempotent)."""
    claims = decode_refresh_token(payload.refresh_token)
    if claims:
        jti = str(claims["jti"])
        result = await db.execute(select(RefreshToken).where(RefreshToken.jti == jti))
        stored = result.scalar_one_or_none()
        if (
            stored is not None
            and stored.revoked_at is None
            and stored.token_hash == hash_token(payload.refresh_token)
        ):
            stored.revoked_at = _utc_now()
            await db.commit()

    return MessageResponse(message="Logged out successfully")


@router.post(
    "/password-reset/request",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit())],
)
async def request_password_reset(
    payload: PasswordResetRequest,
    db: AsyncSession = Depends(get_db),
):
    """Issue a password reset token if an active account exists (generic 200)."""
    email_norm = payload.email.strip().lower()
    result = await db.execute(select(User).where(User.email == email_norm))
    user = result.scalar_one_or_none()
    if user is not None and user.is_active and user.is_verified:
        raw_token = generate_reset_token()
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                expires_at=_utc_now() + timedelta(minutes=15),
            )
        )
        await db.commit()

    return MessageResponse(
        message="If an account with that email exists, a password reset link has been sent."
    )


@router.post(
    "/password-reset/confirm",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit())],
)
async def confirm_password_reset(
    payload: PasswordResetConfirm,
    db: AsyncSession = Depends(get_db),
):
    """Verify reset token, update password, bump token_version, and revoke sessions."""
    now = _utc_now()
    result = await db.execute(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == hash_token(payload.token)
        )
    )
    reset_record = result.scalar_one_or_none()
    if (
        reset_record is None
        or reset_record.used_at is not None
        or _ensure_utc(reset_record.expires_at) <= now
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired reset token",
        )

    user_res = await db.execute(select(User).where(User.id == reset_record.user_id))
    user = user_res.scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired reset token",
        )

    user.hashed_password = get_password_hash(payload.new_password)
    user.token_version += 1
    reset_record.used_at = now
    await _revoke_all_user_refresh_tokens(db, user.id, now)
    await db.commit()

    return MessageResponse(message="Password has been reset successfully")
