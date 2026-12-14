import pytest
from httpx import AsyncClient

from backend.app.services.email_service import email_service


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient):
    response = await client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert "WardWise 2.0" in data["app"]


@pytest.mark.asyncio
async def test_register_and_login_flow(client: AsyncClient):
    register_payload = {
        "email": "sarita@wardwise.np",
        "username": "sarita_thapa",
        "password": "SecurePassword123!",
        "full_name": "Sarita Thapa",
        "ward_number": 3,
        "municipality": "Dhulikhel",
    }
    # 1. Register
    reg_res = await client.post("/api/v1/auth/register", json=register_payload)
    assert reg_res.status_code == 201
    reg_data = reg_res.json()
    assert "access_token" in reg_data
    assert reg_data["user"]["email"] == "sarita@wardwise.np"
    assert reg_data["user"]["role"] == "citizen"

    # 2. Duplicate registration conflict
    dup_res = await client.post("/api/v1/auth/register", json=register_payload)
    assert dup_res.status_code == 409
    assert "already exists" in dup_res.json()["detail"]

    # 3. Login with email
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email_or_username": "sarita@wardwise.np", "password": "SecurePassword123!"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]

    # 4. Access /auth/me
    headers = {"Authorization": f"Bearer {token}"}
    me_res = await client.get("/api/v1/auth/me", headers=headers)
    assert me_res.status_code == 200
    me_data = me_res.json()
    assert me_data["username"] == "sarita_thapa"
    assert me_data["full_name"] == "Sarita Thapa"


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
        "ward_number": 4,
        "municipality": "Dhulikhel",
    }
    # 1. Register citizen
    reg_res = await client.post("/api/v1/auth/register", json=user_payload)
    assert reg_res.status_code == 201
    assert reg_res.json()["user"]["is_verified"] is False

    # Check dev outbox for registration OTP
    outbox = email_service.get_outbox()
    assert len(outbox) >= 1
    otp_email = [e for e in outbox if e["to"] == "bikash@wardwise.np"][-1]
    otp_code = otp_email["metadata"]["otp"]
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
async def test_forgot_and_reset_password_with_otp(client: AsyncClient):
    email_service.clear_outbox()
    user_payload = {
        "email": "bikash@wardwise.np",
        "username": "bikash_rai",
        "password": "Password1234!",
        "full_name": "Bikash Rai",
        "ward_number": 4,
        "municipality": "Dhulikhel",
    }
    # Register user first
    await client.post("/api/v1/auth/register", json=user_payload)
    email_service.clear_outbox()

    # 1. Request password reset
    req_res = await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "bikash@wardwise.np"},
    )
    assert req_res.status_code == 200

    outbox = email_service.get_outbox()
    reset_email = [e for e in outbox if e["to"] == "bikash@wardwise.np" and e["metadata"].get("type") == "password_reset_otp"][-1]
    reset_code = reset_email["metadata"]["otp"]
    assert len(reset_code) == 8

    # 2. Reset with bad code -> 400
    bad_reset = await client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": "bikash@wardwise.np",
            "otp": "99999999",
            "new_password": "NewBrandPassword456!",
        },
    )
    assert bad_reset.status_code == 400

    # 3. Reset with valid code -> 200
    good_reset = await client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": "bikash@wardwise.np",
            "otp": reset_code,
            "new_password": "NewBrandPassword456!",
        },
    )
    assert good_reset.status_code == 200

    # 4. Login with old password -> 401
    old_login = await client.post(
        "/api/v1/auth/login",
        json={"email_or_username": "bikash@wardwise.np", "password": "Password1234!"},
    )
    assert old_login.status_code == 401

    # 5. Login with new password -> 200
    new_login = await client.post(
        "/api/v1/auth/login",
        json={"email_or_username": "bikash@wardwise.np", "password": "NewBrandPassword456!"},
    )
    assert new_login.status_code == 200
