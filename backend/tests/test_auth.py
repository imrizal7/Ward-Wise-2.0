import pytest
from httpx import AsyncClient
from unittest.mock import patch

from backend.app.core.security import create_access_token, create_refresh_token
from backend.app.services.email_service import email_service


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient):
    response = await client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert "WardWise 2.0" in data["app"]


@pytest.mark.asyncio
async def test_register_creates_unverified_account_without_tokens(client: AsyncClient):
    email_service.clear_outbox()
    register_payload = {
        "email": "sarita@wardwise.np",
        "username": "sarita_thapa",
        "password": "SecurePassword123!",
        "full_name": "Sarita Thapa",
        "province": "Bagmati Province",
        "district": "Kavrepalanchok",
        "municipality": "Dhulikhel",
        "ward_number": 3,
    }

    # 1. Register - must NOT return usable access or refresh tokens
    reg_res = await client.post("/api/v1/auth/register", json=register_payload)
    assert reg_res.status_code == 201
    reg_data = reg_res.json()
    assert "access_token" not in reg_data
    assert "refresh_token" not in reg_data
    assert reg_data["user"]["email"] == "sarita@wardwise.np"
    assert reg_data["user"]["role"] == "citizen"
    assert reg_data["user"]["is_verified"] is False

    # 2. Duplicate registration conflict
    dup_res = await client.post("/api/v1/auth/register", json=register_payload)
    assert dup_res.status_code == 409
    assert "already exists" in dup_res.json()["detail"]

    # 3. Login attempt BEFORE OTP verification must be rejected with 403 Forbidden
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email_or_username": "sarita@wardwise.np", "password": "SecurePassword123!"},
    )
    assert login_res.status_code == 403
    assert "Email verification required" in login_res.json()["detail"]

    # 4. Verify OTP using code delivered to test sink
    outbox = email_service.get_outbox()
    assert len(outbox) >= 1
    otp_msg = [e for e in outbox if e["to"] == "sarita@wardwise.np"][-1]
    otp_code = otp_msg["otp"]
    assert len(otp_code) == 8

    verify_res = await client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "sarita@wardwise.np", "otp": otp_code, "purpose": "registration"},
    )
    assert verify_res.status_code == 200
    verify_data = verify_res.json()
    assert verify_data["user"]["is_verified"] is True
    assert "access_token" in verify_data

    # 5. Login AFTER verification must succeed with 200
    post_verify_login = await client.post(
        "/api/v1/auth/login",
        json={"email_or_username": "sarita@wardwise.np", "password": "SecurePassword123!"},
    )
    assert post_verify_login.status_code == 200
    auth_token = post_verify_login.json()["access_token"]

    # 6. Access protected /auth/me
    headers = {"Authorization": f"Bearer {auth_token}"}
    me_res = await client.get("/api/v1/auth/me", headers=headers)
    assert me_res.status_code == 200
    me_data = me_res.json()
    assert me_data["username"] == "sarita_thapa"
    assert me_data["full_name"] == "Sarita Thapa"
    assert me_data["is_verified"] is True


@pytest.mark.asyncio
async def test_unverified_token_blocked_by_auth_dependency(client: AsyncClient):
    """Ensure manual token generation for an unverified account is rejected at protected endpoints."""
    user_payload = {
        "email": "unverified@wardwise.np",
        "username": "unverified_user",
        "password": "Password1234!",
        "full_name": "Unverified User",
        "province": "Bagmati Province",
        "district": "Kathmandu",
        "municipality": "Kathmandu",
        "ward_number": 1,
    }
    reg_res = await client.post("/api/v1/auth/register", json=user_payload)
    assert reg_res.status_code == 201
    user_id = reg_res.json()["user"]["id"]

    # Manually synthesize an access token for the unverified user
    synthetic_token = create_access_token(
        subject=user_id,
        additional_claims={"role": "citizen", "username": "unverified_user", "tv": 1},
    )

    # Calling protected endpoint must fail with 403 Forbidden
    res = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {synthetic_token}"})
    assert res.status_code == 403
    assert "Email verification required" in res.json()["detail"]


@pytest.mark.asyncio
async def test_login_invalid_credentials(client: AsyncClient):
    res = await client.post(
        "/api/v1/auth/login",
        json={"email_or_username": "non_existent_user", "password": "WrongPassword!"},
    )
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_auth_me_without_token(client: AsyncClient):
    res = await client.get("/api/v1/auth/me")
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_otp_verification_and_resend_flow(client: AsyncClient):
    email_service.clear_outbox()
    user_payload = {
        "email": "bikash@wardwise.np",
        "username": "bikash_rai",
        "password": "Password1234!",
        "full_name": "Bikash Rai",
        "province": "Bagmati Province",
        "district": "Kavrepalanchok",
        "municipality": "Dhulikhel",
        "ward_number": 4,
    }
    # 1. Register citizen
    reg_res = await client.post("/api/v1/auth/register", json=user_payload)
    assert reg_res.status_code == 201
    assert reg_res.json()["user"]["is_verified"] is False

    # Check test sink for registration OTP
    outbox = email_service.get_outbox()
    assert len(outbox) >= 1
    otp_email = [e for e in outbox if e["to"] == "bikash@wardwise.np"][-1]
    otp_code = otp_email["otp"]
    assert len(otp_code) == 8
    assert otp_code.isdigit()

    # 2. Resend OTP immediately -> expect 429 Cooldown
    resend_res = await client.post(
        "/api/v1/auth/resend-otp",
        json={"email": "bikash@wardwise.np", "purpose": "registration"},
    )
    assert resend_res.status_code == 429
    assert "Please wait" in resend_res.json()["detail"]

    # 3. Verify OTP with incorrect code -> expect 400
    bad_verify = await client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "bikash@wardwise.np", "otp": "00000000", "purpose": "registration"},
    )
    assert bad_verify.status_code == 400
    assert "Invalid verification code" in bad_verify.json()["detail"]

    # 4. Verify OTP with correct code -> expect 200 and is_verified=True
    good_verify = await client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "bikash@wardwise.np", "otp": otp_code, "purpose": "registration"},
    )
    assert good_verify.status_code == 200
    verify_data = good_verify.json()
    assert verify_data["user"]["is_verified"] is True
    assert "access_token" in verify_data


@pytest.mark.asyncio
async def test_otp_attempt_limits_and_reuse_prevention(client: AsyncClient):
    email_service.clear_outbox()
    user_payload = {
        "email": "attempt_limit@wardwise.np",
        "username": "attempt_user",
        "password": "Password1234!",
        "full_name": "Attempt User",
        "province": "Bagmati Province",
        "district": "Kavrepalanchok",
        "municipality": "Dhulikhel",
        "ward_number": 2,
    }
    await client.post("/api/v1/auth/register", json=user_payload)
    otp_code = email_service.get_outbox()[-1]["otp"]

    # Exhaust attempts with bad codes
    for i in range(5):
        bad_res = await client.post(
            "/api/v1/auth/verify-otp",
            json={"email": "attempt_limit@wardwise.np", "otp": f"9999999{i}", "purpose": "registration"},
        )
        assert bad_res.status_code == 400

    # 6th attempt with valid code should now be blocked due to max attempts
    locked_res = await client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "attempt_limit@wardwise.np", "otp": otp_code, "purpose": "registration"},
    )
    assert locked_res.status_code == 400
    assert "Maximum verification attempts exceeded" in locked_res.json()["detail"]


@pytest.mark.asyncio
async def test_otp_cannot_be_reused(client: AsyncClient):
    email_service.clear_outbox()
    user_payload = {
        "email": "reuse_test@wardwise.np",
        "username": "reuse_user",
        "password": "Password1234!",
        "full_name": "Reuse User",
        "province": "Bagmati Province",
        "district": "Kathmandu",
        "municipality": "Kathmandu",
        "ward_number": 1,
    }
    await client.post("/api/v1/auth/register", json=user_payload)
    otp_code = email_service.get_outbox()[-1]["otp"]

    # First verification succeeds
    res1 = await client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "reuse_test@wardwise.np", "otp": otp_code, "purpose": "registration"},
    )
    assert res1.status_code == 200

    # Second verification with same code fails
    res2 = await client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "reuse_test@wardwise.np", "otp": otp_code, "purpose": "registration"},
    )
    assert res2.status_code == 400
    assert "already verified" in res2.json()["detail"].lower()


@pytest.mark.asyncio
async def test_forgot_and_reset_password_with_otp(client: AsyncClient):
    email_service.clear_outbox()
    user_payload = {
        "email": "reset_test@wardwise.np",
        "username": "reset_user",
        "password": "Password1234!",
        "full_name": "Reset User",
        "province": "Bagmati Province",
        "district": "Kavrepalanchok",
        "municipality": "Dhulikhel",
        "ward_number": 4,
    }
    # Register and verify user first
    await client.post("/api/v1/auth/register", json=user_payload)
    otp = email_service.get_outbox()[-1]["otp"]
    await client.post("/api/v1/auth/verify-otp", json={"email": "reset_test@wardwise.np", "otp": otp})
    email_service.clear_outbox()

    # 1. Request password reset
    req_res = await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "reset_test@wardwise.np"},
    )
    assert req_res.status_code == 200

    outbox = email_service.get_outbox()
    reset_email = [e for e in outbox if e["to"] == "reset_test@wardwise.np" and e["type"] == "password_reset_otp"][-1]
    reset_code = reset_email["otp"]
    assert len(reset_code) == 8

    # 2. Reset with bad code -> 400
    bad_reset = await client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": "reset_test@wardwise.np",
            "otp": "99999999",
            "new_password": "NewBrandPassword456!",
        },
    )
    assert bad_reset.status_code == 400

    # 3. Reset with valid code -> 200
    good_reset = await client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": "reset_test@wardwise.np",
            "otp": reset_code,
            "new_password": "NewBrandPassword456!",
        },
    )
    assert good_reset.status_code == 200

    # Check confirmation email was dispatched
    confirm_emails = [e for e in email_service.get_outbox() if e["type"] == "password_reset_confirmation"]
    assert len(confirm_emails) == 1
    assert confirm_emails[0]["to"] == "reset_test@wardwise.np"

    # 4. Login with old password -> 401
    old_login = await client.post(
        "/api/v1/auth/login",
        json={"email_or_username": "reset_test@wardwise.np", "password": "Password1234!"},
    )
    assert old_login.status_code == 401

    # 5. Login with new password -> 200
    new_login = await client.post(
        "/api/v1/auth/login",
        json={"email_or_username": "reset_test@wardwise.np", "password": "NewBrandPassword456!"},
    )
    assert new_login.status_code == 200


@pytest.mark.asyncio
async def test_email_delivery_failure_handling(client: AsyncClient):
    """Ensure registration safely fails with 503 when email delivery fails."""
    user_payload = {
        "email": "fail_email@wardwise.np",
        "username": "fail_email_user",
        "password": "Password1234!",
        "full_name": "Delivery Fail User",
        "province": "Bagmati Province",
        "district": "Kathmandu",
        "municipality": "Kathmandu",
        "ward_number": 1,
    }
    with patch.object(email_service, "send_registration_otp", return_value=False):
        res = await client.post("/api/v1/auth/register", json=user_payload)
        assert res.status_code == 503
        assert "unable to dispatch verification email" in res.json()["detail"].lower()


@pytest.mark.asyncio
async def test_strict_eight_digit_otp_format_validation(client: AsyncClient):
    """Ensure verify-otp and reset-password strictly reject anything that isn't exactly 8 ASCII digits."""
    # Invalid formats: 6-digit, 7-digit, 9-digit, non-numeric
    invalid_otps = ["123456", "1234567", "123456789", "abcdefgh", "1234 567", "1234-567"]
    for bad_otp in invalid_otps:
        v_res = await client.post(
            "/api/v1/auth/verify-otp",
            json={"email": "sarita@wardwise.np", "otp": bad_otp, "purpose": "registration"},
        )
        assert v_res.status_code == 422, f"Expected 422 for OTP '{bad_otp}', got {v_res.status_code}"

        r_res = await client.post(
            "/api/v1/auth/reset-password",
            json={"email": "sarita@wardwise.np", "otp": bad_otp, "new_password": "NewPassword123!"},
        )
        assert r_res.status_code == 422, f"Expected 422 for OTP '{bad_otp}', got {r_res.status_code}"


@pytest.mark.asyncio
async def test_strict_otp_purpose_separation(client: AsyncClient):
    """Ensure registration OTP cannot reset passwords, and password_reset OTP cannot verify accounts."""
    email_service.clear_outbox()
    user_payload = {
        "email": "purpose_separation@wardwise.np",
        "username": "purpose_user",
        "password": "Password1234!",
        "full_name": "Purpose User",
        "province": "Bagmati Province",
        "district": "Kathmandu",
        "municipality": "Kathmandu",
        "ward_number": 5,
    }
    # 1. Register: generates a registration OTP
    await client.post("/api/v1/auth/register", json=user_payload)
    reg_otp = email_service.get_outbox()[-1]["otp"]

    # Try to use registration OTP on reset-password -> must fail 400
    bad_reset = await client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": "purpose_separation@wardwise.np",
            "otp": reg_otp,
            "new_password": "HackedPassword123!",
        },
    )
    assert bad_reset.status_code == 400

    # 2. Verify account properly
    await client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "purpose_separation@wardwise.np", "otp": reg_otp, "purpose": "registration"},
    )

    # 3. Request password reset: generates a password_reset OTP
    email_service.clear_outbox()
    await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "purpose_separation@wardwise.np"},
    )
    reset_otp = email_service.get_outbox()[-1]["otp"]

    # Try to use password_reset OTP on verify-otp -> must fail (account is already verified)
    bad_verify = await client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "purpose_separation@wardwise.np", "otp": reset_otp, "purpose": "registration"},
    )
    assert bad_verify.status_code == 400
    assert "already verified" in bad_verify.json()["detail"].lower()


@pytest.mark.asyncio
async def test_unverified_account_cannot_reset_password(client: AsyncClient):
    """Ensure unverified accounts cannot receive password reset OTPs or bypass email verification."""
    email_service.clear_outbox()
    user_payload = {
        "email": "unverified_reset@wardwise.np",
        "username": "unverified_reset_user",
        "password": "Password1234!",
        "full_name": "Unverified Reset User",
        "province": "Koshi",
        "district": "Morang",
        "municipality": "Biratnagar",
        "ward_number": 3,
    }
    await client.post("/api/v1/auth/register", json=user_payload)
    email_service.clear_outbox()

    # Request password reset for unverified account -> generic 200, but NO email sent
    req_res = await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "unverified_reset@wardwise.np"},
    )
    assert req_res.status_code == 200
    # Outbox must remain empty
    outbox = [e for e in email_service.get_outbox() if e["to"] == "unverified_reset@wardwise.np"]
    assert len(outbox) == 0


@pytest.mark.asyncio
async def test_registration_validation_rules(client: AsyncClient):
    """Ensure backend validates required demographic fields and ward number 1-35."""
    # Missing province
    bad_payload1 = {
        "email": "bad1@wardwise.np",
        "username": "bad_user1",
        "password": "Password1234!",
        "full_name": "Bad User",
        "district": "Kathmandu",
        "municipality": "Kathmandu",
        "ward_number": 5,
    }
    res1 = await client.post("/api/v1/auth/register", json=bad_payload1)
    assert res1.status_code == 422

    # Ward number too high (36 > 35)
    bad_payload2 = {
        "email": "bad2@wardwise.np",
        "username": "bad_user2",
        "password": "Password1234!",
        "full_name": "Bad User",
        "province": "Bagmati",
        "district": "Kathmandu",
        "municipality": "Kathmandu",
        "ward_number": 36,
    }
    res2 = await client.post("/api/v1/auth/register", json=bad_payload2)
    assert res2.status_code == 422

    # Ward number 0 (< 1)
    bad_payload3 = {
        "email": "bad3@wardwise.np",
        "username": "bad_user3",
        "password": "Password1234!",
        "full_name": "Bad User",
        "province": "Bagmati",
        "district": "Kathmandu",
        "municipality": "Kathmandu",
        "ward_number": 0,
    }
    res3 = await client.post("/api/v1/auth/register", json=bad_payload3)
    assert res3.status_code == 422
