from fastapi import Depends, HTTPException, status, Header, Query
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from db.database import get_db
from db.models import User
from services.auth_service import AuthService
from typing import List, Optional

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token")

async def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    payload = AuthService.decode_token(token)
    if payload is None:
        raise credentials_exception
    username: str = payload.get("sub")
    if username is None:
        raise credentials_exception
    
    user = db.query(User).filter(User.username == username).first()
    if user is None:
        raise credentials_exception
    return user

async def get_current_active_user(current_user: User = Depends(get_current_user)):
    if not current_user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user

def get_current_active_superuser(current_user: User = Depends(get_current_active_user)):
    if not current_user.is_superuser:
        raise HTTPException(
            status_code=403, detail="The user doesn't have enough privileges"
        )
    return current_user

class RoleChecker:
    def __init__(self, allowed_roles: List[str]):
        self.allowed_roles = allowed_roles

    def __call__(self, user: User = Depends(get_current_active_user)):
        if user.is_superuser:
            return user
            
        if user.role not in self.allowed_roles:
            raise HTTPException(status_code=403, detail="Operation not permitted")
        return user

allow_admin = RoleChecker(["admin"])
allow_operator = RoleChecker(["admin", "operator"])
allow_viewer = RoleChecker(["admin", "operator", "viewer"])

def get_org_context(
    x_organization_id: Optional[int] = Header(None),
    organization_id: Optional[int] = Query(None),
    user: User = Depends(get_current_active_user)
):
    """Returns organization_id for the current request context. Superusers can switch org via header/query."""
    if user.is_superuser:
        return x_organization_id or organization_id or None
    return user.organization_id


def require_org_context(
    organization_id: Optional[int] = Depends(get_org_context)
):
    """Dependency that raises 400 if organization context is missing."""
    if not organization_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu işlem için bir kurum bağlamı gereklidir.",
        )
    return organization_id
