from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from db.database import get_db
from db.models import Monitor, Device, User
from api.deps import allow_admin, allow_operator, get_org_context
from services.monitor_service import ServiceMonitor
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

router = APIRouter()

class MonitorCreate(BaseModel):
    type: str # HTTP, TCP, ICMP
    name: str
    target: str
    interval: int = 60

class MonitorResponse(MonitorCreate):
    id: int
    status: str
    latency: Optional[int]
    last_checked: datetime
    
    class Config:
        from_attributes = True

@router.post("/devices/{device_id}/monitors", response_model=MonitorResponse)
def create_monitor(
    device_id: int,
    monitor: MonitorCreate,
    db: Session = Depends(get_db),
    user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    query = db.query(Device).filter(Device.id == device_id)
    if organization_id:
        query = query.filter(Device.organization_id == organization_id)
        
    device = query.first()
    
    if not device:
        raise HTTPException(status_code=404, detail="Cihaz bulunamadı veya erişim yetkiniz yok")

    db_monitor = Monitor(
        device_id=device_id,
        **monitor.model_dump()
    )
    db.add(db_monitor)
    db.commit()
    db.refresh(db_monitor)
    return db_monitor

@router.get("/devices/{device_id}/monitors", response_model=List[MonitorResponse])
def get_monitors(
    device_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(allow_operator),
    organization_id: Optional[int] = Depends(get_org_context)
):
    query = db.query(Device).filter(Device.id == device_id)
    if organization_id:
        query = query.filter(Device.organization_id == organization_id)
    device = query.first()
    
    if not device:
        raise HTTPException(status_code=404, detail="Cihaz bulunamadı veya erişim yetkiniz yok")

    return db.query(Monitor).filter(Monitor.device_id == device_id).all()

@router.post("/monitors/{monitor_id}/check")
async def check_monitor(
    monitor_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(allow_operator),
    organization_id: Optional[int] = Depends(get_org_context)
):
    monitor = db.query(Monitor).join(Device).filter(Monitor.id == monitor_id).first()
    
    if not monitor:
        raise HTTPException(status_code=404, detail="Monitör bulunamadı")
        
    if organization_id and monitor.device.organization_id != organization_id:
        raise HTTPException(status_code=403, detail="Bu monitörü kontrol etme yetkiniz yok")

    result = {}
    if monitor.type == "HTTP":
        result = await ServiceMonitor.check_http(monitor.target)
    elif monitor.type == "TCP":
        host = monitor.device.ip
        port: int
        try:
            port = int(monitor.target)
        except ValueError:
            parts = monitor.target.split(":")
            host = parts[0]
            port = int(parts[1])
            
        result = await ServiceMonitor.check_tcp(host, port)
    elif monitor.type == "ICMP":
        result = await ServiceMonitor.check_icmp(monitor.device.ip)

    monitor.status = result["status"]
    monitor.latency = result.get("latency") if result.get("latency") != "N/A" else 0
    monitor.last_checked = datetime.utcnow()
    
    db.commit()
    db.refresh(monitor)
    
    return monitor

@router.delete("/monitors/{monitor_id}")
def delete_monitor(
    monitor_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    monitor = db.query(Monitor).join(Device).filter(Monitor.id == monitor_id).first()
    
    if not monitor:
        raise HTTPException(status_code=404, detail="Monitör bulunamadı")
        
    if organization_id and monitor.device.organization_id != organization_id:
        raise HTTPException(status_code=403, detail="Bu monitörü silme yetkiniz yok")
    
    db.delete(monitor)
    db.commit()
    return {"message": "Silindi"}
