"""Source visibility resolver protocol and registry.

Decouples PostService from domain modules (e.g. communities, notices, events)
so external modules can register visibility rules dynamically without Person 1
importing their packages.
"""

from typing import Any, Callable, Dict, Optional, Protocol, runtime_checkable
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.user import User


@runtime_checkable
class SourceVisibilityChecker(Protocol):
    """Protocol for checking whether a viewer can access a source or its posts."""

    async def __call__(
        self,
        db: AsyncSession,
        source_id: str,
        viewer: Optional[User],
        post: Optional[Any] = None,
    ) -> bool:
        ...


class SourceVisibilityResolver:
    """Registry for source visibility checkers.

    Allows Person 2 (communities, events) and Person 3 (notices) to register
    custom visibility logic for source types without tight coupling to the post module.
    """

    def __init__(self) -> None:
        self._checkers: Dict[str, SourceVisibilityChecker] = {}

    def register(self, source_type: str, checker: SourceVisibilityChecker) -> None:
        """Register a visibility checker for a given source_type."""
        self._checkers[source_type] = checker

    def unregister(self, source_type: str) -> None:
        """Unregister a visibility checker (useful in tests)."""
        self._checkers.pop(source_type, None)

    async def can_view(
        self,
        db: AsyncSession,
        source_type: str,
        source_id: Optional[str],
        viewer: Optional[User],
        post: Optional[Any] = None,
    ) -> bool:
        """Determine if the viewer can view the specified source."""
        if not source_id or source_type == "global":
            return True

        checker = self._checkers.get(source_type)
        if checker:
            return await checker(db, source_id, viewer, post)

        # Default fallback: if no resolver registered, allow viewing
        return True


# Global resolver singleton
visibility_resolver = SourceVisibilityResolver()
