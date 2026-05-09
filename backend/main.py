import os
import shutil
from typing import Any, Dict

import asyncio
import psutil
import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from sqlalchemy import text

from core.settings import settings
from db.database import engine, Base, SessionLocal
from db.models import User 
from api import auth_routes, discovery_routes, network_routes, settings_routes, monitor_routes, notification_routes, report_routes, log_routes, simulation_routes
from services.traffic_service import traffic_monitor
from services.auth_service import AuthService
from core.logging_config import get_logger
from core.limiter import limiter

logger = get_logger("main")

# Veritabanı tablolarını oluştur
Base.metadata.create_all(bind=engine)

from starlette.middleware.base import BaseHTTPMiddleware

# Security Headers Middleware
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        # API için strict CSP
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        return response

app = FastAPI(title="NetMapper Pro API", version="2.0.0")

# Security Middleware Ekle
app.add_middleware(SecurityHeadersMiddleware)

# Rate Limiter Setup
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

# CORS Ayarları (ENV üzerinden yönetim)
env_origins = os.getenv("CORS_ORIGINS")
if env_origins:
    origins = [o.strip() for o in env_origins.split(",")]
    logger.info(f"CORS origins loaded from ENV: {origins}")
else:
    # Default development origins (Vite 5173, fallback portları 5154, 5174 vb.)
    origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5154",
        "http://127.0.0.1:5154",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:3000",
    ]
    logger.warning(f"CORS_ORIGINS not set. Using default origins: {origins}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routerları bağla
app.include_router(auth_routes.router, prefix="/api/v1/auth", tags=["Authentication"])
app.include_router(discovery_routes.router, prefix="/api/v1/discovery", tags=["Discovery"])
app.include_router(network_routes.router, prefix="/api/v1/network", tags=["Network"])
app.include_router(settings_routes.router, prefix="/api/v1/settings", tags=["Settings"])
app.include_router(monitor_routes.router, prefix="/api/v1/monitor", tags=["Monitor"])
app.include_router(notification_routes.router, prefix="/api/v1/notifications", tags=["Notifications"])
app.include_router(report_routes.router, prefix="/api/v1/reports", tags=["Reports"])
app.include_router(log_routes.router, prefix="/api/v1/logs", tags=["Logs"])
app.include_router(simulation_routes.router, prefix="/api/v1/simulation", tags=["Simulation"])


@app.get("/health")
async def health_check() -> Dict[str, str]:
    """
    Basit health endpoint'i (eski davranışı korur).
    Testler bu endpoint'i sadece {"status": "ok"} olarak bekliyor.
    """
    return {"status": "ok"}


def _check_database() -> Dict[str, Any]:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "ok"}
    except Exception as e:
        logger.error("Database health check failed", exc_info=True)
        return {"status": "error", "error": str(e)}


def _get_disk_usage() -> Dict[str, Any]:
    try:
        # Çoğu deployment Linux üzerinde, kök dizini baz alıyoruz
        total, used, free = shutil.disk_usage("/")
        usage_percent = (used / total * 100) if total else 0
        if usage_percent < 80:
            status = "ok"
        elif usage_percent < 90:
            status = "warning"
        else:
            status = "critical"
        return {
            "status": status,
            "total_gb": round(total / (1024**3), 2),
            "used_gb": round(used / (1024**3), 2),
            "free_gb": round(free / (1024**3), 2),
            "usage_percent": round(usage_percent, 2),
        }
    except Exception as e:
        logger.error("Disk health check failed", exc_info=True)
        return {"status": "unknown", "error": str(e)}


def _get_memory_usage() -> Dict[str, Any]:
    try:
        vm = psutil.virtual_memory()
        if vm.percent < 80:
            status = "ok"
        elif vm.percent < 90:
            status = "warning"
        else:
            status = "critical"
        return {
            "status": status,
            "total_gb": round(vm.total / (1024**3), 2),
            "used_gb": round((vm.total - vm.available) / (1024**3), 2),
            "available_gb": round(vm.available / (1024**3), 2),
            "usage_percent": round(vm.percent, 2),
        }
    except Exception as e:
        logger.error("Memory health check failed", exc_info=True)
        return {"status": "unknown", "error": str(e)}


@app.get("/health/details")
async def health_details(request: Request) -> Dict[str, Any]:
    """
    Gelişmiş sağlık kontrol endpoint'i.
    - Veritabanı bağlantısı
    - Disk kullanımı
    - Bellek kullanımı
    - Rate limiting ve uygulama meta bilgisi
    """
    db_status = _check_database()
    disk = _get_disk_usage()
    memory = _get_memory_usage()

    statuses = [
        db_status.get("status"),
        disk.get("status"),
        memory.get("status"),
    ]

    overall = "ok"
    if "critical" in statuses or "error" in statuses:
        overall = "critical"
    elif "warning" in statuses:
        overall = "warning"

    return {
        "status": overall,
        "database": db_status,
        "disk": disk,
        "memory": memory,
        "rate_limiting": {
            "enabled": True,
            "backend": "slowapi",
        },
        "app": {
            "name": app.title,
            "version": app.version,
            "env": settings.ENV,
        },
        "client": {
            "host": request.client.host if request.client else None,
        },
    }


def _create_default_superuser() -> None:
    """Creates default admin user if none exists. Called at startup."""
    db = SessionLocal()
    try:
        if db.query(User).filter(User.username == "admin").first():
            return
        logger.info("Creating default superuser: admin / admin")
        db.add(User(
            username="admin",
            hashed_password=AuthService.get_password_hash("admin"),
            role="admin",
            is_superuser=True,
            organization_id=None,
        ))
        db.commit()
    except Exception as e:
        logger.error("Error creating default user: %s", e, exc_info=True)
        db.rollback()
    finally:
        db.close()


@app.on_event("startup")
async def startup_event():
    loop = asyncio.get_running_loop()
    traffic_monitor.start_sniffing_thread(loop, traffic_monitor.packet_queue)
    _create_default_superuser()

if __name__ == "__main__":
    host = os.getenv("APP_HOST", "127.0.0.1")
    port = int(os.getenv("APP_PORT", "5555"))
    logger.info(f"Starting server on {host}:{port}")
    uvicorn.run("main:app", host=host, port=port, reload=True)
