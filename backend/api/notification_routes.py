from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from pydantic import BaseModel, EmailStr

from db.database import get_db
from db.models import User, NotificationSetting, NotificationLog
from api.deps import get_org_context, allow_admin

router = APIRouter()

# --- Schemas ---

class NotificationSettingBase(BaseModel):
    name: str
    type: str # email, webhook
    email_to: Optional[str] = None
    webhook_url: Optional[str] = None
    trigger_device_down: bool = True
    trigger_device_up: bool = False
    trigger_high_latency: bool = False
    trigger_discovery_finished: bool = True
    is_active: bool = True

class NotificationSettingCreate(NotificationSettingBase):
    pass

class NotificationSettingUpdate(NotificationSettingBase):
    pass

class NotificationSettingResponse(NotificationSettingBase):
    id: int
    organization_id: int
    
    class Config:
        from_attributes = True

class NotificationLogResponse(BaseModel):
    id: int
    title: str
    message: str
    recipient: str
    status: str
    error_message: Optional[str]
    created_at: str # datetime
    
    class Config:
        from_attributes = True

# --- Routes ---

@router.post("/", response_model=NotificationSettingResponse)
def create_setting(
    setting: NotificationSettingCreate,
    db: Session = Depends(get_db),
    organization_id: Optional[int] = Depends(get_org_context),
    user: User = Depends(allow_admin)
):
    if not organization_id:
        raise HTTPException(status_code=400, detail="Kurum bağlamı gereklidir")
        
    db_setting = NotificationSetting(
        **setting.model_dump(),
        organization_id=organization_id
    )
    db.add(db_setting)
    db.commit()
    db.refresh(db_setting)
    return db_setting

@router.get("/", response_model=List[NotificationSettingResponse])
def get_settings(
    db: Session = Depends(get_db),
    organization_id: Optional[int] = Depends(get_org_context),
    user: User = Depends(allow_admin)
):
    if not organization_id:
        raise HTTPException(status_code=400, detail="Kurum bağlamı gereklidir")
        
    return db.query(NotificationSetting).filter(NotificationSetting.organization_id == organization_id).all()

@router.put("/{setting_id}", response_model=NotificationSettingResponse)
def update_setting(
    setting_id: int,
    setting_update: NotificationSettingUpdate,
    db: Session = Depends(get_db),
    organization_id: Optional[int] = Depends(get_org_context),
    user: User = Depends(allow_admin)
):
    db_setting = db.query(NotificationSetting).filter(
        NotificationSetting.id == setting_id,
        NotificationSetting.organization_id == organization_id
    ).first()
    
    if not db_setting:
        raise HTTPException(status_code=404, detail="Setting not found")
        
    for key, value in setting_update.model_dump(exclude_unset=True).items():
        setattr(db_setting, key, value)
        
    db.commit()
    db.refresh(db_setting)
    return db_setting

@router.delete("/{setting_id}")
def delete_setting(
    setting_id: int,
    db: Session = Depends(get_db),
    organization_id: Optional[int] = Depends(get_org_context),
    user: User = Depends(allow_admin)
):
    db_setting = db.query(NotificationSetting).filter(
        NotificationSetting.id == setting_id,
        NotificationSetting.organization_id == organization_id
    ).first()
    
    if not db_setting:
        raise HTTPException(status_code=404, detail="Setting not found")
        
    db.delete(db_setting)
    db.commit()
    return {"message": "Setting deleted"}

@router.get("/logs", response_model=List[NotificationLogResponse])
def get_logs(
    limit: int = 50,
    db: Session = Depends(get_db),
    organization_id: Optional[int] = Depends(get_org_context),
    user: User = Depends(allow_admin)
):
    if not organization_id:
        raise HTTPException(status_code=400, detail="Kurum bağlamı gereklidir")
        
    return db.query(NotificationLog).filter(
        NotificationLog.organization_id == organization_id
    ).order_by(NotificationLog.created_at.desc()).limit(limit).all()

