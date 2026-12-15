from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field
from backend.app.models.post import (
    PostScope,
    PostSourceType,
    PostStatus,
    PostType,
    PostVisibility,
)


class PostMediaSchema(BaseModel):
    type: str = Field("image", description="'image' | 'video'")
    url: str
    alt: Optional[str] = "Post attachment"
    variant: Optional[str] = "full"
    categoryLabel: Optional[str] = None
    headline: Optional[str] = None
    summary: Optional[str] = None

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class PostAuthorSummary(BaseModel):
    id: Optional[str] = None
    name: str
    avatarUrl: Optional[str] = None
    profileTo: Optional[str] = None

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class PostCommunityRef(BaseModel):
    id: str
    name: str
    to: Optional[str] = None

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class PostCreate(BaseModel):
    content: Optional[str] = Field(None, description="Alias for body")
    body: Optional[str] = Field(None, min_length=1, max_length=10000)
    type: PostType = PostType.TEXT
    language: str = "ne"
    source_type: PostSourceType = PostSourceType.GLOBAL
    source_id: Optional[str] = None
    visibility: PostVisibility = PostVisibility.PUBLIC
    scope: PostScope = PostScope.NATIONAL
    status: PostStatus = PostStatus.PUBLISHED
    location_label: Optional[str] = None
    ward_number: Optional[int] = None
    municipality: Optional[str] = None
    community_id: Optional[str] = None
    media: Optional[PostMediaSchema] = None
    media_attachments: Optional[List[Dict[str, Any]]] = None

    def get_body(self) -> str:
        """Resolve body from either content or body field."""
        res = self.body or self.content
        if not res:
            raise ValueError("Post body or content is required")
        return res


class PostUpdate(BaseModel):
    content: Optional[str] = Field(None, max_length=10000)
    body: Optional[str] = Field(None, max_length=10000)
    type: Optional[PostType] = None
    language: Optional[str] = None
    visibility: Optional[PostVisibility] = None
    scope: Optional[PostScope] = None
    status: Optional[PostStatus] = None
    location_label: Optional[str] = None
    ward_number: Optional[int] = None
    municipality: Optional[str] = None
    media: Optional[PostMediaSchema] = None
    media_attachments: Optional[List[Dict[str, Any]]] = None


class PostResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: str
    author: Optional[PostAuthorSummary] = None
    community: Optional[PostCommunityRef] = None
    content: str
    body: str
    type: PostType = PostType.TEXT
    language: str = "ne"
    source_type: str = "global"
    source_id: Optional[str] = None
    sourceType: Optional[str] = None
    sourceId: Optional[str] = None
    visibility: PostVisibility
    scope: PostScope
    status: PostStatus = PostStatus.PUBLISHED
    is_deleted: bool = False
    isDeleted: Optional[bool] = None
    moderation_flags: Optional[Dict[str, Any]] = Field(default_factory=dict)
    moderationFlags: Optional[Dict[str, Any]] = Field(default_factory=dict)
    media_attachments: Optional[List[Dict[str, Any]]] = Field(default_factory=list)
    mediaAttachments: Optional[List[Dict[str, Any]]] = Field(default_factory=list)
    locationLabel: Optional[str] = None
    wardNumber: Optional[int] = None
    municipality: Optional[str] = None
    media: Optional[PostMediaSchema] = None
    likeCount: int = 0
    commentCount: int = 0
    shareCount: int = 0
    isLiked: bool = False
    isSaved: bool = False
    geminiSummary: Optional[str] = None
    createdAt: datetime
    createdAtLabel: str
    updatedAt: Optional[datetime] = None


class FeedFilterParams(BaseModel):
    scope: Optional[str] = None  # all, national, ward, community
    ward_number: Optional[int] = None
    municipality: Optional[str] = None
    community_id: Optional[str] = None
    source_type: Optional[str] = None
    post_type: Optional[str] = None
    cursor: Optional[str] = None
    page: int = 1
    page_size: int = 20
