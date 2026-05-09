import os
from datetime import datetime
from typing import Any, Dict, List, Optional, Sequence

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from api.deps import allow_operator, get_org_context
from db.database import get_db
from db.models import Device, DeviceLog, User, LogAnalysisResult
from services.siem_service import SiemNormalizer
from services.ssh_log_collector import SSHLogCollector
from services.log_analysis_service import (
    analyze_device_logs,
    analyze_log_file_path,
    save_upload_to_temp,
    persist_analysis_result,
)


router = APIRouter()


class DeviceLogBase(BaseModel):
    device_id: Optional[int] = None
    device_ip: Optional[str] = None
    hostname: Optional[str] = None

    category: str = Field(..., description="SYSLOG, SECURITY, PROTOCOL, HARDWARE, SIEM")
    severity: str = Field(..., description="INFO, WARNING, ERROR, CRITICAL")
    message: str

    raw: Optional[str] = None
    details: Optional[Dict[str, Any]] = None
    cef: Optional[str] = None

    timestamp: Optional[datetime] = None


class DeviceLogResponse(DeviceLogBase):
    id: int

    class Config:
        from_attributes = True


class DeviceLogCreate(DeviceLogBase):
    pass


class SSHCollectRequest(BaseModel):
    device_id: int = Field(..., description="SSH logları toplanacak cihaz ID'si")


class LogAnalysisRequest(BaseModel):
    """
    Veritabanındaki DeviceLog kayıtları üzerinden AI analizi isteği.
    """

    device_id: Optional[int] = None
    device_ip: Optional[str] = None
    categories: Optional[List[str]] = Field(
        None, description="Filtrelenecek log kategorileri (SYSLOG, SECURITY, vb.)"
    )
    severity: Optional[str] = Field(
        None, description="INFO, WARNING, ERROR, CRITICAL veya boş (tümü)"
    )
    from_ts: Optional[datetime] = None
    to_ts: Optional[datetime] = None
    limit: int = Field(500, ge=1, le=1000)


class LogAnalysisStatistics(BaseModel):
    total_entries: int
    by_level: Dict[str, int]
    by_category: Dict[str, int]
    time_span: Optional[Dict[str, Any]]


class LogAnalysisResponse(BaseModel):
    id: int
    created_at: datetime
    statistics: LogAnalysisStatistics
    analysis: Dict[str, Any]
    feedback: Dict[str, Any]


def _build_logs_query(
    *,
    db: Session,
    organization_id: int,
    device_id: Optional[int] = None,
    device_ip: Optional[str] = None,
    categories: Optional[Sequence[str]] = None,
    severity: Optional[str] = None,
    from_ts: Optional[datetime] = None,
    to_ts: Optional[datetime] = None,
):
    """
    Hem listeleme hem de analiz endpoint'i için ortak DeviceLog sorgu yardımcı fonksiyonu.
    """
    query = db.query(DeviceLog).filter(DeviceLog.organization_id == organization_id)

    if device_id is not None:
        query = query.filter(DeviceLog.device_id == device_id)

    if device_ip:
        query = query.filter(DeviceLog.device_ip == device_ip)

    if categories:
        query = query.filter(DeviceLog.category.in_(categories))

    if severity:
        query = query.filter(DeviceLog.severity == severity)

    if from_ts is not None:
        query = query.filter(DeviceLog.timestamp >= from_ts)

    if to_ts is not None:
        query = query.filter(DeviceLog.timestamp <= to_ts)

    return query


@router.get("/logs", response_model=List[DeviceLogResponse])
def list_device_logs(
    db: Session = Depends(get_db),
    user: User = Depends(allow_operator),
    organization_id: Optional[int] = Depends(get_org_context),
    device_id: Optional[int] = Query(None),
    device_ip: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    from_ts: Optional[datetime] = Query(
        None, alias="from", description="Başlangıç zamanı (ISO8601)"
    ),
    to_ts: Optional[datetime] = Query(
        None, alias="to", description="Bitiş zamanı (ISO8601)"
    ),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
):
    if not organization_id:
        raise HTTPException(
            status_code=400, detail="Bu işlem için bir kurum bağlamı gereklidir."
        )

    categories = [category] if category else None
    query = _build_logs_query(
        db=db,
        organization_id=organization_id,
        device_id=device_id,
        device_ip=device_ip,
        categories=categories,
        severity=severity,
        from_ts=from_ts,
        to_ts=to_ts,
    )

    logs = (
        query.order_by(DeviceLog.timestamp.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return logs


@router.post("/logs", response_model=DeviceLogResponse)
def create_device_log(
    payload: DeviceLogCreate,
    db: Session = Depends(get_db),
    user: User = Depends(allow_operator),
    organization_id: Optional[int] = Depends(get_org_context),
):
    """
    Harici kaynaklardan veya sistem içi servislerden gelen logları
    merkezi tabloda saklamak için basit bir endpoint.

    Eğer kategori SECURITY veya SIEM ise ve caller CEF alanı göndermiyorsa,
    temel alanlardan otomatik bir CEF olayı üretir.
    """
    if not organization_id:
        raise HTTPException(
            status_code=400, detail="Bu işlem için bir kurum bağlamı gereklidir."
        )

    db_device: Optional[Device] = None
    resolved_device_id: Optional[int] = None

    if payload.device_id is not None:
        db_device = (
            db.query(Device)
            .filter(Device.id == payload.device_id, Device.organization_id == organization_id)
            .first()
        )
    elif payload.device_ip:
        db_device = (
            db.query(Device)
            .filter(Device.ip == payload.device_ip, Device.organization_id == organization_id)
            .first()
        )

    if db_device:
        resolved_device_id = db_device.id

    # CEF üretilmesi gerekiyorsa (özellikle SECURITY / SIEM kategorileri)
    cef_str = payload.cef
    if cef_str is None and payload.category in {"SECURITY", "SIEM"}:
        details = payload.details or {}
        cef_str = SiemNormalizer.to_cef(
            signature_id=details.get("signature_id", payload.category),
            name=details.get("name", payload.message),
            severity=details.get("severity_numeric", 5),
            src_ip=details.get("src_ip"),
            dst_ip=details.get("dst_ip"),
            src_port=details.get("src_port"),
            dst_port=details.get("dst_port"),
            mac=details.get("mac"),
            vlan=str(details.get("vlan")) if details.get("vlan") is not None else None,
            attack_type=details.get("attack_type"),
            extra={
                k: v
                for k, v in details.items()
                if k
                not in {
                    "signature_id",
                    "name",
                    "severity_numeric",
                    "src_ip",
                    "dst_ip",
                    "src_port",
                    "dst_port",
                    "mac",
                    "vlan",
                    "attack_type",
                }
            },
            timestamp=payload.timestamp or datetime.utcnow(),
        )

    db_log = DeviceLog(
        organization_id=organization_id,
        device_id=resolved_device_id,
        device_ip=payload.device_ip or (db_device.ip if db_device else None),
        hostname=payload.hostname or (db_device.hostname if db_device else None),
        category=payload.category,
        severity=payload.severity,
        message=payload.message,
        raw=payload.raw,
        details=payload.details,
        cef=cef_str,
        timestamp=payload.timestamp or datetime.utcnow(),
    )

    db.add(db_log)
    db.commit()
    db.refresh(db_log)
    return db_log


@router.post("/logs/collect/ssh")
def collect_ssh_device_logs(
    payload: SSHCollectRequest,
    db: Session = Depends(get_db),
    user: User = Depends(allow_operator),
    organization_id: Optional[int] = Depends(get_org_context),
):
    """
    Belirli bir cihaz için SSH üzerinden cihaz loglarını okur ve
    otomatik olarak SECURITY kategorisinde DeviceLog kayıtları üretir.

    - Kullanıcı tarafında herhangi bir parsing yapılmasına gerek yoktur.
    - İlk sürüm Cisco benzeri cihaz log formatlarını hedefler.
    """
    if not organization_id:
        raise HTTPException(
            status_code=400, detail="Bu işlem için bir kurum bağlamı gereklidir."
        )

    device = (
        db.query(Device)
        .filter(Device.id == payload.device_id, Device.organization_id == organization_id)
        .first()
    )
    if not device:
        raise HTTPException(status_code=404, detail="Cihaz bulunamadı")

    collector = SSHLogCollector()
    try:
        created = collector.collect_for_device(
            db=db, organization_id=organization_id, device=device
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"SSH logları toplanırken bir hata oluştu: {e}",
        )

    return {
        "device_id": device.id,
        "device_ip": device.ip,
        "created_logs": created,
    }


@router.post("/logs/analyze", response_model=LogAnalysisResponse)
def analyze_logs_from_db(
    payload: LogAnalysisRequest,
    db: Session = Depends(get_db),
    user: User = Depends(allow_operator),
    organization_id: Optional[int] = Depends(get_org_context),
):
    """
    Mevcut DeviceLog kayıtlarını (filtrelere göre) Gemini ile analiz eder.
    """
    if not organization_id:
        raise HTTPException(
            status_code=400, detail="Bu işlem için bir kurum bağlamı gereklidir."
        )

    query = _build_logs_query(
        db=db,
        organization_id=organization_id,
        device_id=payload.device_id,
        device_ip=payload.device_ip,
        categories=payload.categories,
        severity=payload.severity,
        from_ts=payload.from_ts,
        to_ts=payload.to_ts,
    )

    logs: List[DeviceLog] = (
        query.order_by(DeviceLog.timestamp.desc()).limit(payload.limit).all()
    )

    if not logs:
        raise HTTPException(
            status_code=400, detail="Analiz için uygun log kaydı bulunamadı."
        )

    try:
        result = analyze_device_logs(logs)
        # Sonucu veritabanına kaydet
        obj = persist_analysis_result(
            db=db,
            organization_id=organization_id,
            user_id=user.id if user else None,
            source_type="DB",
            source_params={
                "device_id": payload.device_id,
                "device_ip": payload.device_ip,
                "categories": payload.categories,
                "severity": payload.severity,
                "from_ts": payload.from_ts.isoformat() if payload.from_ts else None,
                "to_ts": payload.to_ts.isoformat() if payload.to_ts else None,
                "limit": payload.limit,
            },
            file_name=None,
            result=result,
        )
    except ValueError as ve:
        # Örneğin GEMINI_API_KEY eksikliği vb.
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"AI analizi sırasında bir hata oluştu: {exc}"
        )

    return LogAnalysisResponse(
        id=obj.id,
        created_at=obj.created_at,
        statistics=result["statistics"],
        analysis=result["analysis"],
        feedback=result["feedback"],
    )


@router.post("/logs/analyze/upload", response_model=LogAnalysisResponse)
def analyze_logs_from_upload(
    log_file: UploadFile = File(
        ..., description="Analiz edilecek .log veya .txt dosyası"
    ),
    db: Session = Depends(get_db),
    user: User = Depends(allow_operator),
    organization_id: Optional[int] = Depends(get_org_context),
):
    """
    Kullanıcının yüklediği düz metin log dosyasını Gemini ile analiz eder.
    Veritabanına kayıt yapılmaz, sadece analiz sonucu döndürülür.
    """
    if not organization_id:
        raise HTTPException(
            status_code=400, detail="Bu işlem için bir kurum bağlamı gereklidir."
        )

    filename = log_file.filename or ""
    if not filename:
        raise HTTPException(status_code=400, detail="Dosya adı boş olamaz.")

    ext = os.path.splitext(filename)[1].lower()
    if ext not in {".log", ".txt"}:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz dosya formatı. Sadece .log ve .txt dosyaları kabul edilir.",
        )

    tmp_path = save_upload_to_temp(log_file)

    try:
        result = analyze_log_file_path(tmp_path)
        obj = persist_analysis_result(
            db=db,
            organization_id=organization_id,
            user_id=user.id if user else None,
            source_type="UPLOAD",
            source_params={},
            file_name=filename,
            result=result,
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"AI analizi sırasında bir hata oluştu: {exc}"
        )
    finally:
        try:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
        except Exception:
            # Geçici dosya silinemese de akışı bozmayalım
            pass

    return LogAnalysisResponse(
        id=obj.id,
        created_at=obj.created_at,
        statistics=result["statistics"],
        analysis=result["analysis"],
        feedback=result["feedback"],
    )


@router.get("/logs/analysis/latest", response_model=LogAnalysisResponse)
def get_latest_log_analysis(
    db: Session = Depends(get_db),
    user: User = Depends(allow_operator),
    organization_id: Optional[int] = Depends(get_org_context),
):
    """
    Aktif proje ve kullanıcı için son kaydedilen log analiz sonucunu döndürür.
    """
    if not organization_id:
        raise HTTPException(
            status_code=400, detail="Bu işlem için bir kurum bağlamı gereklidir."
        )

    obj = (
        db.query(LogAnalysisResult)
        .filter(
            LogAnalysisResult.organization_id == organization_id,
            LogAnalysisResult.user_id == user.id,
        )
        .order_by(LogAnalysisResult.created_at.desc())
        .first()
    )

    if not obj:
        raise HTTPException(status_code=404, detail="Kayıtlı analiz sonucu bulunamadı.")

    return LogAnalysisResponse(
        id=obj.id,
        created_at=obj.created_at,
        statistics=obj.statistics,
        analysis=obj.analysis,
        feedback=obj.feedback,
    )
