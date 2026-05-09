from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from db.database import get_db
from db.models import User, Organization, Site, Segment
from services.auth_service import AuthService, ACCESS_TOKEN_EXPIRE_MINUTES
from pydantic import BaseModel
from datetime import timedelta
from typing import Optional, List
from api.deps import get_current_active_user, get_current_active_superuser, get_org_context
from core.limiter import limiter

router = APIRouter()

# --- Schemas ---
class Token(BaseModel):
    access_token: str
    token_type: str
    organization_id: Optional[int] = None
    role: str
    is_superuser: bool

class OrganizationCreate(BaseModel):
    name: str
    description: Optional[str] = None
    org_type: Optional[str] = None
    contact_person: Optional[str] = None
    contact_email: Optional[str] = None
    contact_phone: Optional[str] = None
    address: Optional[str] = None

class OrganizationUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    org_type: Optional[str] = None
    contact_person: Optional[str] = None
    contact_email: Optional[str] = None
    contact_phone: Optional[str] = None
    address: Optional[str] = None

class OrganizationResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    org_type: Optional[str] = None
    contact_person: Optional[str] = None
    contact_email: Optional[str] = None
    contact_phone: Optional[str] = None
    address: Optional[str] = None
    is_active: bool

    class Config:
        from_attributes = True

class SiteCreate(BaseModel):
    name: str
    site_type: str = "branch"
    location: Optional[str] = None
    description: Optional[str] = None
    parent_site_id: Optional[int] = None

class SiteUpdate(BaseModel):
    name: Optional[str] = None
    site_type: Optional[str] = None
    location: Optional[str] = None
    description: Optional[str] = None
    parent_site_id: Optional[int] = None

class SegmentResponse(BaseModel):
    id: int
    site_id: int
    name: str
    network_range: Optional[str] = None
    vlan_id: Optional[int] = None
    gateway_ip: Optional[str] = None
    description: Optional[str] = None
    is_active: bool

    class Config:
        from_attributes = True

class SiteResponse(BaseModel):
    id: int
    organization_id: int
    parent_site_id: Optional[int] = None
    name: str
    site_type: str
    location: Optional[str] = None
    description: Optional[str] = None
    is_active: bool
    children: List['SiteResponse'] = []
    segments: List[SegmentResponse] = []

    class Config:
        from_attributes = True

SiteResponse.model_rebuild()

class SegmentCreate(BaseModel):
    name: str
    network_range: Optional[str] = None
    vlan_id: Optional[int] = None
    gateway_ip: Optional[str] = None
    description: Optional[str] = None

class SegmentUpdate(BaseModel):
    name: Optional[str] = None
    network_range: Optional[str] = None
    vlan_id: Optional[int] = None
    gateway_ip: Optional[str] = None
    description: Optional[str] = None

class UserCreate(BaseModel):
    username: str
    password: str
    email: Optional[str] = None
    role: str = "viewer"
    organization_id: Optional[int] = None


class UserUpdate(BaseModel):
    role: Optional[str] = None
    password: Optional[str] = None


class UserResponse(BaseModel):
    id: int
    username: str
    email: Optional[str] = None
    role: str
    is_active: bool
    is_superuser: bool
    organization_id: Optional[int] = None
    organization: Optional[OrganizationResponse] = None

    class Config:
        from_attributes = True

# --- Auth Routes ---

@router.post("/token", response_model=Token)
@limiter.limit("5/minute")
async def login_for_access_token(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == form_data.username).first()
    if not user or not AuthService.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    if not user.is_superuser and user.organization_id:
        org = db.query(Organization).filter(Organization.id == user.organization_id).first()
        if not org or not org.is_active:
             raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Kurum hesabınız pasif durumdadır. Lütfen yönetici ile iletişime geçin.",
            )

    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    
    access_token = AuthService.create_access_token(
        data={
            "sub": user.username, 
            "role": user.role,
            "oid": user.organization_id,
            "sup": user.is_superuser
        },
        expires_delta=access_token_expires
    )
    return {
        "access_token": access_token, 
        "token_type": "bearer",
        "organization_id": user.organization_id,
        "role": user.role,
        "is_superuser": user.is_superuser
    }

@router.post("/refresh", response_model=Token)
@limiter.limit("30/minute")
async def refresh_access_token(
    request: Request,
    current_user: User = Depends(get_current_active_user),
):
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)

    access_token = AuthService.create_access_token(
        data={
            "sub": current_user.username,
            "role": current_user.role,
            "oid": current_user.organization_id,
            "sup": current_user.is_superuser,
        },
        expires_delta=access_token_expires,
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "organization_id": current_user.organization_id,
        "role": current_user.role,
        "is_superuser": current_user.is_superuser,
    }

@router.post("/register", response_model=UserResponse)
def register_user(
    user: UserCreate, 
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    target_org_id = None

    if current_user.is_superuser:
        target_org_id = user.organization_id
    elif current_user.role == "admin" and current_user.organization_id:
        target_org_id = current_user.organization_id
        if user.organization_id and user.organization_id != current_user.organization_id:
             raise HTTPException(status_code=403, detail="Başka bir kuruma kullanıcı ekleyemezsiniz")
    else:
        raise HTTPException(status_code=403, detail="Kullanıcı ekleme yetkiniz yok")

    db_user = db.query(User).filter(User.username == user.username).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Bu kullanıcı adı zaten kayıtlı")

    hashed_password = AuthService.get_password_hash(user.password)
    
    new_user = User(
        username=user.username,
        email=user.email,
        hashed_password=hashed_password,
        role=user.role,
        organization_id=target_org_id,
        is_superuser=False
    )
    
    try:
        db.add(new_user)
        db.commit()
        db.refresh(new_user)
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
        
    return new_user

@router.get("/users/me", response_model=UserResponse)
async def read_users_me(current_user: User = Depends(get_current_active_user)):
    return current_user

# --- Organization Management (Superuser Only) ---

@router.post("/organizations", response_model=OrganizationResponse)
def create_organization(
    org: OrganizationCreate,
    db: Session = Depends(get_db),
    superuser: User = Depends(get_current_active_superuser)
):
    existing = db.query(Organization).filter(Organization.name == org.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Bu isimde bir kurum zaten mevcut")
    
    new_org = Organization(**org.model_dump())
    db.add(new_org)
    db.commit()
    db.refresh(new_org)
    return new_org

@router.get("/organizations", response_model=List[OrganizationResponse])
def list_organizations(
    db: Session = Depends(get_db),
    superuser: User = Depends(get_current_active_superuser)
):
    return db.query(Organization).all()

@router.delete("/organizations/{org_id}")
def toggle_organization(
    org_id: int,
    db: Session = Depends(get_db),
    superuser: User = Depends(get_current_active_superuser)
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Kurum bulunamadı")
    
    if not org.is_active:
         org.is_active = True
         msg = "Kurum aktifleştirildi"
    else:
         org.is_active = False
         msg = "Kurum pasife alındı"

    db.commit()
    return {"message": msg, "is_active": org.is_active}

@router.put("/organizations/{org_id}", response_model=OrganizationResponse)
def update_organization(
    org_id: int,
    org_update: OrganizationUpdate,
    db: Session = Depends(get_db),
    superuser: User = Depends(get_current_active_superuser)
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Kurum bulunamadı")
    
    update_data = org_update.model_dump(exclude_unset=True)
    if "name" in update_data and update_data["name"] != org.name:
        existing = db.query(Organization).filter(Organization.name == update_data["name"]).first()
        if existing:
            raise HTTPException(status_code=400, detail="Bu kurum adı zaten kullanılıyor")
    
    for key, value in update_data.items():
        setattr(org, key, value)
        
    db.commit()
    db.refresh(org)
    return org

# --- Site Management ---

@router.get("/organizations/{org_id}/sites", response_model=List[SiteResponse])
def list_sites(
    org_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    if not current_user.is_superuser and current_user.organization_id != org_id:
        raise HTTPException(status_code=403, detail="Bu kurumun alanlarını görüntüleme yetkiniz yok")
    
    root_sites = db.query(Site).filter(
        Site.organization_id == org_id,
        Site.parent_site_id == None
    ).all()
    return root_sites

@router.post("/organizations/{org_id}/sites", response_model=SiteResponse)
def create_site(
    org_id: int,
    site: SiteCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Kurum bulunamadı")
    
    if site.parent_site_id:
        parent = db.query(Site).filter(
            Site.id == site.parent_site_id,
            Site.organization_id == org_id
        ).first()
        if not parent:
            raise HTTPException(status_code=404, detail="Üst alan bulunamadı")

    new_site = Site(organization_id=org_id, **site.model_dump())
    db.add(new_site)
    db.commit()
    db.refresh(new_site)
    return new_site

@router.put("/sites/{site_id}", response_model=SiteResponse)
def update_site(
    site_id: int,
    site_update: SiteUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    site = db.query(Site).filter(Site.id == site_id).first()
    if not site:
        raise HTTPException(status_code=404, detail="Alan bulunamadı")
    
    update_data = site_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(site, key, value)
    
    db.commit()
    db.refresh(site)
    return site

@router.delete("/sites/{site_id}")
def delete_site(
    site_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    site = db.query(Site).filter(Site.id == site_id).first()
    if not site:
        raise HTTPException(status_code=404, detail="Alan bulunamadı")
    
    db.delete(site)
    db.commit()
    return {"message": "Alan silindi"}

# --- Segment Management ---

@router.get("/sites/{site_id}/segments", response_model=List[SegmentResponse])
def list_segments(
    site_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    return db.query(Segment).filter(Segment.site_id == site_id).all()

@router.post("/sites/{site_id}/segments", response_model=SegmentResponse)
def create_segment(
    site_id: int,
    segment: SegmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    site = db.query(Site).filter(Site.id == site_id).first()
    if not site:
        raise HTTPException(status_code=404, detail="Alan bulunamadı")
    
    new_segment = Segment(site_id=site_id, **segment.model_dump())
    db.add(new_segment)
    db.commit()
    db.refresh(new_segment)
    return new_segment

@router.put("/segments/{segment_id}", response_model=SegmentResponse)
def update_segment(
    segment_id: int,
    segment_update: SegmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    segment = db.query(Segment).filter(Segment.id == segment_id).first()
    if not segment:
        raise HTTPException(status_code=404, detail="Segment bulunamadı")
    
    update_data = segment_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(segment, key, value)
    
    db.commit()
    db.refresh(segment)
    return segment

@router.delete("/segments/{segment_id}")
def delete_segment(
    segment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    segment = db.query(Segment).filter(Segment.id == segment_id).first()
    if not segment:
        raise HTTPException(status_code=404, detail="Segment bulunamadı")
    
    db.delete(segment)
    db.commit()
    return {"message": "Segment silindi"}

# --- User Management ---

@router.get("/organizations/my/users", response_model=List[UserResponse])
def list_org_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    if current_user.is_superuser:
         return db.query(User).all()
    
    if not current_user.organization_id:
        return []
        
    return db.query(User).filter(User.organization_id == current_user.organization_id).all()


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    user_to_delete = db.query(User).filter(User.id == user_id).first()
    if not user_to_delete:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    
    if current_user.is_superuser:
        pass
    elif current_user.role == "admin" and current_user.organization_id:
        if user_to_delete.organization_id != current_user.organization_id:
            raise HTTPException(status_code=403, detail="Başka bir kurumun kullanıcısını silemezsiniz")
        if user_to_delete.id == current_user.id:
            raise HTTPException(status_code=400, detail="Kendinizi silemezsiniz")
    else:
        raise HTTPException(status_code=403, detail="Yetkiniz yok")
        
    db.delete(user_to_delete)
    db.commit()
    return {"message": "Kullanıcı silindi"}

@router.put("/users/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    user_update: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    user_to_update = db.query(User).filter(User.id == user_id).first()
    if not user_to_update:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
        
    if current_user.is_superuser:
        pass
    elif current_user.role == "admin" and current_user.organization_id:
        if user_to_update.organization_id != current_user.organization_id:
            raise HTTPException(status_code=403, detail="Başka bir kurumun kullanıcısını güncelleyemezsiniz")
    else:
        raise HTTPException(status_code=403, detail="Yetkiniz yok")

    if user_update.role:
        user_to_update.role = user_update.role
    
    if user_update.password:
        user_to_update.hashed_password = AuthService.get_password_hash(user_update.password)
        
    db.commit()
    db.refresh(user_to_update)
    return user_to_update
