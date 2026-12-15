import pytest
from sqlalchemy import select
from backend.app.core.security import verify_password
from backend.app.db.provision_superadmin import provision_superadmin
from backend.app.models.user import User, UserRole


@pytest.mark.asyncio
async def test_superadmin_provisioning_idempotent(db_session):
    admin, created = await provision_superadmin(
        db_session,
        email="test_superadmin@wardwise.gov.np",
        username="test_superadmin",
        password="SecureSuperPass123!",
        full_name="Test SuperAdmin",
    )
    assert created is True
    assert admin.email == "test_superadmin@wardwise.gov.np"
    assert admin.username == "test_superadmin"
    assert admin.role == UserRole.SUPER_ADMIN
    assert admin.is_active is True
    assert verify_password("SecureSuperPass123!", admin.hashed_password)

    # Second run should not create a duplicate or mutate
    admin2, created2 = await provision_superadmin(
        db_session,
        email="test_superadmin@wardwise.gov.np",
        username="test_superadmin",
        password="AnotherPassword!",
    )
    assert created2 is False
    assert admin2.id == admin.id
    # Password remains the original one
    assert verify_password("SecureSuperPass123!", admin2.hashed_password)


@pytest.mark.asyncio
async def test_superadmin_provisioning_refuses_overwrite_citizen(db_session):
    # Create citizen first
    citizen = User(
        id="user-citizen-test",
        email="citizen_hijack@example.com",
        username="citizen_hijack",
        full_name="Citizen Test",
        hashed_password="somehash",
        role=UserRole.CITIZEN,
        is_active=True,
        is_verified=True,
    )
    db_session.add(citizen)
    await db_session.commit()

    # Attempt to provision superadmin with same username should raise ValueError
    with pytest.raises(ValueError, match="Refusing to overwrite existing user"):
        await provision_superadmin(
            db_session,
            email="new_email@wardwise.gov.np",
            username="citizen_hijack",
            password="SomePassword123!",
        )
