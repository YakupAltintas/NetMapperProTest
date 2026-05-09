from pysnmp.hlapi import *
from sqlalchemy.orm import Session
from db.models import Device, SNMPInfo, DiscoverySession
import asyncio
from typing import Optional, List, Tuple

class TopologyDiscoverer:
    def __init__(self, community="public"):
        self.community = community
        self.snmp_port = 161

    def _snmp_walk(self, target_ip, oid):
        """Yardımcı fonksiyon: Belirtilen OID üzerinde walk yapar"""
        results = []
        try:
            # PySNMP v4/v5 uyumluluğu için nextCmd kontrolü
            # cmd_func = nextCmd if 'nextCmd' in globals() else None
            
            if 'nextCmd' in globals():
                 cmd_func = globals()['nextCmd']
            else:
                 # Explicit import denemesi (bazı sürümlerde wildcard import çalışmayabilir)
                 from pysnmp.hlapi import nextCmd
                 cmd_func = nextCmd

            if not cmd_func:
                # Eğer nextCmd yoksa, bulkCmd deneyebiliriz veya hata basıp çıkarız
                # print(f"Uyarı: {target_ip} için SNMP fonksiyonu bulunamadı.")
                return []

            for (errorIndication, errorStatus, errorIndex, varBinds) in cmd_func(
                SnmpEngine(),
                CommunityData(self.community, mpModel=1), # v2c
                UdpTransportTarget((target_ip, self.snmp_port), timeout=2.0, retries=1),
                ContextData(),
                ObjectType(ObjectIdentity(oid)),
                lexicographicMode=False
            ):
                if errorIndication or errorStatus:
                    break
                for varBind in varBinds:
                    # OID ve Değerini döndür
                    results.append((str(varBind[0]), str(varBind[1])))
        except Exception as e:
            # Hata olsa bile sistemi durdurma, sadece logla
            # print(f"SNMP Walk Error {target_ip}: {e}")
            pass
        return results

    def get_lldp_neighbors(self, target_ip):
        """
        LLDP-MIB kullanarak komşuları bulur.
        """
        neighbors = []
        try:
            lldp_sys_names = self._snmp_walk(target_ip, "1.0.8802.1.1.2.1.4.1.1.9")
            
            if not lldp_sys_names:
                return self.get_cdp_neighbors(target_ip)

            for oid, value in lldp_sys_names:
                neighbors.append({
                    "source": target_ip,
                    "target_name": value,
                    "protocol": "LLDP"
                })
        except:
            pass
            
        return neighbors

    def get_cdp_neighbors(self, target_ip):
        """CDP (Cisco) Komşularını bulur"""
        neighbors = []
        try:
            cdp_names = self._snmp_walk(target_ip, "1.3.6.1.4.1.9.9.23.1.2.1.1.6")
            for oid, value in cdp_names:
                neighbors.append({
                    "source": target_ip,
                    "target_name": value,
                    "protocol": "CDP"
                })
        except:
            pass
        return neighbors

    async def build_topology(self, db: Session, organization_id: Optional[int] = None):
        """
        Veritabanındaki tüm SNMP açık cihazları tarar ve bağlantıları çıkarır.
        Artık Crawler Service tarafından zaten keşfedilen ve bellekte tutulan topolojiyi 
        kullanabiliriz veya veritabanında saklayabiliriz.
        Şimdilik sadece live discovery verisini önceliklendirmek daha iyi.
        Ancak buradaki metod, periyodik tarama için hala kullanılabilir.
        """
        
        # Eğer organization ID varsa, DB'deki son aktif discovery session'a bak
        if organization_id:
             session = db.query(DiscoverySession).filter(
                 DiscoverySession.organization_id == organization_id
             ).order_by(DiscoverySession.last_update.desc()).first()
             
             if session and session.current_topology:
                 # Crawler tarafından üretilen topolojiyi normalize et ve
                 # çift yönlü/duble kayıtları tek bir linke indir.
                 formatted_links = []
                 seen_pairs = set()
                 
                 for link in session.current_topology:
                     source = link.get("source")
                     target = link.get("target_name")
                     if not source or not target:
                         continue
                     
                     # A <-> B ve B <-> A tekrarlarını engellemek için
                     key = tuple(sorted([str(source), str(target)]))
                     if key in seen_pairs:
                         continue
                     seen_pairs.add(key)
                     
                     protocol = link.get("protocol") or "Auto-Discovered"
                     
                     formatted_links.append({
                         "source": source,
                         "target_name": target,
                         "protocol": protocol
                     })
                 return formatted_links

        # Aktif session yoksa eski usül tarama (fakat bu yavaş olur)
        # Şimdilik boş dönelim, çünkü ana veriyi discovery sağlıyor.
        return []

    async def get_subgraph_for_root(
        self,
        db: Session,
        organization_id: Optional[int],
        root_ip: str
    ) -> Tuple[Optional[Device], List[Device], List[dict]]:
        """
        Belirli bir root cihaz (switch/router) için yalnızca o cihaza
        doğrudan bağlı komşuları içeren alt topolojiyi döndürür.

        Dönüş:
            (root_device, neighbors, links)

        links formatı:
            {\"source\": \"<root_ip>\", \"target\": \"<neighbor_ip>\", \"protocol\": \"LLDP|CDP|...\"}
        """
        if not organization_id or not root_ip:
            return None, [], []

        # Mevcut, normalleştirilmiş topoloji linklerini al
        all_links = await self.build_topology(db, organization_id=organization_id)
        if not all_links:
            return None, [], []

        # Root cihazı IP veya hostname üzerinden bul
        root_device = (
            db.query(Device)
            .filter(Device.organization_id == organization_id, Device.ip == root_ip)
            .first()
        )
        if not root_device:
            root_device = (
                db.query(Device)
                .filter(Device.organization_id == organization_id, Device.hostname == root_ip)
                .first()
            )

        if not root_device:
            return None, [], []

        neighbors_map = {}  # ip -> Device
        sub_links: List[dict] = []
        seen_pairs = set()

        def _find_device_by_identifier(identifier: str) -> Optional[Device]:
            if not identifier:
                return None
            # Önce IP olarak dene
            dev = (
                db.query(Device)
                .filter(Device.organization_id == organization_id, Device.ip == identifier)
                .first()
            )
            if dev:
                return dev
            # Sonra hostname olarak dene
            dev = (
                db.query(Device)
                .filter(Device.organization_id == organization_id, Device.hostname == identifier)
                .first()
            )
            return dev

        root_identifiers = {str(root_device.ip)}
        if root_device.hostname:
            root_identifiers.add(str(root_device.hostname))

        for link in all_links:
            source = str(link.get("source") or "")
            target_name = str(link.get("target_name") or "")
            if not source or not target_name:
                continue

            protocol = link.get("protocol") or "Auto-Discovered"

            neighbor_dev: Optional[Device] = None

            # Root kaynak ise (root -> neighbor)
            if source in root_identifiers:
                neighbor_dev = _find_device_by_identifier(target_name)
            # Root hedef ise (neighbor -> root)
            elif target_name in root_identifiers:
                neighbor_dev = _find_device_by_identifier(source)

            if not neighbor_dev:
                continue

            neighbor_ip = str(neighbor_dev.ip)
            if not neighbor_ip:
                continue

            # Aynı komşuyu sadece bir kez ekle
            if neighbor_ip not in neighbors_map:
                neighbors_map[neighbor_ip] = neighbor_dev

            key = tuple(sorted([str(root_device.ip), neighbor_ip]))
            if key in seen_pairs:
                continue
            seen_pairs.add(key)

            sub_links.append(
                {
                    "source": str(root_device.ip),
                    "target": neighbor_ip,
                    "protocol": protocol,
                }
            )

        return root_device, list(neighbors_map.values()), sub_links
