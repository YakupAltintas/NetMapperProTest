from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, Any, List
from datetime import datetime

from db.database import get_db
from db.models import SimulationNetwork, User
from api.deps import get_current_active_user, get_org_context
from core.logging_config import get_logger

logger = get_logger("simulation")
router = APIRouter()


class SimNetworkCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    network_data: Any


class SimNetworkUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    network_data: Optional[Any] = None


class SimNetworkResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    network_data: Any
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class SimNetworkListItem(BaseModel):
    id: int
    name: str
    description: Optional[str]
    created_at: datetime
    updated_at: datetime
    device_count: int = 0
    connection_count: int = 0

    class Config:
        from_attributes = True


@router.get("/", response_model=List[SimNetworkListItem])
def list_simulation_networks(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
    organization_id: Optional[int] = Depends(get_org_context),
):
    query = db.query(SimulationNetwork).filter(
        SimulationNetwork.user_id == current_user.id
    )
    if organization_id:
        query = query.filter(SimulationNetwork.organization_id == organization_id)

    networks = query.order_by(SimulationNetwork.updated_at.desc()).all()

    result = []
    for n in networks:
        data = n.network_data or {}
        result.append(SimNetworkListItem(
            id=n.id,
            name=n.name,
            description=n.description,
            created_at=n.created_at,
            updated_at=n.updated_at,
            device_count=len(data.get("devices", [])),
            connection_count=len(data.get("connections", [])),
        ))
    return result


@router.get("/{network_id}", response_model=SimNetworkResponse)
def get_simulation_network(
    network_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    network = db.query(SimulationNetwork).filter(
        SimulationNetwork.id == network_id,
        SimulationNetwork.user_id == current_user.id,
    ).first()

    if not network:
        raise HTTPException(status_code=404, detail="Simülasyon ağı bulunamadı")

    return network


@router.post("/", response_model=SimNetworkResponse, status_code=201)
def create_simulation_network(
    payload: SimNetworkCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
    organization_id: Optional[int] = Depends(get_org_context),
):
    network = SimulationNetwork(
        user_id=current_user.id,
        organization_id=organization_id,
        name=payload.name,
        description=payload.description,
        network_data=payload.network_data,
    )
    try:
        db.add(network)
        db.commit()
        db.refresh(network)
    except Exception as e:
        db.rollback()
        logger.error(f"Simulation network create failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Kayıt oluşturulamadı")

    logger.info(f"User {current_user.username} created simulation network '{network.name}' (id={network.id})")
    return network


@router.put("/{network_id}", response_model=SimNetworkResponse)
def update_simulation_network(
    network_id: int,
    payload: SimNetworkUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    network = db.query(SimulationNetwork).filter(
        SimulationNetwork.id == network_id,
        SimulationNetwork.user_id == current_user.id,
    ).first()

    if not network:
        raise HTTPException(status_code=404, detail="Simülasyon ağı bulunamadı")

    if payload.name is not None:
        network.name = payload.name
    if payload.description is not None:
        network.description = payload.description
    if payload.network_data is not None:
        network.network_data = payload.network_data

    network.updated_at = datetime.utcnow()

    try:
        db.commit()
        db.refresh(network)
    except Exception as e:
        db.rollback()
        logger.error(f"Simulation network update failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Güncelleme başarısız")

    return network


@router.delete("/{network_id}")
def delete_simulation_network(
    network_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    network = db.query(SimulationNetwork).filter(
        SimulationNetwork.id == network_id,
        SimulationNetwork.user_id == current_user.id,
    ).first()

    if not network:
        raise HTTPException(status_code=404, detail="Simülasyon ağı bulunamadı")

    name = network.name
    db.delete(network)
    db.commit()

    logger.info(f"User {current_user.username} deleted simulation network '{name}' (id={network_id})")
    return {"message": "Silindi"}
