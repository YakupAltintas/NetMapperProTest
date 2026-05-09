import asyncio
import aiohttp
import time
from typing import Dict, Any
from sqlalchemy.orm import Session
from db.models import Monitor, Device
from datetime import datetime
from services.notification_service import NotificationService
from core.logging_config import get_logger

logger = get_logger("monitor_service")

class ServiceMonitor:
    def __init__(self):
        self.notification_service = NotificationService()

    async def run_monitoring_cycle(self, db: Session, organization_id: int):
        """
        Runs a full monitoring cycle for all monitors in an organization.
        Checks status, updates DB, and triggers notifications on state change.
        """
        monitors = db.query(Monitor).join(Device).filter(Device.organization_id == organization_id).all()
        
        tasks = []
        for monitor in monitors:
            tasks.append(self.check_and_update(db, monitor))
            
        await asyncio.gather(*tasks)
        db.commit()

    async def check_and_update(self, db: Session, monitor: Monitor):
        prev_status = monitor.status
        result = {"status": "UNKNOWN", "latency": 0}

        try:
            if monitor.type == "HTTP":
                result = await self.check_http(monitor.target)
            elif monitor.type == "TCP":
                host = monitor.device.ip # Use device IP as default host
                port = int(monitor.target)
                result = await self.check_tcp(host, port)
            elif monitor.type == "ICMP":
                result = await self.check_icmp(monitor.target)
            
            # Update DB
            monitor.status = result["status"]
            monitor.latency = int(result["latency"]) if isinstance(result["latency"], (int, float)) else 0
            monitor.last_checked = datetime.utcnow()
            
            # State Change Detection & Notification
            if prev_status != "UNKNOWN" and prev_status != monitor.status:
                logger.info(f"Monitor {monitor.name} changed state: {prev_status} -> {monitor.status}")
                
                trigger = "device_down" if monitor.status == "DOWN" else "device_up"
                title = f"Alert: {monitor.name} is {monitor.status}"
                message = f"Monitor '{monitor.name}' on device {monitor.device.ip} is now {monitor.status}. Latency: {monitor.latency}ms"
                
                await self.notification_service.send_notification(
                    db=db,
                    organization_id=monitor.device.organization_id,
                    trigger_type=trigger,
                    title=title,
                    message=message,
                    context_data={"monitor_id": monitor.id, "device_ip": monitor.device.ip}
                )

        except Exception as e:
            logger.error(f"Error checking monitor {monitor.id}: {e}")

    @staticmethod
    async def check_http(url: str, timeout: int = 5) -> Dict[str, Any]:
        """
        HTTP/HTTPS servisinin durumunu ve yanıt süresini kontrol eder.
        """
        if not url.startswith("http"):
            url = f"http://{url}"
            
        start_time = time.time()
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(url, timeout=timeout) as response:
                    latency = (time.time() - start_time) * 1000 # ms
                    return {
                        "status": "UP" if response.status < 400 else "DOWN",
                        "code": response.status,
                        "latency": round(latency, 2),
                        "error": None
                    }
        except Exception as e:
            return {
                "status": "DOWN",
                "code": 0,
                "latency": 0,
                "error": str(e)
            }

    @staticmethod
    async def check_tcp(host: str, port: int, timeout: int = 3) -> Dict[str, Any]:
        """
        TCP Port kontrolü (Örn: SQL Server 1433, SSH 22)
        """
        start_time = time.time()
        try:
            reader, writer = await asyncio.wait_for(
                asyncio.open_connection(host, port), timeout=timeout
            )
            writer.close()
            await writer.wait_closed()
            latency = (time.time() - start_time) * 1000
            return {
                "status": "UP",
                "latency": round(latency, 2),
                "error": None
            }
        except Exception as e:
            return {
                "status": "DOWN",
                "latency": 0,
                "error": str(e)
            }

    @staticmethod
    async def check_icmp(host: str) -> Dict[str, Any]:
        """
        Basit ICMP Ping kontrolü (Sistem komutu kullanarak)
        """
        # Not: ICMP genelde root yetkisi ister, bu yüzden sistem ping'i kullanıyoruz
        proc = await asyncio.create_subprocess_shell(
            f"ping -n 1 -w 1000 {host}", # Windows (-n), Linux için -c
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        stdout, stderr = await proc.communicate()
        
        if proc.returncode == 0:
            # Çıktıdan süreyi parse etmek karmaşık olabilir, şimdilik sadece UP/DOWN
            return {"status": "UP", "latency": "N/A", "error": None}
        else:
            return {"status": "DOWN", "latency": 0, "error": "Host unreachable"}

