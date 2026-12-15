from fastapi import APIRouter
from backend.app.api.v1.endpoints import (
    auth,
    comments,
    feed,
    posts,
    reactions,
    saved_posts,
    storage,
    users,
    communities,
    events,
    explore,
    notifications,
    search,
)
from backend.app.modules.notices import api as notices
from backend.app.modules.ai import api as ai
from backend.app.modules.grievances import api as grievances

api_router = APIRouter()


def register_routers(router: APIRouter = api_router) -> APIRouter:
    """Central router registration function.

    Parallel developers (Person 2 & Person 3) submit one-line registration
    requests here to connect their domain routers cleanly without merging conflicts.
    """
    # Core Domain Endpoints (Person 1)
    router.include_router(auth.router, prefix="/auth", tags=["Auth"])
    router.include_router(users.router, prefix="/users", tags=["Users"])
    router.include_router(posts.router, prefix="/posts", tags=["Posts"])
    router.include_router(feed.router, prefix="/feed", tags=["Feed"])
    router.include_router(comments.router, prefix="", tags=["Comments"])
    router.include_router(reactions.router, prefix="", tags=["Reactions"])
    router.include_router(saved_posts.router, prefix="/saved-posts", tags=["Saved Posts"])
    router.include_router(storage.router, prefix="/storage", tags=["Storage"])
    router.include_router(communities.router, prefix="/communities", tags=["Communities"])
    router.include_router(events.router, prefix="/events", tags=["Events"])
    router.include_router(explore.router, prefix="/explore", tags=["Explore"])
    router.include_router(notifications.router, prefix="/notifications", tags=["Notifications"])
    router.include_router(search.router, prefix="/search", tags=["Search"])

    # Person 2 (Communities / Events Integration Hooks):
    # router.include_router(communities.router, prefix="/communities", tags=["Communities"])
    # router.include_router(events.router, prefix="/events", tags=["Events"])

    # Person 3 (Government Notices & AI Integration Hooks):
    router.include_router(notices.router, prefix="/notices", tags=["Government Notices"])
    router.include_router(notices.router, prefix="/notices/notices", tags=["Government Notices Legacy"], include_in_schema=False)
    router.include_router(ai.router, prefix="/ai", tags=["Gemini AI"])
    router.include_router(grievances.router, prefix="/hello-sarkar", tags=["Hello Sarkar"])
    # router.include_router(ai.router, prefix="/ai", tags=["Gemini AI"])
    # router.include_router(grievances.router, prefix="/hello-sarkar", tags=["Hello Sarkar"])

    return router


# Auto-register routers on startup
register_routers(api_router)
