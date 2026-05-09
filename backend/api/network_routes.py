from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, WebSocket, WebSocketDisconnect, Query, status
from sqlalchemy.orm import Session
from db.database import get_db, SessionLocal
from db.models import Device, Service, SNMPInfo, User, SNMPCredential
from services.scanner_service import NetworkScanner
from services.topology_service import TopologyDiscoverer
from services.snmp_service import SNMPService
from services.log_service import create_audit_log
from services.auth_service import AuthService
from core.logging_config import get_logger
from typing import List, Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel, validator
from ipaddress import ip_network, AddressValueError
from services import speed_service, traffic_service
import asyncio
from api.deps import allow_admin, allow_operator, allow_viewer, get_org_context

router = APIRouter()
logger = get_logger("network_api")
scanner = NetworkScanner()
topology = TopologyDiscoverer()
snmp_service = SNMPService() 

# Pydantic Modelleri
class ServiceSchema(BaseModel):
    port: int
    protocol: str
    service_name: str
    state: str
    version: Optional[str] = None
    
    class Config:
        from_attributes = True

class DeviceSchema(BaseModel):
    id: int
    ip: str
    mac: Optional[str]
    hostname: Optional[str]
    vendor: Optional[str]
    os_family: Optional[str]
    is_online: bool
    organization_id: int
    last_seen: Optional[datetime] = None
    first_seen: Optional[datetime] = None
    services: List[ServiceSchema] = []

    class Config:
        from_attributes = True


class TopologyNodeSchema(BaseModel):
    id: int
    ip: str
    hostname: Optional[str]
    vendor: Optional[str]
    device_type: Optional[str]
    is_online: bool
    organization_id: int
    last_seen: Optional[datetime] = None

    class Config:
        from_attributes = True


class TopologyLinkSchema(BaseModel):
    source: str
    target: str
    protocol: Optional[str] = None


class SubgraphResponseSchema(BaseModel):
    root: TopologyNodeSchema
    neighbors: List[TopologyNodeSchema]
    links: List[TopologyLinkSchema]

class ScanRequest(BaseModel):
    subnet: str
    
    @validator('subnet')
    def validate_subnet(cls, v):
        """Subnet formatını kontrol eder"""
        if not v or not isinstance(v, str):
            raise ValueError('Subnet boş olamaz')
        try:
            ip_network(v, strict=False)
            return v
        except (ValueError, AddressValueError):
            raise ValueError(f'Geçersiz subnet formatı: {v}. Örnek: 192.168.1.0/24')

@router.post("/scan")
async def start_scan(
    request: ScanRequest, 
    background_tasks: BackgroundTasks, 
    db: Session = Depends(get_db),
    current_user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    """
    Arka planda taramayı başlatır.
    """
    if not organization_id:
        raise HTTPException(status_code=400, detail="Bu işlem için bir kurum bağlamı gereklidir.")

    logger.info(f"SCAN İSTEĞİ GELDİ: {request.subnet} (User: {current_user.username}, Org: {organization_id})")
    
    create_audit_log(db, current_user.id, "SCAN_STARTED", request.subnet, f"Network Scan Triggered for Org {organization_id}")

    def run_scan_background(subnet: str, pid: int):
        """Background task with its own DB session"""
        scan_db = SessionLocal()
        try:
            # Scanner servisine organization_id iletiliyor
            scanner.scan_subnet(subnet, scan_db, organization_id=pid)
        finally:
            scan_db.close()

    try:
        background_tasks.add_task(run_scan_background, request.subnet, organization_id)
        return {"message": f"Tarama başlatıldı: {request.subnet}. Sonuçlar Kurum #{organization_id} veritabanına yazılacak."}
    except Exception as e:
        logger.error(f"API HATASI: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Tarama başlatılamadı. Lütfen tekrar deneyin.")

@router.get("/devices", response_model=List[DeviceSchema])
def get_devices(
    db: Session = Depends(get_db),
    current_user: User = Depends(allow_viewer),
    organization_id: Optional[int] = Depends(get_org_context),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0)
):
    query = db.query(Device)
    if organization_id:
        query = query.filter(Device.organization_id == organization_id)
    else:
        # Superuser global view
        pass
    return query.offset(offset).limit(limit).all()

@router.get("/devices/{device_id}", response_model=DeviceSchema)
def get_device_detail(
    device_id: int, 
    db: Session = Depends(get_db),
    current_user: User = Depends(allow_viewer),
    organization_id: Optional[int] = Depends(get_org_context)
):
    query = db.query(Device).filter(Device.id == device_id)
    
    if organization_id:
        query = query.filter(Device.organization_id == organization_id)
        
    device = query.first()
    
    if not device:
        raise HTTPException(status_code=404, detail="Cihaz bulunamadı veya erişim yetkiniz yok")
    return device

@router.get("/devices/{device_id}/details")
async def get_device_realtime_details(
    device_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(allow_viewer),
    organization_id: Optional[int] = Depends(get_org_context)
):
    """
    Cihaza SNMP üzerinden bağlanıp anlık detayları çeker.
    """
    query = db.query(Device).filter(Device.id == device_id)
    if organization_id:
        query = query.filter(Device.organization_id == organization_id)
    device = query.first()

    if not device:
        raise HTTPException(status_code=404, detail="Cihaz bulunamadı")

    # SNMP Bağlantısı
    # Önce cihazın IP'si ile özel bir credential kaydedilmiş mi bakalım
    # Değilse, proje genelindeki credential'ları deneyelim (veya ilkini alalım)
    
    # Projeye ait SNMP profillerini ara
    cred_query = db.query(SNMPCredential).filter(SNMPCredential.organization_id == organization_id)
    credentials = cred_query.all()
    
    # Test edilecek parametre listesi
    params_list = []
    
    # 1. Veritabanındaki kayıtlı profiller
    for c in credentials:
        params_list.append({
            "version": c.version,
            "community": c.community,
            "username": c.username,
            "auth_key": c.auth_key,
            "priv_key": c.priv_key
        })
        
    # 2. Varsayılan "public"
    params_list.append({"version": 2, "community": "public"})

    last_error = None
    
    for params in params_list:
        try:
            details = await snmp_service.get_device_details(device.ip, params)
            # Başarılı olursa dön
            if details:
                return details
        except Exception as e:
            last_error = str(e)
            continue

    # Hiçbiri çalışmazsa
    return {"error": f"SNMP Bağlantı Hatası (Tüm profiller denendi): {last_error}"}

@router.delete("/devices/{device_id}")
def delete_device(
    device_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    query = db.query(Device).filter(Device.id == device_id)
    if organization_id:
        query = query.filter(Device.organization_id == organization_id)
        
    device = query.first()
    if not device:
        raise HTTPException(status_code=404, detail="Cihaz bulunamadı")
    
    ip_address = device.ip
    db.delete(device)
    db.commit()
    
    create_audit_log(db, current_user.id, "DELETE_DEVICE", ip_address, f"Device {device_id} deleted from Org {organization_id}")
    
    return {"message": "Cihaz silindi", "id": device_id}

@router.get("/topology")
async def get_topology(
    db: Session = Depends(get_db),
    current_user: User = Depends(allow_viewer),
    organization_id: Optional[int] = Depends(get_org_context)
):
    # Topology service de organization_id almalı
    links = await topology.build_topology(db, organization_id=organization_id)
    return {"links": links}


@router.get("/topology/subgraph", response_model=SubgraphResponseSchema)
async def get_topology_subgraph(
    device_id: Optional[int] = Query(None),
    root_ip: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(allow_viewer),
    organization_id: Optional[int] = Depends(get_org_context),
):
    """
    Belirli bir cihaz (genellikle switch/router) için yalnızca o cihaza doğrudan
    bağlı komşu cihazları içeren alt topolojiyi döndürür.
    """
    if not organization_id:
        raise HTTPException(
            status_code=400, detail="Bu işlem için bir kurum bağlamı gereklidir."
        )

    if not device_id and not root_ip:
        raise HTTPException(
            status_code=400,
            detail="root_ip veya device_id parametrelerinden en az biri sağlanmalıdır.",
        )

    # Eğer device_id geldiyse IP'yi DB'den bul
    if device_id is not None:
        device_query = db.query(Device).filter(Device.id == device_id)
        device_query = device_query.filter(Device.organization_id == organization_id)
        device = device_query.first()

        if not device:
            raise HTTPException(status_code=404, detail="Cihaz bulunamadı")

        root_ip = device.ip

    assert root_ip is not None  # type checker için

    root_device, neighbors, links = await topology.get_subgraph_for_root(
        db, organization_id=organization_id, root_ip=root_ip
    )

    if not root_device:
        raise HTTPException(
            status_code=404,
            detail="Root cihaz veya alt topoloji bilgisi bulunamadı.",
        )

    return {
        "root": root_device,
        "neighbors": neighbors,
        "links": links,
    }

@router.get("/speedtest")
async def run_speedtest(current_user: User = Depends(allow_operator)):
    """
    Asenkron hız testi çalıştırır (Thread Pool'da).
    """
    try:
        # Senkron işlemi thread pool'a göndererek ana döngünün bloklanmasını engelliyoruz
        result = await asyncio.to_thread(speed_service.run_speed_test_sync)
        return result
    except Exception as e:
        logger.error(f"Speedtest error: {e}")
        raise HTTPException(status_code=500, detail="Speedtest failed")

@router.websocket("/ws/traffic")
async def websocket_traffic(
    websocket: WebSocket,
    token: Optional[str] = Query(None)
):
    # 1. Authentication
    if not token:
        logger.error("WebSocket Error: Token missing")
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    payload = AuthService.decode_token(token)
    if not payload:
        logger.error("WebSocket Error: Invalid token")
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    # 2. Connection
    await websocket.accept()
    try:
        # Trafik izleme kuyruğunu dinle
        while True:
            data = await traffic_service.traffic_monitor.packet_queue.get()
            await websocket.send_json(data)
    except WebSocketDisconnect:
        logger.info("Client disconnected from Traffic Stream")
    except Exception as e:
        logger.error(f"WebSocket Error: {e}")
