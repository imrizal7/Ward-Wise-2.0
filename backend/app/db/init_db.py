import asyncio
from sqlalchemy import select
import backend.app.models.registry  # noqa: F401 - register all SQLAlchemy mappers
from backend.app.core.security import get_password_hash
from backend.app.db.session import AsyncSessionLocal
from backend.app.models.user import User, UserRole


async def init_db() -> None:
    async with AsyncSessionLocal() as session:
        # Check if users already exist
        res = await session.execute(select(User).limit(1))
        if res.scalar_one_or_none():
            print("Database already initialized. Skipping seed.")
            return

        print("Seeding initial users and posts...")

        # 1. Super Admin
        admin = User(
            id="user-superadmin",
            email="admin@wardwise.gov.np",
            username="superadmin",
            full_name="WardWise SuperAdmin",
            hashed_password=get_password_hash("AdminPass123!"),
            role=UserRole.SUPER_ADMIN,
            is_active=True,
            is_verified=True,
            municipality="Dhulikhel",
            ward_number=4,
        )
        session.add(admin)

        # 2. Ward Official
        ward_official = User(
            id="user-ward-official",
            email="ward4@dhulikhel.gov.np",
            username="ward4_official",
            full_name="Ward 4 Officer",
            hashed_password=get_password_hash("WardPass123!"),
            role=UserRole.WARD_OFFICIAL,
            is_active=True,
            is_verified=True,
            municipality="Dhulikhel",
            ward_number=4,
        )
        session.add(ward_official)

        await session.commit()
        print("Initial administrative users verified successfully!")


if __name__ == "__main__":
    asyncio.run(init_db())
