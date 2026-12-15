"""
Safe, repeatable development-only Super Admin provisioning mechanism for WardWise 2.0.

Requirements:
- Preserves all existing users, posts, and database records.
- Uses existing User model, UserRole.SUPER_ADMIN, password hashing, and auth conventions.
- Never exposes an unrestricted public administrator-registration endpoint.
- Reads credentials securely from environment variables (fallback to dev defaults).
- Refuses to overwrite an existing account (prevents account takeover or silent mutation).
- Verifies the resulting account's role, active status, and password authentication.
"""

import asyncio
import logging
import os
import sys
from typing import Optional, Tuple
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.security import get_password_hash, verify_password
from backend.app.db.session import AsyncSessionLocal
from backend.app.models.user import User, UserRole

logger = logging.getLogger("wardwise.provisioning")


async def provision_superadmin(
    session: Optional[AsyncSession] = None,
    *,
    email: Optional[str] = None,
    username: Optional[str] = None,
    password: Optional[str] = None,
    full_name: Optional[str] = None,
    municipality: Optional[str] = None,
    ward_number: Optional[int] = None,
) -> Tuple[User, bool]:
    """
    Provisions a Super Admin account if not already present.

    Returns:
        (user, created): Tuple containing the User instance and a boolean indicating
        whether a new user was created (True) or an existing Super Admin was found (False).

    Raises:
        ValueError: If an existing user has the same email/username but is not a SUPER_ADMIN,
                    refusing to overwrite or hijack accounts.
    """
    admin_email = email or os.getenv("SUPER_ADMIN_EMAIL", "admin@wardwise.gov.np")
    admin_username = username or os.getenv("SUPER_ADMIN_USERNAME", "superadmin")
    admin_password = password or os.getenv("SUPER_ADMIN_PASSWORD", "AdminPass123!")
    admin_full_name = full_name or os.getenv("SUPER_ADMIN_FULL_NAME", "WardWise SuperAdmin")
    admin_municipality = municipality or os.getenv("SUPER_ADMIN_MUNICIPALITY", "Dhulikhel")
    admin_ward = ward_number if ward_number is not None else int(os.getenv("SUPER_ADMIN_WARD_NUMBER", "4"))

    close_session = False
    if session is None:
        session = AsyncSessionLocal()
        close_session = True

    try:
        # Check if user with this email or username exists
        stmt = select(User).where((User.email == admin_email) | (User.username == admin_username))
        result = await session.execute(stmt)
        existing = result.scalar_one_or_none()

        if existing:
            # Refuse to overwrite if it's not a super admin or if details conflict
            if existing.role != UserRole.SUPER_ADMIN:
                raise ValueError(
                    f"Refusing to overwrite existing user '{existing.username}' ({existing.email}) "
                    f"with role '{existing.role}' into SUPER_ADMIN."
                )
            logger.info(
                f"Super Admin account already exists: username='{existing.username}', email='{existing.email}'. "
                "Preserving existing credentials and database records."
            )
            return existing, False

        # Create new Super Admin account
        new_admin = User(
            id=f"user-superadmin-{admin_username}",
            email=admin_email,
            username=admin_username,
            full_name=admin_full_name,
            hashed_password=get_password_hash(admin_password),
            role=UserRole.SUPER_ADMIN,
            is_active=True,
            is_verified=True,
            municipality=admin_municipality,
            ward_number=admin_ward,
        )
        session.add(new_admin)
        await session.commit()
        await session.refresh(new_admin)

        # Verification step: ensure role, active status, and password verification work
        assert new_admin.role == UserRole.SUPER_ADMIN, "SuperAdmin role assertion failed"
        assert new_admin.is_active is True, "SuperAdmin active status assertion failed"
        assert verify_password(admin_password, new_admin.hashed_password), "Password verification failed"

        logger.info(
            f"Successfully provisioned Super Admin account: username='{new_admin.username}', email='{new_admin.email}'"
        )
        return new_admin, True

    finally:
        if close_session:
            await session.close()


async def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    print("Running WardWise 2.0 Super Admin Provisioning...")
    try:
        admin, created = await provision_superadmin()
        status = "Created" if created else "Already present"
        print(f"[{status}] Super Admin: {admin.username} <{admin.email}> (Role: {admin.role}, Active: {admin.is_active})")
    except Exception as e:
        print(f"Error provisioning Super Admin: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
