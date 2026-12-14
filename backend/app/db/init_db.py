import asyncio
from sqlalchemy import select
import backend.app.models.registry  # noqa: F401 - register all SQLAlchemy mappers
from backend.app.core.security import get_password_hash
from backend.app.db.session import AsyncSessionLocal
from backend.app.models.post import Post, PostScope, PostVisibility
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

        # 3. Citizen: Ramesh Adhikari (matches frontend mock)
        ramesh = User(
            id="user-ramesh",
            email="ramesh@example.com",
            username="ramesh_adhikari",
            full_name="Ramesh Adhikari",
            avatar_url="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
            hashed_password=get_password_hash("Password123!"),
            role=UserRole.CITIZEN,
            is_active=True,
            is_verified=True,
            municipality="Dhulikhel",
            ward_number=4,
            bio="Dhulikhel resident and civic commuter.",
        )
        session.add(ramesh)

        # 4. Citizen: Anjali Tamang
        anjali = User(
            id="user-anjali",
            email="anjali@example.com",
            username="anjali_tamang",
            full_name="Anjali Tamang",
            avatar_url="https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=200&q=80",
            hashed_password=get_password_hash("Password123!"),
            role=UserRole.CITIZEN,
            is_active=True,
            is_verified=True,
            municipality="Lalitpur",
            ward_number=2,
            bio="Patan commuter and environmental advocate.",
        )
        session.add(anjali)

        await session.flush()

        # Seed initial posts matching frontend homeFeedMockAdapter
        post1 = Post(
            id="post-nepal-1",
            author_id=ramesh.id,
            community_id="comm-dhulikhel",
            content="Sharing a morning traffic and roadworks update for commuters heading toward Banepa and Kathmandu.",
            visibility=PostVisibility.PUBLIC,
            scope=PostScope.NATIONAL,
            location_label="Dhulikhel Ward 4",
            ward_number=4,
            municipality="Dhulikhel",
            media_type="image",
            media_url="https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=900&q=80",
            media_alt="Hillside highway road maintenance in Nepal",
            media_variant="compact-left",
            media_category_label="Civic & Roads · Ward 4",
            media_headline="Araniko Highway asphalt patching & retaining wall repair near Dhulikhel turnoff.",
            media_summary="Single-lane alternating traffic is active until 4:00 PM today. Expect 15-minute delays for buses and private vehicles.",
            like_count=184,
            comment_count=2,
            share_count=14,
            gemini_summary="Summary: Single-lane traffic near Dhulikhel turnoff on Araniko Highway until 4:00 PM today due to asphalt patching (~15 min delay).",
        )
        session.add(post1)

        post2 = Post(
            id="post-nepal-2",
            author_id=anjali.id,
            community_id="comm-kathmandu",
            content="Morning electric bus service on the Lagankhel–Ratnapark route ran every 12 minutes today. Much quieter commute across the ring road with fewer delays.",
            visibility=PostVisibility.PUBLIC,
            scope=PostScope.NATIONAL,
            location_label="Patan, Lalitpur",
            ward_number=2,
            municipality="Lalitpur",
            media_type="image",
            media_url="https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=1000&q=80",
            media_alt="Green city transit bus on a tree-lined road",
            media_variant="full",
            like_count=126,
            comment_count=1,
            share_count=7,
            gemini_summary="Summary: Lagankhel–Ratnapark electric bus frequency held steady at 12-minute headways with smoother ring road transit.",
        )
        session.add(post2)

        await session.commit()
        print("Initial database seed completed successfully!")


if __name__ == "__main__":
    asyncio.run(init_db())
