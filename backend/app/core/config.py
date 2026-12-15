from typing import List, Union
from pydantic import AnyHttpUrl, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
import os
from pathlib import Path


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=[
            str(Path(__file__).resolve().parent.parent.parent / ".env"),
            str(Path(__file__).resolve().parent.parent.parent / "backend" / ".env"),
            ".env",
        ],
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    PROJECT_NAME: str = "WardWise 2.0 API"
    VERSION: str = "0.1.0"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "json"

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./wardwise.db"
    SYNC_DATABASE_URL: str = "sqlite:///./wardwise.db"

    # Security & JWT
    SECRET_KEY: str = "wardwise-super-secret-key-change-in-production-2026-xyz"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # CORS
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    # File Storage
    STORAGE_BACKEND: str = "local"  # "local" or "s3"
    UPLOAD_DIR: str = str(Path(__file__).resolve().parent.parent.parent / "uploads")
    STATIC_UPLOADS_URL: str = "/uploads"
    S3_BUCKET: str = "wardwise-private"
    S3_ENDPOINT_URL: str = ""
    S3_ACCESS_KEY: str = ""
    S3_SECRET_KEY: str = ""
    S3_REGION: str = "us-east-1"
    MAX_UPLOAD_SIZE_BYTES: int = 10 * 1024 * 1024  # 10 MB
    ALLOWED_IMAGE_EXTENSIONS: List[str] = [".jpg", ".jpeg", ".png", ".webp", ".gif"]
    ALLOWED_DOCUMENT_EXTENSIONS: List[str] = [".pdf"]

    # Background Jobs
    JOB_WORKER_POLL_INTERVAL: float = 1.0
    JOB_MAX_ATTEMPTS: int = 3

    # AI Usage & Limits
    AI_ENABLED: bool = True
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.8-flash"
    GEMINI_MODEL_NAME: str = "gemini-3.8-flash"
    AI_DAILY_LIMIT_PER_USER: int = 50
    AI_FEATURE_LIMITS: dict = {"post_insight": 30, "notice_draft": 20}

    # Grievance Retention
    GRIEVANCE_RETENTION_DAYS: int = 365

    # Email & OTP Settings (Default to local Mailpit for dev; override in production)
    EMAIL_PROVIDER: str = "resend"  # "resend", "smtp", "mailpit"
    EMAIL_API_KEY: str = ""
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "onboarding@resend.dev"
    EMAIL_FROM_NAME: str = "WardWise"
    SMTP_HOST: str = "localhost"
    SMTP_PORT: int = 1025
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_TLS: bool = False
    DEV_EMAIL_CAPTURE: bool = False
    OTP_EXPIRE_MINUTES: int = 10
    OTP_COOLDOWN_SECONDS: int = 60
    OTP_MAX_ATTEMPTS: int = 5

    @property
    def resend_key(self) -> str:
        return (self.EMAIL_API_KEY or self.RESEND_API_KEY or "").strip()

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls,
        init_settings,
        env_settings,
        dotenv_settings,
        file_secret_settings,
    ):
        # In production environments, system environment variables take strict precedence.
        # In development/test, allow local .env to override stale host user environment vars.
        env_name = os.getenv("ENVIRONMENT", "development").lower()
        if env_name == "production":
            return (
                init_settings,
                env_settings,
                dotenv_settings,
                file_secret_settings,
            )
        return (
            init_settings,
            dotenv_settings,
            env_settings,
            file_secret_settings,
        )

    @field_validator("DATABASE_URL", mode="before")
    def assemble_db_connection(cls, v: str) -> str:
        if isinstance(v, str):
            # Convert standard postgresql:// to postgresql+asyncpg:// if needed
            if v.startswith("postgresql://"):
                return v.replace("postgresql://", "postgresql+asyncpg://", 1)
            if v.startswith("postgres://"):
                return v.replace("postgres://", "postgresql+asyncpg://", 1)
        return v

    @model_validator(mode="after")
    def validate_production_security(self) -> "Settings":
        if str(self.ENVIRONMENT).lower() == "production":
            insecure_defaults = [
                "wardwise-super-secret-key-change-in-production-2026-xyz",
                "change-me-in-production",
                "replace-with-a-secure-random-secret-key-in-production-environments",
            ]
            if self.SECRET_KEY in insecure_defaults or "change-in-production" in self.SECRET_KEY.lower():
                raise ValueError(
                    "CRITICAL SECURITY: In production environment, SECRET_KEY must be changed from the default value."
                )
        return self


settings = Settings()
