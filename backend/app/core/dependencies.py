from typing import Any, Callable, Optional, Sequence
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.exceptions import ForbiddenException, UnauthorizedException
from backend.app.core.permissions import has_permission
from backend.app.core.security import decode_access_token
from backend.app.db.session import get_db
from backend.app.models.user import User, UserRole

security_scheme = HTTPBearer(auto_error=False)


async def get_current_user_optional(
    auth: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    """Extract current user if Authorization header is present, else None."""
    if not auth or not auth.credentials:
        return None

    payload = decode_access_token(auth.credentials)
    if not payload:
        return None
    if payload.get("type") == "refresh":
        return None

    user_id = payload.get("sub")
    if not user_id:
        return None

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user or not user.is_active:
        return None

    if "tv" in payload and int(payload["tv"]) != user.token_version:
        return None

    return user


async def get_current_user(
    user: Optional[User] = Depends(get_current_user_optional),
) -> User:
    """Enforce authenticated active and verified user."""
    if not user:
        raise UnauthorizedException("Authentication required")
    if not user.is_verified:
        raise ForbiddenException("Email verification required. Please verify your email first.")
    return user


async def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """Explicit active-user dependency (alias/guard on top of get_current_user)."""
    if not current_user.is_active:
        raise ForbiddenException("Account is suspended")
    return current_user


def require_permission(
    permission: str,
    resource_loader: Optional[Callable[..., Any]] = None,
) -> Callable:
    """Dependency factory enforcing `has_permission(user, permission, resource)`."""
    if resource_loader is None:

        async def _perm_checker(
            current_user: User = Depends(get_current_active_user),
        ) -> User:
            if not has_permission(current_user, permission):
                raise ForbiddenException("Insufficient permissions")
            return current_user

        return _perm_checker

    async def _scoped_perm_checker(
        current_user: User = Depends(get_current_active_user),
        resource: Any = Depends(resource_loader),
    ) -> User:
        if not has_permission(current_user, permission, resource=resource):
            raise ForbiddenException("Insufficient permissions")
        return current_user

    return _scoped_perm_checker


def require_role(*allowed_roles: UserRole) -> Callable:
    """Role-Based Access Control (RBAC) dependency factory."""

    async def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise ForbiddenException(
                f"Role '{current_user.role.value}' is not authorized. Allowed: {[r.value for r in allowed_roles]}"
            )
        return current_user

    return role_checker
