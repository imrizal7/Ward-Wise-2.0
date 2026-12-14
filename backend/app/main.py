import logging
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
import backend.app.models.registry  # noqa: F401
from backend.app.api.v1.api import api_router, register_routers
from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import setup_logging
from backend.app.core.middleware import RequestIDMiddleware
from backend.app.db.session import async_engine

logger = logging.getLogger("wardwise.app")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Initialize logging, verify directories
    setup_logging(log_level=settings.LOG_LEVEL, log_format=settings.LOG_FORMAT)
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    logger.info(f"Starting {settings.PROJECT_NAME} [{settings.ENVIRONMENT}]")

    # Register community visibility checker with SourceVisibilityResolver
    try:
        from backend.app.modules.communities.permissions import register_community_visibility
        register_community_visibility()
        logger.info("Registered community visibility checker")
    except Exception as e:
        logger.warning(f"Could not register community visibility: {e}")

    # Register notification event subscriber listeners with in-process event bus
    try:
        from backend.app.db.session import AsyncSessionLocal
        from backend.app.modules.notifications.service import NotificationEventSubscriber
        subscriber = NotificationEventSubscriber(session_factory=AsyncSessionLocal)
        subscriber.register_listeners()
        logger.info("Registered notification domain event listeners")
    except Exception as e:
        logger.warning(f"Could not register notification event listeners: {e}")
    yield
    # Shutdown: Dispose engine connection pool
    logger.info("Shutting down application...")
    await async_engine.dispose()


def create_app() -> FastAPI:
    """FastAPI Application Factory."""
    app = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.VERSION,
        openapi_url=f"{settings.API_V1_STR}/openapi.json",
        docs_url=f"{settings.API_V1_STR}/docs",
        redoc_url=f"{settings.API_V1_STR}/redoc",
        lifespan=lifespan,
    )

    # 1. Request ID Tracing Middleware
    app.add_middleware(RequestIDMiddleware)

    # 2. CORS Middleware
    if settings.BACKEND_CORS_ORIGINS:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.BACKEND_CORS_ORIGINS,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
            expose_headers=["X-Request-ID"],
        )

    # 3. Static file serving for uploads
    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    app.mount(
        settings.STATIC_UPLOADS_URL,
        StaticFiles(directory=str(upload_dir)),
        name="uploads",
    )

    # 4. Global Exception Handlers
    @app.exception_handler(AppException)
    async def app_exception_handler(request: Request, exc: AppException):
        request_id = getattr(request.state, "request_id", None)
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "detail": exc.detail,
                "code": exc.code,
                "request_id": request_id,
            },
            headers=exc.headers,
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        request_id = getattr(request.state, "request_id", None)
        return JSONResponse(
            status_code=422,
            content={
                "detail": exc.errors(),
                "code": "VALIDATION_ERROR",
                "request_id": request_id,
            },
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        request_id = getattr(request.state, "request_id", None)
        logger.error(f"Unhandled exception [req={request_id}]: {str(exc)}", exc_info=True)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "detail": "Internal server error occurred",
                "code": "INTERNAL_SERVER_ERROR",
                "request_id": request_id,
            },
        )

    # 5. Core Probes
    @app.get("/health", tags=["Health"])
    async def health_check():
        """Liveness probe: returns 200 if process is responsive."""
        return {
            "status": "healthy",
            "app": settings.PROJECT_NAME,
            "version": settings.VERSION,
            "environment": settings.ENVIRONMENT,
        }

    @app.get("/ready", tags=["Health"])
    async def readiness_check():
        """Readiness probe: validates database connectivity."""
        try:
            async with async_engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            return {
                "status": "ready",
                "database": "connected",
                "app": settings.PROJECT_NAME,
                "version": settings.VERSION,
            }
        except Exception as exc:
            logger.error(f"Readiness probe failed: {exc}")
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content={
                    "status": "not_ready",
                    "database": "disconnected",
                    "detail": str(exc),
                },
            )

    # 6. Mount central API router
    app.include_router(api_router, prefix=settings.API_V1_STR)

    return app


# Application entry point for Uvicorn
app = create_app()
