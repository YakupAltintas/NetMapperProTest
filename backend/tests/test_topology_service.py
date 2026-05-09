import pytest
from sqlalchemy.orm import Session

from db.models import DiscoverySession, Organization
from services.topology_service import TopologyDiscoverer


@pytest.mark.asyncio
async def test_build_topology_normalizes_links(db_session: Session):
    """
    DiscoverySession.current_topology içindeki çift yönlü linkleri
    tekilleştirdiğini ve protocol alanını koruduğunu doğrular.
    """
    org = Organization(name="Test Org Topology")
    db_session.add(org)
    db_session.commit()
    db_session.refresh(org)

    session = DiscoverySession(
        organization_id=org.id,
        status="finished",
        current_topology=[
            {"source": "10.0.0.1", "target_name": "10.0.0.2", "protocol": "LLDP"},
            {"source": "10.0.0.2", "target_name": "10.0.0.1", "protocol": "LLDP"},
            {"source": "10.0.0.1", "target_name": "10.0.0.3", "protocol": "CDP"},
        ],
    )
    db_session.add(session)
    db_session.commit()

    topo = TopologyDiscoverer()
    links = await topo.build_topology(db_session, organization_id=org.id)

    assert len(links) == 2
    pair_ips = {tuple(sorted([l["source"], l["target_name"]])) for l in links}
    assert pair_ips == {("10.0.0.1", "10.0.0.2"), ("10.0.0.1", "10.0.0.3")}
    protocols = {l["protocol"] for l in links}
    assert protocols == {"LLDP", "CDP"}
