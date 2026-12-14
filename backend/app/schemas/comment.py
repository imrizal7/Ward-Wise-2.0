from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class CommentAuthorSummary(BaseModel):
    id: str
    name: str
    avatarUrl: Optional[str] = None

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class CommentCreate(BaseModel):
    content: str = Field(default="", min_length=1, max_length=2000)
    body: Optional[str] = Field(default=None, max_length=2000)
    parent_id: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def resolve_content(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if not data.get("content") and data.get("body"):
                data["content"] = data["body"]
        return data


class CommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: str
    postId: str
    author: CommentAuthorSummary
    content: str
    parentId: Optional[str] = None
    depth: int = 0
    isDeleted: bool = False
    createdAt: datetime
    createdAtLabel: str
    replies: Optional[List["CommentResponse"]] = None
