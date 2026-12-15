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
        """Determine if the viewer can view the specified source or post."""
        # 1. Check domain source checker if registered
        effective_source_id = source_id or (getattr(post, "source_id", None) if post else None)
        if effective_source_id and source_type != "global":
            checker = self._checkers.get(source_type)
            if checker:
                if not await checker(db, effective_source_id, viewer, post):
                    return False

        # 2. If post is provided, enforce post-level authorization and visibility rules
        if post is not None:
            # Check draft access: only author or admins
            post_status = getattr(post, "status", None)
            post_status_val = getattr(post_status, "value", str(post_status)) if post_status else ""
            if post_status_val == "draft":
                is_author = viewer is not None and getattr(post, "author_id", None) == getattr(viewer, "id", None)
                viewer_role = getattr(viewer, "role", None)
                role_val = getattr(viewer_role, "value", str(viewer_role)).lower() if viewer_role else ""
                if not (is_author or role_val in {"super_admin", "municipality_admin"}):
                    return False

            # Post author always has view access to their own post
            if viewer is not None and getattr(post, "author_id", None) is not None:
                if getattr(post, "author_id") == getattr(viewer, "id", None):
                    return True

            # Super admin has system-wide access to view any post
            viewer_role = getattr(viewer, "role", None)
            role_val = getattr(viewer_role, "value", str(viewer_role)).lower() if viewer_role else ""
            if role_val == "super_admin":
                return True

            # Evaluate post.visibility
            visibility = getattr(post, "visibility", None)
            vis_val = getattr(visibility, "value", str(visibility)).lower() if visibility else "public"

            if vis_val == "community":
                if viewer is None:
                    return False
                if role_val in {"municipality_admin"}:
                    return True
                comm_id = getattr(post, "community_id", None) or getattr(post, "source_id", None) or source_id
                if not comm_id:
                    return False
                # If a custom checker is registered for community, it already ran above
                try:
                    from backend.app.modules.communities.repository import CommunityRepository
                    from backend.app.modules.communities.models import CommunityMembershipStatus
                    repo = CommunityRepository(db)
                    membership = await repo.get_membership(comm_id, str(viewer.id))
                    if not membership or membership.status != CommunityMembershipStatus.ACTIVE:
                        return False
                except Exception:
                    return False

            elif vis_val == "ward":
                if viewer is None:
                    return False
                post_ward = getattr(post, "ward_number", None)
                post_muni = getattr(post, "municipality", None)
                viewer_ward = getattr(viewer, "ward_number", None)
                viewer_muni = getattr(viewer, "municipality", None)

                # Municipality Admin can access posts in their municipality
                if role_val == "municipality_admin":
                    if not post_muni or not viewer_muni or post_muni.strip().lower() == viewer_muni.strip().lower():
                        return True
                    return False

                # Ward Official: must match ward number (and municipality if specified)
                if role_val == "ward_official":
                    if viewer_ward is not None and post_ward is not None and viewer_ward == post_ward:
                        if not post_muni or not viewer_muni or post_muni.strip().lower() == viewer_muni.strip().lower():
                            return True
                    return False

                # Citizen: must match ward number (and municipality if specified)
                if viewer_ward is None or post_ward is None or viewer_ward != post_ward:
                    return False
                if post_muni and viewer_muni:
                    if post_muni.strip().lower() != viewer_muni.strip().lower():
                        return False

            # If vis_val == "public":
            # Accessible to all

        # Default fallback: allow viewing
        return True


# Global resolver singleton
visibility_resolver = SourceVisibilityResolver()
