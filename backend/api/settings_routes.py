from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from db.database import get_db
from db.models import SNMPCredential, User
from api.deps import allow_admin, get_org_context
from pydantic import BaseModel
from typing import List, Optional
from core.security import crypto_service

router = APIRouter()

MASKED_VALUE = "********"


def _mask_credential_response(cred: SNMPCredential) -> dict:
    """Builds a safe response with masked sensitive fields."""
    return {
        "id": cred.id,
        "name": cred.name,
        "version": cred.version,
        "username": cred.username,
        "auth_proto": cred.auth_proto,
        "priv_proto": cred.priv_proto,
        "community": MASKED_VALUE if cred.community else None,
        "auth_key": MASKED_VALUE if cred.auth_key else None,
        "priv_key": MASKED_VALUE if cred.priv_key else None,
        "target_ip": cred.target_ip,
    }


class SNMPCredentialCreate(BaseModel):
    name: str
    version: int
    community: Optional[str] = "public"
    username: Optional[str] = None
    auth_key: Optional[str] = None
    priv_key: Optional[str] = None
    auth_proto: Optional[str] = "SHA"
    priv_proto: Optional[str] = "AES"
    # İsteğe bağlı hedef IP: Doluysa bu profil sadece bu IP için otomatik denenecek
    target_ip: Optional[str] = None

class SNMPCredentialResponse(SNMPCredentialCreate):
    id: int
    
    class Config:
        from_attributes = True

@router.post("/", response_model=SNMPCredentialResponse)
def create_credential(
    cred: SNMPCredentialCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    if not organization_id:
        raise HTTPException(status_code=400, detail="Bu işlem için bir kurum bağlamı gereklidir.")

    # Aynı isimde var mı kontrol et (Proje bazlı)
    existing = db.query(SNMPCredential).filter(
        SNMPCredential.name == cred.name,
        SNMPCredential.organization_id == organization_id
    ).first()
    
    if existing:
         raise HTTPException(status_code=400, detail="Bu isimde bir profil zaten var.")

    # Şifreleme
    encrypted_community = crypto_service.encrypt(cred.community) if cred.community else None
    encrypted_auth_key = crypto_service.encrypt(cred.auth_key) if cred.auth_key else None
    encrypted_priv_key = crypto_service.encrypt(cred.priv_key) if cred.priv_key else None

    # Veritabanı objesi oluştur
    # Dikkat: BaseModel'den gelen veriyi eziyoruz
    db_cred = SNMPCredential(
        organization_id=organization_id,
        name=cred.name,
        version=cred.version,
        username=cred.username,
        auth_proto=cred.auth_proto,
        priv_proto=cred.priv_proto,
        community=encrypted_community,
        auth_key=encrypted_auth_key,
        priv_key=encrypted_priv_key,
        target_ip=cred.target_ip
    )
    
    try:
        db.add(db_cred)
        db.commit()
        db.refresh(db_cred)
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))
    
    # Response dönerken şifreli veriyi maskele veya geri aç (kullanım amacına göre)
    # Genelde güvenlik için kritik alanlar geri dönülmemelidir.
    # Ancak UI'da düzenleme yapılacaksa geri dönülmesi gerekebilir.
    # Şimdilik güvenlik gereği '********' dönelim, düzenleme ekranı yapılırsa özel endpoint ile çözülmüş veri istenir.
    
    return SNMPCredentialResponse(**_mask_credential_response(db_cred))

@router.get("/", response_model=List[SNMPCredentialResponse])
def get_credentials(
    db: Session = Depends(get_db),
    current_user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    query = db.query(SNMPCredential)
    if organization_id:
        query = query.filter(SNMPCredential.organization_id == organization_id)
        
    return [SNMPCredentialResponse(**_mask_credential_response(c)) for c in query.all()]

@router.delete("/{cred_id}")
def delete_credential(
    cred_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(allow_admin),
    organization_id: Optional[int] = Depends(get_org_context)
):
    cred = db.query(SNMPCredential).filter(SNMPCredential.id == cred_id).first()
    
    if not cred:
        raise HTTPException(status_code=404, detail="Kayıt bulunamadı")
        
    if organization_id and cred.organization_id != organization_id:
        raise HTTPException(status_code=403, detail="Bu profili silme yetkiniz yok")
    
    db.delete(cred)
    db.commit()
    return {"message": "Silindi"}
