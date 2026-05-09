import httpx
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime
from sqlalchemy.orm import Session
from db.models import NotificationSetting, NotificationLog
from core.logging_config import get_logger
import os
import json

logger = get_logger("notification_service")

class NotificationService:
    def __init__(self):
        # SMTP Settings from ENV (Production-Ready)
        self.smtp_server = os.getenv("SMTP_SERVER", "smtp.gmail.com")
        self.smtp_port = int(os.getenv("SMTP_PORT", "587"))
        self.smtp_user = os.getenv("SMTP_USER")
        self.smtp_pass = os.getenv("SMTP_PASS")
        self.email_from = os.getenv("EMAIL_FROM", "noreply@netmapper.com")

    async def send_notification(self, db: Session, organization_id: int, trigger_type: str, title: str, message: str, context_data: dict = None):
        """
        Main entry point for sending notifications.
        Checks settings and sends to all enabled channels.
        
        trigger_type: 'device_down', 'device_up', 'high_latency', 'discovery_finished'
        """
        
        # 1. Fetch active settings for this organization
        settings = db.query(NotificationSetting).filter(
            NotificationSetting.organization_id == organization_id,
            NotificationSetting.is_active == True
        ).all()
        
        if not settings:
            return

        for setting in settings:
            # Check if this setting enables this trigger
            if not getattr(setting, f"trigger_{trigger_type}", False):
                continue
                
            try:
                if setting.type == "email":
                    await self._send_email(db, setting, title, message)
                elif setting.type == "webhook":
                    await self._send_webhook(db, setting, title, message, context_data)
                    
            except Exception as e:
                logger.error(f"Failed to process notification setting {setting.id}: {e}")

    async def _send_email(self, db: Session, setting: NotificationSetting, title: str, body: str):
        if not self.smtp_user or not self.smtp_pass:
            logger.warning("SMTP credentials not set. Skipping email.")
            return

        recipients = [email.strip() for email in setting.email_to.split(",")]
        
        msg = MIMEMultipart()
        msg['From'] = self.email_from
        msg['To'] = ", ".join(recipients)
        msg['Subject'] = f"[NetMapper] {title}"
        
        msg.attach(MIMEText(body, 'plain'))
        
        log_entry = NotificationLog(
            organization_id=setting.organization_id,
            setting_id=setting.id,
            title=title,
            message=body,
            recipient=setting.email_to,
            status="pending"
        )
        db.add(log_entry)
        db.commit() # Save initial state
        
        try:
            # Blocking call, run in threadpool if high volume
            server = smtplib.SMTP(self.smtp_server, self.smtp_port)
            server.starttls()
            server.login(self.smtp_user, self.smtp_pass)
            server.sendmail(self.email_from, recipients, msg.as_string())
            server.quit()
            
            log_entry.status = "success"
            logger.info(f"Email sent to {recipients}")
            
        except Exception as e:
            log_entry.status = "failed"
            log_entry.error_message = str(e)
            logger.error(f"Email failed: {e}")
            
        finally:
            db.commit()

    async def _send_webhook(self, db: Session, setting: NotificationSetting, title: str, message: str, context_data: dict):
        if not setting.webhook_url:
            return

        payload = {
            "title": title,
            "message": message,
            "timestamp": datetime.utcnow().isoformat(),
            "data": context_data or {}
        }
        
        log_entry = NotificationLog(
            organization_id=setting.organization_id,
            setting_id=setting.id,
            title=title,
            message=message,
            recipient=setting.webhook_url,
            status="pending"
        )
        db.add(log_entry)
        db.commit()
        
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(setting.webhook_url, json=payload)
                response.raise_for_status()
                
            log_entry.status = "success"
            logger.info(f"Webhook sent to {setting.webhook_url}")
            
        except Exception as e:
            log_entry.status = "failed"
            log_entry.error_message = str(e)
            logger.error(f"Webhook failed: {e}")
            
        finally:
            db.commit()

