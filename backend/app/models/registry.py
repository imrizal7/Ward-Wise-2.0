"""Central model registry for SQLAlchemy and Alembic.

Person 1 maintains this file.
When Person 2 or Person 3 creates new models, Person 1 reviews and imports
them here to guarantee a single metadata source and prevent migration divergence.
"""

from backend.app.db.base import Base
from backend.app.models.base import BaseModel, IDMixin, SoftDeleteMixin, TimestampMixin
from backend.app.models.user import User, UserRole
from backend.app.models.auth import EmailVerificationOTP, PasswordResetToken, RefreshToken
from backend.app.models.post import (
    Post,
    PostType,
    PostSourceType,
    PostVisibility,
    PostScope,
    PostStatus,
)
from backend.app.models.comment import Comment
from backend.app.models.reaction import Reaction
from backend.app.models.saved_post import SavedPost
from backend.app.models.stored_file import StoredFile, StoredFileStatus
from backend.app.models.job_record import JobRecord, JobStatus
from backend.app.modules.notices.models import (
    ExtractionResult,
    GovernmentNotice,
    HelloSarkarGrievance,
    NoticeAuditEvent,
    NoticeDocument,
    NoticeDraft,
    PublicationRecord,
    ReviewDecision,
)
from backend.app.modules.grievances.models import Grievance, GrievanceEvent
from backend.app.modules.communities.models import (
    Community,
    CommunityCategory,
    CommunityMemberRole,
    CommunityMembership,
    CommunityMembershipStatus,
    CommunityRule,
    CommunityVisibility,
)
from backend.app.modules.events.models import (
    Event,
    EventRSVP,
    EventStatus,
    EventVisibility,
    RSVPStatus,
)
from backend.app.modules.notifications.models import (
    Notification,
    NotificationPreference,
    NotificationType,
)
from backend.app.modules.ai.models import AIUsageRecord

__all__ = [
    "Base",
    "BaseModel",
    "IDMixin",
    "TimestampMixin",
    "SoftDeleteMixin",
    "User",
    "UserRole",
    "EmailVerificationOTP",
    "PasswordResetToken",
    "RefreshToken",
    "Post",
    "PostType",
    "PostSourceType",
    "PostVisibility",
    "PostScope",
    "PostStatus",
    "Comment",
    "Reaction",
    "SavedPost",
    "Community",
    "CommunityCategory",
    "CommunityMemberRole",
    "CommunityMembership",
    "CommunityMembershipStatus",
    "CommunityRule",
    "CommunityVisibility",
    "Event",
    "EventRSVP",
    "EventStatus",
    "EventVisibility",
    "RSVPStatus",
    "Notification",
    "NotificationPreference",
    "NotificationType",
    "AIUsageRecord",
]
