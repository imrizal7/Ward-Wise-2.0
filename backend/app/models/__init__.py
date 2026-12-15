"""SQLAlchemy models package.

Import models.registry explicitly when registering models for Alembic.
Avoid importing the full registry during package initialization.
"""