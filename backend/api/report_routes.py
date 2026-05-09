from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from db.database import get_db
from db.models import User
from api.deps import get_org_context, allow_viewer
from services.report_service import ReportService
from datetime import datetime
from typing import Optional

router = APIRouter()
report_service = ReportService()

@router.get("/inventory/excel")
def download_inventory_excel(
    db: Session = Depends(get_db),
    organization_id: Optional[int] = Depends(get_org_context),
    user: User = Depends(allow_viewer)
):
    if not organization_id:
        raise HTTPException(status_code=400, detail="Kurum bağlamı gereklidir")
        
    excel_file = report_service.generate_inventory_excel(db, organization_id)
    filename = f"inventory_report_{datetime.utcnow().strftime('%Y%m%d_%H%M')}.xlsx"
    
    return StreamingResponse(
        excel_file,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@router.get("/health/excel")
def download_health_excel(
    db: Session = Depends(get_db),
    organization_id: Optional[int] = Depends(get_org_context),
    user: User = Depends(allow_viewer)
):
    if not organization_id:
        raise HTTPException(status_code=400, detail="Kurum bağlamı gereklidir")
        
    excel_file = report_service.generate_health_excel(db, organization_id)
    filename = f"health_report_{datetime.utcnow().strftime('%Y%m%d_%H%M')}.xlsx"
    
    return StreamingResponse(
        excel_file,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

