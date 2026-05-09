from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from core.logging_config import get_logger
from db.models import AuditLog, Device, DeviceLog
from services.siem_service import SiemNormalizer

logger = get_logger("log_service")


def create_audit_log(
    db: Session,
    user_id: int,
    action: str,
    target: Optional[str] = None,
    details: Optional[str] = None,
) -> AuditLog:
    """
    Uygulama içi yönetim aksiyonları için basit audit log kaydı.
    UI'da gösterilen "Audit" amaçlı kullanılır, SIEM ile doğrudan ilişkili değildir.
    """
    log = AuditLog(
        user_id=user_id,
        action=action,
        target=target,
        details=details,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return log


class SSHLogService:
    """
    SSH üzerinden gerçekleştirilen işlemler için merkezi SIEM log üreticisi.

    Desteklenen log türleri (README'deki tabloya uyumlu):
    - Authentication  -> Kimlik doğrulama giriş/başarı/başarısızlıkları
    - Authorization   -> Yetki yükseltme, privilege level değişimi
    - Komut logları   -> Çalıştırılan komutlar ve sonuçları
    - Config değişik. -> Çalışan / startup config üzerindeki değişiklikler
    - Session logları -> Oturum açma, kapama, timeout vb.

    Tüm kayıtlar DeviceLog tablosuna SECURITY veya SIEM kategorisinde yazılır.
    Trafik / STP metrikleri burada tutulmaz (SSH kapsamı dışında).
    """

    def __init__(self, organization_id: int):
        self.organization_id = organization_id

    # ---- Public API -----------------------------------------------------

    def log_authentication(
        self,
        db: Session,
        *,
        device: Optional[Device] = None,
        device_ip: Optional[str] = None,
        hostname: Optional[str] = None,
        username: Optional[str] = None,
        src_ip: Optional[str] = None,
        success: bool,
        method: str = "SSH_PASSWORD",
        reason: Optional[str] = None,
        raw: Optional[str] = None,
    ) -> DeviceLog:
        """
        SSH Authentication olayı.
        """
        severity = "INFO" if success else "ERROR"
        event = "AUTH_SUCCESS" if success else "AUTH_FAILURE"

        message = (
            f"SSH authentication {'success' if success else 'failed'} "
            f"for user '{username or '-'}' from {src_ip or 'unknown'}"
        )
        if reason and not success:
            message += f" ({reason})"

        details: Dict[str, Any] = {
            "event_type": "authentication",
            "event": event,
            "username": username,
            "src_ip": src_ip,
            "auth_method": method,
            "reason": reason,
        }

        return self._create_security_log(
            db=db,
            device=device,
            device_ip=device_ip,
            hostname=hostname,
            severity=severity,
            message=message,
            raw=raw,
            details=details,
            signature_id=event,
            name="SSH Authentication",
        )

    def log_authorization(
        self,
        db: Session,
        *,
        device: Optional[Device] = None,
        device_ip: Optional[str] = None,
        hostname: Optional[str] = None,
        username: Optional[str] = None,
        src_ip: Optional[str] = None,
        role_before: Optional[str] = None,
        role_after: Optional[str] = None,
        success: bool = True,
        reason: Optional[str] = None,
        raw: Optional[str] = None,
    ) -> DeviceLog:
        """
        Yetki seviyesi değişimi / enable modu vb. için Authorization olayı.
        """
        severity = "INFO" if success else "WARNING"
        event = "AUTHZ_CHANGE_SUCCESS" if success else "AUTHZ_CHANGE_FAILED"

        message = (
            f"SSH authorization change for user '{username or '-'}' "
            f"({role_before or 'unknown'} -> {role_after or 'unknown'})"
        )
        if not success and reason:
            message += f" failed: {reason}"

        details: Dict[str, Any] = {
            "event_type": "authorization",
            "event": event,
            "username": username,
            "src_ip": src_ip,
            "role_before": role_before,
            "role_after": role_after,
            "reason": reason,
        }

        return self._create_security_log(
            db=db,
            device=device,
            device_ip=device_ip,
            hostname=hostname,
            severity=severity,
            message=message,
            raw=raw,
            details=details,
            signature_id=event,
            name="SSH Authorization",
        )

    def log_command(
        self,
        db: Session,
        *,
        device: Optional[Device] = None,
        device_ip: Optional[str] = None,
        hostname: Optional[str] = None,
        username: Optional[str] = None,
        src_ip: Optional[str] = None,
        command: str,
        exit_status: Optional[int] = None,
        output: Optional[str] = None,
        is_config_mode: bool = False,
    ) -> DeviceLog:
        """
        Çalıştırılan her komut için komut/log kaydı.
        """
        success = exit_status in (0, None)
        severity = "INFO" if success else "WARNING"
        event = "COMMAND_EXEC" if success else "COMMAND_ERROR"

        message = (
            f"SSH command executed by '{username or '-'}': {command} "
            f"(status={exit_status if exit_status is not None else 'unknown'})"
        )

        details: Dict[str, Any] = {
            "event_type": "command",
            "event": event,
            "username": username,
            "src_ip": src_ip,
            "command": command,
            "exit_status": exit_status,
            "is_config_mode": is_config_mode,
        }

        return self._create_security_log(
            db=db,
            device=device,
            device_ip=device_ip,
            hostname=hostname,
            severity=severity,
            message=message,
            raw=output,
            details=details,
            signature_id=event,
            name="SSH Command Execution",
        )

    def log_config_change(
        self,
        db: Session,
        *,
        device: Optional[Device] = None,
        device_ip: Optional[str] = None,
        hostname: Optional[str] = None,
        username: Optional[str] = None,
        src_ip: Optional[str] = None,
        change_summary: str,
        diff: Optional[str] = None,
        saved_to_startup: bool = False,
    ) -> DeviceLog:
        """
        Çalışan veya başlatma konfigürasyonundaki değişiklikler.
        """
        severity = "WARNING"
        event = "CONFIG_CHANGE"

        message = (
            f"SSH config change by '{username or '-'}' on {device_ip or hostname or 'unknown device'}: "
            f"{change_summary}"
        )

        details: Dict[str, Any] = {
            "event_type": "config_change",
            "event": event,
            "username": username,
            "src_ip": src_ip,
            "summary": change_summary,
            "saved_to_startup": saved_to_startup,
        }

        return self._create_security_log(
            db=db,
            device=device,
            device_ip=device_ip,
            hostname=hostname,
            severity=severity,
            message=message,
            raw=diff,
            details=details,
            signature_id=event,
            name="SSH Config Change",
        )

    def log_session(
        self,
        db: Session,
        *,
        device: Optional[Device] = None,
        device_ip: Optional[str] = None,
        hostname: Optional[str] = None,
        username: Optional[str] = None,
        src_ip: Optional[str] = None,
        event: str,
        started_at: Optional[datetime] = None,
        ended_at: Optional[datetime] = None,
        reason: Optional[str] = None,
    ) -> DeviceLog:
        """
        Oturum başlama, bitiş veya timeout olayları.

        event: "SESSION_START" | "SESSION_END" | "SESSION_TIMEOUT" vb.
        """
        severity = "INFO"
        if event == "SESSION_TIMEOUT":
            severity = "WARNING"

        message = (
            f"SSH session event '{event}' for user '{username or '-'}' "
            f"from {src_ip or 'unknown'}"
        )
        if reason:
            message += f" ({reason})"

        duration_ms: Optional[int] = None
        if started_at and ended_at:
            duration_ms = int((ended_at - started_at).total_seconds() * 1000)

        details: Dict[str, Any] = {
            "event_type": "session",
            "event": event,
            "username": username,
            "src_ip": src_ip,
            "reason": reason,
            "started_at": started_at.isoformat() if started_at else None,
            "ended_at": ended_at.isoformat() if ended_at else None,
            "duration_ms": duration_ms,
        }

        return self._create_security_log(
            db=db,
            device=device,
            device_ip=device_ip,
            hostname=hostname,
            severity=severity,
            message=message,
            raw=None,
            details=details,
            signature_id=event,
            name="SSH Session",
        )

    # ---- Internal helpers -----------------------------------------------

    def _create_security_log(
        self,
        *,
        db: Session,
        device: Optional[Device],
        device_ip: Optional[str],
        hostname: Optional[str],
        severity: str,
        message: str,
        raw: Optional[str],
        details: Optional[Dict[str, Any]],
        signature_id: str,
        name: str,
    ) -> DeviceLog:
        """
        SECURITY kategorisinde tek nokta log yaratıcı.
        Aynı zamanda CEF (SIEM) stringini de üretir.
        """
        if not self.organization_id:
            raise ValueError("SSHLogService kullanımı için organization_id zorunludur.")

        # Device önceliklidir, IP/hostname fallback olarak kullanılır
        resolved_device_id: Optional[int] = device.id if device else None
        final_ip = device.ip if device and device.ip else device_ip
        final_hostname = device.hostname if device and device.hostname else hostname

        timestamp = datetime.utcnow()

        # CEF normalizasyonu
        cef_str = SiemNormalizer.to_cef(
            signature_id=signature_id,
            name=name,
            severity=self._severity_to_numeric(severity),
            src_ip=details.get("src_ip") if details else None,
            dst_ip=final_ip,
            attack_type=details.get("event_type") if details else None,
            extra=details or {},
            timestamp=timestamp,
        )

        db_log = DeviceLog(
            organization_id=self.organization_id,
            device_id=resolved_device_id,
            device_ip=final_ip,
            hostname=final_hostname,
            category="SECURITY",
            severity=severity,
            message=message,
            raw=raw,
            details=details,
            cef=cef_str,
            timestamp=timestamp,
        )

        db.add(db_log)
        db.commit()
        db.refresh(db_log)

        logger.info(
            "SSH security log created",
            extra={
                "organization_id": self.organization_id,
                "device_ip": final_ip,
                "event": details.get("event") if details else None,
            },
        )

        return db_log

    @staticmethod
    def _severity_to_numeric(severity: str) -> int:
        """
        CEF için string severity -> numeric şiddet dönüşümü.
        Basit varsayılan eşleme: INFO=3, WARNING=5, ERROR=7, CRITICAL=9
        """
        mapping = {
            "INFO": 3,
            "WARNING": 5,
            "ERROR": 7,
            "CRITICAL": 9,
        }
        return mapping.get(severity.upper(), 3)
