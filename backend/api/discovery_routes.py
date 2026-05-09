from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, Request
from sqlalchemy.orm import Session
from db.database import get_db
from db.models import User, SNMPCredential, DiscoverySession, Segment, Site
from api.deps import allow_admin, get_org_context
from services.snmp_service import SNMPService
from services.crawler_service import TopologyCrawler
from pydantic import BaseModel, validator
from typing import List, Optional, Dict, Any
from core.logging_config import get_logger
from datetime import datetime
from ipaddress import ip_address, ip_network, AddressValueError
from core.limiter import limiter
from services.notification_service import NotificationService
import asyncio

from services.ssh_service import SSHService

router = APIRouter()
logger = get_logger("discovery_api")

snmp_service = SNMPService()
ssh_service = SSHService()
crawler = TopologyCrawler(snmp_service)
notification_service = NotificationService()

class DiscoveryStart(BaseModel):
    seed_ip: str
    initial_cred: Optional[dict] = None
    site_id: Optional[int] = None
    segment_id: Optional[int] = None
    scan_scope: str = "organization"  # organization, site, segment
    
    class Config:
        extra = "allow"
    
    @validator('seed_ip')
    def validate_ip(cls, v):
        if not v or not isinstance(v, str):
            raise ValueError('IP adresi boş olamaz')
        try:
            if '/' in v:
                ip_network(v, strict=False)
            else:
                ip_address(v)
            return v
        except (ValueError, AddressValueError):
            raise ValueError(f'Geçersiz IP adresi veya subnet formatı: {v}')

class CredentialInput(BaseModel):
    target_ip: str
    connection_type: Optional[str] = "SNMP"
    
    class Config:
        extra = "allow"
    
    @validator('target_ip')
    def validate_target_ip(cls, v):
        """Hedef IP adresini kontrol eder"""
        if not v or not isinstance(v, str):
            raise ValueError('IP adresi boş olamaz')
        try:
            ip_address(v)
            return v
        except (ValueError, AddressValueError):
            raise ValueError(f'Geçersiz IP adresi: {v}')
    version: Optional[int] = 0 # 0: Auto, 2: v2, 3: v3
    community: Optional[str] = "public"
    username: Optional[str] = None
    auth_key: Optional[str] = None
    priv_key: Optional[str] = None

@router.post("/validate")
async def validate_credentials(
    data: CredentialInput,
    user: User = Depends(allow_admin)
):
    # Eğer SSH ise SSH servisini kullan
    if data.connection_type == "SSH":
        logger.info(f"Validating SSH credentials for {data.target_ip}")
        # Port varsayılan 22, ileride eklenebilir
        success = await ssh_service.validate_credentials(data.target_ip, data.username, data.community, port=22) # community -> password
        
        if success:
             return {"status": "success", "message": "SSH Bağlantısı Başarılı", "sysName": f"SSH-{data.target_ip}"}
        else:
             return {"status": "failed", "message": "SSH Bağlantısı Başarısız"}

    params = {
        "version": data.version,
        "community": data.community,
        "username": data.username,
        "auth_key": data.auth_key,
        "priv_key": data.priv_key
    }
    
    logger.info(f"Validating credentials for {data.target_ip}")
    result = await snmp_service._get_request(data.target_ip, "1.3.6.1.2.1.1.5.0", params)
    
    if result:
        logger.info(f"Credential validation success for {data.target_ip}")
        return {"status": "success", "message": "Bağlantı Başarılı", "sysName": result}
    else:
        logger.warning(f"Credential validation failed for {data.target_ip}")
        return {"status": "failed", "message": "Bağlantı Başarısız"}

async def run_discovery_task(session_id: int, seed_ip: str, db: Session):
    """Arka planda çalışacak discovery görevi - DB State Yönetimli"""
    
    # Yeni bir veritabanı oturumu oluştur (Thread-safe olması için)
    # FastAPI dependency injection background task içinde çalışmayabilir,
    # bu yüzden db parametresi session nesnesi olarak geliyor.
    # Ancak background task uzun sürerse session kapanabilir.
    # Doğrusu: SessionLocal() ile yeni session açmak ama şimdilik parametre ile devam edelim
    # (SessionLocal importu için circular dependency olmasın diye parametre olarak session factory almak daha iyi ama
    # basitlik adına mevcut session'ı değil, ID ile yeniden sorgu yapacağız)

    # NOT: Background task içinde DB session yönetimi kritiktir.
    # SessionLocal'i buraya import edip kullanmalıyız.
    from db.database import SessionLocal
    db_session = SessionLocal()
    
    try:
        logger.info(f"[Task] Discovery started for session {session_id}")
        
        # Oturumu çek
        session_record = db_session.query(DiscoverySession).filter(DiscoverySession.id == session_id).first()
        if not session_record:
            logger.error(f"Session {session_id} not found in background task")
            return

        organization_id = session_record.organization_id
        
        # Mevcut session state'ini bir sözlük gibi kullanalım (Crawler uyumluluğu için)
        session_state_dict = {
            "status": "running",
            "unknown_devices": session_record.unknown_devices or [],
            "topology": session_record.current_topology or []
        }
        
        # Periyodik durum kontrolü için DB Session'ı crawler'a aktarmıyoruz ama
        # Crawler döngü içinde status kontrolü yapacak.
        # Bunu sağlamak için bir "Status Checker" callback'i verebiliriz veya
        # Crawler her adımda DB'ye bakabilir (biraz yavaşlatır).
        # En iyisi: session_state_dict referans olarak verilse de, processler arası paylaşılmaz.
        # Çözüm: Crawler içinde DB kontrolü ekledik.

        # Crawler'ı çalıştır
        result = await crawler.start_crawl(seed_ip, db_session, organization_id=organization_id, session_state=session_state_dict)
        
        # Sonuçları DB'ye yaz
        # Session nesnesi expire olmuş olabilir, tekrar fetch et
        session_record = db_session.query(DiscoverySession).filter(DiscoverySession.id == session_id).first()
        
        # Eğer manuel durdurulduysa (paused), status'ü running'den paused'a çek
        # Eğer bitmişse finished yap
        # Crawler break ettiyse (durdurulduysa) queue dolu kalabilir, bunu kaydetmek lazım
        
        if session_record:
            # Eğer crawler kendi durduysa (queue bitti)
            if not crawler.queue:
                 session_record.status = "finished" if not result["unknowns"] else "paused"
                 # BİLDİRİM GÖNDER
                 if session_record.status == "finished":
                     await notification_service.send_notification(
                         db=db_session,
                         organization_id=organization_id,
                         trigger_type="discovery_finished",
                         title="Tarama Tamamlandı",
                         message=f"Keşif tamamlandı. {len(result['map'])} cihaz bulundu."
                     )
            else:
                 # Kullanıcı durdurdu
                 session_record.status = "paused"
            
            session_record.unknown_devices = result["unknowns"]
            session_record.current_topology = result["map"]
            session_record.last_update = datetime.utcnow()
            
            db_session.commit()
            logger.info(f"[Task] Discovery finished for org {organization_id}. Status: {session_record.status}")

    except Exception as e:
        logger.error(f"Discovery task failed: {e}", exc_info=True)
        db_session.rollback()  # Rollback main transaction
        # Hata durumunda status güncelle
        try:
            session_record = db_session.query(DiscoverySession).filter(DiscoverySession.id == session_id).first()
            if session_record:
                session_record.status = "error"
                db_session.commit()
        except Exception:
            db_session.rollback()
    finally:
        db_session.close()

@router.post("/start")
@limiter.limit("5/minute")
async def start_discovery(
    request: Request,
    data: DiscoveryStart,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    if not organization_id:
         raise HTTPException(status_code=400, detail="Kurum bağlamı gereklidir")

    logger.info(f"Starting discovery for org {organization_id} with seed {data.seed_ip}")

    # Varsa eski açık oturumu kapat veya temizle
    active_session = db.query(DiscoverySession).filter(
        DiscoverySession.organization_id == organization_id,
        DiscoverySession.status.in_(["running", "paused"])
    ).first()

    if active_session:
        # Eğer zaten çalışıyorsa, kullanıcı yeni bir tane başlatmak istiyor demektir.
        # Eskisini iptal et/durdur ve yeniye yer aç.
        active_session.status = "cancelled"
        active_session.last_update = datetime.utcnow()
        db.commit()
        logger.info(f"Existing session {active_session.id} cancelled/stopped to start new session for {data.seed_ip}.")

    # Segment seçildiyse ve seed_ip segment'in network_range ise otomatik subnet olarak kullan
    effective_seed = data.seed_ip
    resolved_site_id = data.site_id
    resolved_segment_id = data.segment_id

    if data.segment_id:
        segment = db.query(Segment).filter(Segment.id == data.segment_id).first()
        if segment:
            resolved_site_id = segment.site_id
            if segment.network_range and effective_seed == segment.network_range:
                logger.info(f"Segment CIDR kullanılıyor: {segment.network_range}")

    new_session = DiscoverySession(
        organization_id=organization_id,
        site_id=resolved_site_id,
        segment_id=resolved_segment_id,
        scan_scope=data.scan_scope,
        seed_ip=effective_seed,
        status="running",
        unknown_devices=[],
        current_topology=[]
    )
    db.add(new_session)
    db.commit()
    db.refresh(new_session)
    
    # Connection Type bilgisini logla (ve credential kaydında da sakla)
    connection_type = "SNMP"
    if data.initial_cred and "connection_type" in data.initial_cred:
         connection_type = data.initial_cred["connection_type"] or "SNMP"
    logger.info(f"Session {new_session.id} started with connection type: {connection_type}")

    # Initial Credential Kaydı
    # NOT: Burada kaydedilen profil, sadece bu seed IP için otomatik denensin diye
    # target_ip alanını da dolduruyoruz. Böylece tüm v2 cihazlara yayılmaz.
    if data.initial_cred:
        exists = db.query(SNMPCredential).filter(
            SNMPCredential.name == f"Seed-{data.seed_ip}",
            SNMPCredential.organization_id == organization_id
        ).first()
        
        if not exists:
            new_cred = SNMPCredential(
                name=f"Seed-{data.seed_ip}",
                version=data.initial_cred.get("version", 2),
                community=data.initial_cred.get("community", "public"),
                username=data.initial_cred.get("username"),
                auth_key=data.initial_cred.get("auth_key"),
                priv_key=data.initial_cred.get("priv_key"),
                organization_id=organization_id,
                target_ip=data.seed_ip,  # Bu profil sadece bu IP için geçerli olsun
                connection_type=connection_type,
            )
            db.add(new_cred)
            db.commit()

    # Background Task Başlat
    # Session ID'yi parametre olarak geçiriyoruz
    background_tasks.add_task(run_discovery_task, new_session.id, data.seed_ip, None) 
    # Not: db parametresi task içinde SessionLocal ile yeniden oluşturulacak, buradaki db task'a geçmez.
    
    return {"status": "started", "message": "Discovery started in background", "session_id": new_session.id}

@router.post("/stop")
async def stop_discovery(
    db: Session = Depends(get_db),
    user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    if not organization_id:
         raise HTTPException(status_code=400, detail="Kurum bağlamı gereklidir")
         
    active_session = db.query(DiscoverySession).filter(
        DiscoverySession.organization_id == organization_id,
        DiscoverySession.status == "running"
    ).first()
    
    if not active_session:
        return {"message": "Aktif tarama bulunamadı", "status": "idle"}
        
    active_session.status = "paused"
    active_session.last_update = datetime.utcnow()
    db.commit()
    
    logger.info(f"Discovery session {active_session.id} stopped by user.")
    return {"message": "Tarama durduruldu", "status": "paused"}

@router.post("/resume")
async def resume_discovery(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    if not organization_id:
         raise HTTPException(status_code=400, detail="Kurum bağlamı gereklidir")
         
    paused_session = db.query(DiscoverySession).filter(
        DiscoverySession.organization_id == organization_id,
        DiscoverySession.status == "paused"
    ).first()
    
    if not paused_session:
        raise HTTPException(status_code=400, detail="Duraklatılmış tarama bulunamadı")
        
    paused_session.status = "running"
    db.commit()
    
    logger.info(f"Resuming discovery session {paused_session.id}")
    
    # Kaldığı yerden devam etmesi için task'ı tekrar tetikle
    background_tasks.add_task(run_discovery_task, paused_session.id, paused_session.seed_ip, None)
    
    return {"message": "Tarama devam ettiriliyor", "status": "running"}

@router.get("/status")
def get_status(
    db: Session = Depends(get_db),
    user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    if not organization_id:
        return {"status": "idle"}
        
    # En son aktif veya bitmiş oturumu getir
    session = db.query(DiscoverySession).filter(
        DiscoverySession.organization_id == organization_id
    ).order_by(DiscoverySession.last_update.desc()).first()

    if not session:
        return {"status": "idle", "unknown_devices": []}
        
    return {
        "status": session.status,
        "unknown_devices": session.unknown_devices,
        "last_update": session.last_update
    }

@router.post("/resolve")
async def resolve_unknown(
    data: CredentialInput,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    if not organization_id:
         raise HTTPException(status_code=400, detail="Kurum bağlamı gereklidir")
         
    # En güncel discovery oturumunu bul (running/paused/finished öncelikli)
    session = db.query(DiscoverySession).filter(
        DiscoverySession.organization_id == organization_id,
        DiscoverySession.status.in_(["running", "paused", "finished"])
    ).order_by(DiscoverySession.last_update.desc()).first()
    
    if not session:
        raise HTTPException(status_code=400, detail="No discovery session found")

    logger.info(f"Resolving unknown device {data.target_ip} for org {organization_id}")

    # Credential Ekle
    # Burada da target_ip'i dolduruyoruz ki bu profil sadece bu cihaz için otomatik denensin.
    new_cred = SNMPCredential(
        name=f"Auto-Added for {data.target_ip}",
        version=data.version,
        community=data.community,
        username=data.username,
        auth_key=data.auth_key,
        priv_key=data.priv_key,
        organization_id=organization_id,
        target_ip=data.target_ip,
        connection_type=data.connection_type or "SNMP",
    )
    db.add(new_cred)
    
    # Listeden çıkar
    current_unknowns = list(session.unknown_devices or [])  # Kopyasını al
    if data.target_ip in current_unknowns:
        current_unknowns.remove(data.target_ip)
        session.unknown_devices = current_unknowns  # Güncelle (SQLAlchemy JSON mutable takibi zor olabilir, atama yapmak güvenli)
        
    # Eğer tüm unknown cihazlar çözüldüyse ve tarama bitmemişse finished'e çek
    if not current_unknowns and session.status not in ["finished", "error"]:
        session.status = "finished"
        logger.info(f"All unknown devices resolved for session {session.id}")
        
    session.last_update = datetime.utcnow()
    db.commit()

    # --- Mevcut taramanın üzerine ekleyerek devam etme mantığı ---
    try:
        # 1) Eğer discovery hala RUNNING ise, canlı crawler kuyruğuna bu IP'yi tekrar ekle.
        # Böylece mevcut harita korunur, yeni credential ile bu cihazdan içeri doğru genişler.
        if session.status == "running":
            try:
                # Unknown listesinde varsa kaldır
                if data.target_ip in crawler.unknown_devices:
                    crawler.unknown_devices = [
                        ip for ip in crawler.unknown_devices if ip != data.target_ip
                    ]
                # Daha önce visited olarak işaretlendiyse tekrar taranabilmesi için kaldır
                if data.target_ip in crawler.visited_ips:
                    crawler.visited_ips.discard(data.target_ip)
                # Kuyruğa ekle (tekrar eklememek için kontrol et)
                if data.target_ip not in crawler.queue:
                    crawler.queue.append(data.target_ip)

                logger.info(f"Re-queued resolved device {data.target_ip} for live discovery.")
            except Exception as e:
                logger.error(f"Failed to update crawler state for resolved device {data.target_ip}: {e}", exc_info=True)

        # 2) Eğer discovery PAUSED veya FINISHED durumda ise, aynı session ve mevcut haritayı
        # kullanarak bu IP'yi yeni seed gibi ele alan arka plan görevi başlat.
        elif session.status in ["paused", "finished"]:
            # Status'ü running'e çek ki crawler DB'den kontrol ederken bu oturumu aktif görsün.
            session.status = "running"
            session.last_update = datetime.utcnow()
            db.commit()

            background_tasks.add_task(run_discovery_task, session.id, data.target_ip, None)
            logger.info(f"Background discovery task scheduled for resolved device {data.target_ip} in session {session.id}.")

    except Exception as e:
        logger.error(f"Post-resolve discovery continuation failed for {data.target_ip}: {e}", exc_info=True)
    
    return {"message": "Credential added", "status": session.status}


@router.get("/scope-tree")
def get_scope_tree(
    db: Session = Depends(get_db),
    user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    """Tarama kapsamı seçimi için organization > site > segment ağacı döner"""
    if not organization_id:
        return {"sites": []}

    sites = db.query(Site).filter(
        Site.organization_id == organization_id,
        Site.is_active == True
    ).all()

    tree = []
    for site in sites:
        segments = db.query(Segment).filter(
            Segment.site_id == site.id,
            Segment.is_active == True
        ).all()
        tree.append({
            "id": site.id,
            "name": site.name,
            "site_type": site.site_type,
            "segments": [
                {
                    "id": seg.id,
                    "name": seg.name,
                    "network_range": seg.network_range,
                    "vlan_id": seg.vlan_id,
                    "gateway_ip": seg.gateway_ip,
                }
                for seg in segments
            ]
        })

    return {"sites": tree}
