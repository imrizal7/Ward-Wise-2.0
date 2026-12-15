from typing import Optional
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.exceptions import ConflictException, NotFoundException, UnauthorizedException
from backend.app.core.security import get_password_hash, verify_password
from backend.app.models.user import User, UserRole
from backend.app.schemas.user import UserRegister, UserUpdate


class UserService:
    async def create_user(self, db: AsyncSession, user_in: UserRegister) -> User:
        norm_email = user_in.email.strip().lower()
        norm_username = user_in.username.strip()

        # Check if email or username already exists
        existing = await db.execute(
            select(User).where(
                or_(User.email == norm_email, User.username == norm_username)
            )
        )
        if existing.scalar_one_or_none():
            raise ConflictException("A user with this email or username already exists")

        db_user = User(
            email=norm_email,
            username=norm_username,
            hashed_password=get_password_hash(user_in.password),
            full_name=user_in.full_name.strip(),
            ward_number=user_in.ward_number,
            municipality=user_in.municipality.strip(),
            district=user_in.district.strip(),
            province=user_in.province.strip(),
            role=UserRole.CITIZEN,
            is_verified=False,
        )
        db.add(db_user)
        await db.commit()
        await db.refresh(db_user)
        return db_user

    async def authenticate(
        self, db: AsyncSession, email_or_username: str, password: str
    ) -> User:
        cleaned_id = email_or_username.strip()
        cleaned_email = cleaned_id.lower()
        result = await db.execute(
            select(User).where(
                or_(
                    User.email == cleaned_email,
                    User.username == cleaned_id,
                )
            )
        )
        user = result.scalar_one_or_none()
        if not user or not verify_password(password, user.hashed_password):
            raise UnauthorizedException("Incorrect username/email or password")
        if not user.is_active:
            raise UnauthorizedException("User account is inactive")
        return user

    async def get_by_id(self, db: AsyncSession, user_id: str) -> User:
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if not user:
            raise NotFoundException("User not found")
        return user

    async def update_user(self, db: AsyncSession, user: User, user_in: UserUpdate) -> User:
        update_data = user_in.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(user, field, value)

        await db.commit()
        await db.refresh(user)
        return user


user_service = UserService()
