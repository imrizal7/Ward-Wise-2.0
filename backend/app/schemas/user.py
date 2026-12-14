from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from backend.app.models.user import UserRole



class UserBase(BaseModel):
    email: EmailStr
    username: str = Field(..., min_length=3, max_length=50)
    full_name: str = Field(..., min_length=2, max_length=100)
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    phone_number: Optional[str] = None
    ward_number: Optional[int] = None
    municipality: Optional[str] = None
    district: Optional[str] = None
    province: Optional[str] = None
    language_preference: Optional[Literal["en", "ne"]] = None


class UserRegister(BaseModel):
    email: EmailStr
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=8, max_length=100)
    full_name: str = Field(..., min_length=2, max_length=100)
    ward_number: int = Field(..., ge=1, le=35)
    municipality: str = Field(..., min_length=1, max_length=100)
    district: str = Field(..., min_length=1, max_length=100)
    province: str = Field(..., min_length=1, max_length=100)
    language_preference: Optional[Literal["en", "ne"]] = "en"



class UserLogin(BaseModel):
    email_or_username: str
    password: str


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=100)
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    phone_number: Optional[str] = None
    ward_number: Optional[int] = None
    municipality: Optional[str] = None
    district: Optional[str] = None
    province: Optional[str] = None
    language_preference: Optional[Literal["en", "ne"]] = None


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str  # maps to full_name or computed
    username: str
    avatar_url: Optional[str] = None
    role: UserRole
    ward_number: Optional[int] = None
    municipality: Optional[str] = None
    location: Optional[str] = None
    is_verified: bool = False


class UserResponse(UserBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    role: UserRole
    is_active: bool
    is_verified: bool
    phone_verified: bool = False
    language_preference: str = "en"
    created_at: datetime
    updated_at: datetime


class RegistrationResponse(BaseModel):
    message: str
    email: str
    user: UserResponse


class Token(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"
    user: UserResponse


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., min_length=1)


class LogoutRequest(BaseModel):
    refresh_token: str = Field(..., min_length=1)


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=100)


class VerifyOtpRequest(BaseModel):
    email: EmailStr
    otp: str = Field(..., pattern=r"^[0-9]{8}$", description="8-digit numeric ASCII OTP")
    purpose: Optional[str] = "registration"


class ResendOtpRequest(BaseModel):
    email: EmailStr
    purpose: Optional[str] = "registration"


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordWithOtpRequest(BaseModel):
    email: EmailStr
    otp: str = Field(..., pattern=r"^[0-9]{8}$", description="8-digit numeric ASCII OTP")
    new_password: str = Field(..., min_length=8, max_length=100)


class OtpResponse(BaseModel):
    message: str
    email: str
    expires_in_seconds: int = 600


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class MessageResponse(BaseModel):
    message: str


class UserStatusUpdate(BaseModel):
    is_active: bool


class UserRoleUpdate(BaseModel):
    role: UserRole


class TokenPayload(BaseModel):
    sub: Optional[str] = None
    exp: Optional[int] = None
    role: Optional[str] = None
