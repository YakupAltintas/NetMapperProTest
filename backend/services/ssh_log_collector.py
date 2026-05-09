from __future__ import annotations

import re
import time
from typing import Optional

import paramiko
from sqlalchemy.orm import Session

from core.logging_config import get_logger
from core.security import crypto_service
from db.models import Device, SNMPCredential
from services.log_service import SSHLogService

logger = get_logger("ssh_log_collector")


class SSHLogCollector:
    """
    SSH üzerinden cihazların kendi log çıktısını okuyup
    SIEM uyumlu olarak DeviceLog tablosuna yazan yardımcı servis.

    Notlar:
    - İlk sürüm Cisco benzeri network cihazlarının syslog çıktısına göre
      basit regex eşleşmeleri yapar (SEC_LOGIN, CONFIG_I, CFGLOG_LOGGEDCMD vb.).
    - Kullanılan SSH kullanıcı adı/şifresi SNMPCredential tablosundan alınır
      (username + community şifre şeklinde, discovery crawler ile uyumlu).
    """

    def __init__(self, timeout: int = 8, max_lines: int = 200) -> None:
        self.timeout = timeout
        self.max_lines = max_lines

    # ------------------------------------------------------------------ #
    # Public API
    # ------------------------------------------------------------------ #

    def collect_for_device(self, db: Session, organization_id: int, device: Device) -> int:
        """
        Verilen cihaz için SSH ile bağlanır, son N log satırını okur ve
        parse edip SSHLogService üzerinden DeviceLog'a yazar.

        Dönüş: Oluşturulan log kaydı sayısı.
        """
        cred = self._get_ssh_credential_for_device(db, organization_id, device.ip)
        if not cred:
            logger.warning(
                f"SSHLogCollector: Organizasyon {organization_id} / IP {device.ip} için SSH credential bulunamadı."
            )
            return 0

        password = cred.community or ""
        try:
            password = crypto_service.decrypt(password)
        except Exception:
            # Eski/plain kayıtlar için şifrelenmemiş haliyle devam et
            pass

        raw_logs = self._fetch_device_logs(
            ip=device.ip,
            username=cred.username or "",
            password=password,
        )
        if not raw_logs:
            return 0

        log_service = SSHLogService(organization_id=organization_id)
        created = 0

        for line in raw_logs.splitlines():
            try:
                if self._handle_cisco_like_line(
                    db=db,
                    log_service=log_service,
                    device=device,
                    line=line.strip(),
                ):
                    created += 1
            except Exception as e:
                logger.error(f"SSHLogCollector: Satır işlenemedi: {e} | line={line!r}")

        logger.info(
            f"SSHLogCollector: Organizasyon {organization_id} / IP {device.ip} için {created} log kaydı üretildi."
        )
        return created

    # ------------------------------------------------------------------ #
    # Internal helpers
    # ------------------------------------------------------------------ #

    def _get_ssh_credential_for_device(
        self, db: Session, organization_id: int, device_ip: str
    ) -> Optional[SNMPCredential]:
        """
        Discovery crawler ile aynı mantıkta:
        - Önce target_ip == device_ip olanlar
        - Sonra organizasyon genelinde username'i dolu ilk credential.
        """
        # 1) IP'e özel kayıt
        cred = (
            db.query(SNMPCredential)
            .filter(
                SNMPCredential.organization_id == organization_id,
                SNMPCredential.target_ip == device_ip,
                SNMPCredential.username.isnot(None),
            )
            .first()
        )
        if cred:
            return cred

        # 2) Organizasyon genelinde ilk SSH uyumlu kayıt
        return (
            db.query(SNMPCredential)
            .filter(
                SNMPCredential.organization_id == organization_id,
                SNMPCredential.username.isnot(None),
            )
            .first()
        )

    def _fetch_device_logs(self, ip: str, username: str, password: str, port: int = 22) -> str:
        """
        Cisco benzeri cihazlardan show logging çıktısını toplar.
        """
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())

        try:
            logger.info(f"SSHLogCollector: {ip} cihazına bağlanılıyor (user={username})")
            client.connect(
                hostname=ip,
                port=port,
                username=username,
                password=password,
                timeout=self.timeout,
                allow_agent=False,
                look_for_keys=False,
            )

            shell = client.invoke_shell()
            time.sleep(1)
            if shell.recv_ready():
                shell.recv(65535)

            # Sayfa limiti kaldır
            shell.send("terminal length 0\n")
            time.sleep(0.5)
            if shell.recv_ready():
                shell.recv(65535)

            # Son N log satırını getir (Cisco IOS tarzı)
            shell.send(f"show logging | last {self.max_lines}\n")

            output = ""
            start = time.time()
            last_data = time.time()
            max_wait = self.timeout

            while time.time() - start < max_wait:
                if shell.recv_ready():
                    data = shell.recv(65535).decode("utf-8", errors="ignore")
                    output += data
                    last_data = time.time()
                else:
                    if output and (time.time() - last_data > 1.5):
                        break
                    time.sleep(0.1)

            logger.debug(
                f"SSHLogCollector: {ip} cihazından {len(output)} byte log çıktısı alındı."
            )
            return output
        except Exception as e:
            logger.error(f"SSHLogCollector: {ip} cihazından log alınamadı: {e}")
            return ""
        finally:
            client.close()

    # ------------------------------------------------------------------ #
    # Line parsers (Cisco-like)
    # ------------------------------------------------------------------ #

    def _handle_cisco_like_line(
        self,
        *,
        db: Session,
        log_service: SSHLogService,
        device: Device,
        line: str,
    ) -> bool:
        """
        Tek bir syslog satırını parse eder ve eşleşen olayı log_service ile yazar.
        Birden fazla pattern'e uyması beklenmez; ilk eşleşmede True döner.
        """
        if not line or "%" not in line:
            return False

        # Satır başındaki timestamp ve hostname kısmını at
        # Ör: "Jan 10 12:34:56 switch01 %SEC_LOGIN-5-LOGIN_SUCCESS: ..."
        try:
            percent_idx = line.index("%")
            payload = line[percent_idx:]
        except ValueError:
            payload = line

        # Authentication Success / Failure
        m = re.search(
            r"%SEC_LOGIN-\d+-(LOGIN_SUCCESS|LOGIN_FAILED):\s+Login (Success|failed)\s+\[user:\s*(?P<user>\S+)\]\s*\[Source:\s*(?P<src_ip>[\d\.]+)\].*?(?:\[Reason:\s*(?P<reason>[^\]]+)\])?",
            payload,
        )
        if m:
            event = m.group(1)
            success = event == "LOGIN_SUCCESS"
            username = m.group("user")
            src_ip = m.group("src_ip")
            reason = m.group("reason")

            log_service.log_authentication(
                db,
                device=device,
                username=username,
                src_ip=src_ip,
                success=success,
                reason=reason,
                raw=line,
            )
            return True

        # Komut logları
        m = re.search(
            r"%PARSER-\d+-CFGLOG_LOGGEDCMD:\s+User:(?P<user>\S+)\s+logged command:\s*(?P<cmd>.+)$",
            payload,
        )
        if m:
            username = m.group("user")
            cmd = m.group("cmd").strip()
            log_service.log_command(
                db,
                device=device,
                username=username,
                command=cmd,
                output=None,
                is_config_mode="config" in cmd.lower(),
            )
            return True

        # Config değişiklikleri
        m = re.search(
            r"%SYS-\d+-CONFIG_I:\s+Configured from\s+(?P<src>[\w/]+)\s+by\s+(?P<user>\S+)(?:\s+\((?P<src_ip>[\d\.]+)\))?",
            payload,
        )
        if m:
            username = m.group("user")
            src_ip = m.group("src_ip")
            src = m.group("src")
            summary = f"Configured from {src}"
            log_service.log_config_change(
                db,
                device=device,
                username=username,
                src_ip=src_ip,
                change_summary=summary,
                diff=line,
                saved_to_startup="startup" in line.lower(),
            )
            return True

        # Session start / end
        m = re.search(
            r"%SYS-\d+-(LOGIN|LOGOUT):\s+User\s+(?P<user>\S+)\s+.*\s+from\s+(?P<src_ip>[\d\.]+)",
            payload,
        )
        if m:
            event_type = m.group(1)
            username = m.group("user")
            src_ip = m.group("src_ip")
            event = "SESSION_START" if event_type == "LOGIN" else "SESSION_END"
            log_service.log_session(
                db,
                device=device,
                username=username,
                src_ip=src_ip,
                event=event,
                reason=None,
            )
            return True

        return False


