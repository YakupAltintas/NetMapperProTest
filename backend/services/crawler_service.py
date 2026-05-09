import asyncio
from datetime import datetime
from typing import List, Dict, Set, Optional
from sqlalchemy.orm import Session
from db.models import Device, SNMPCredential, SNMPInfo, NetworkInterface, DiscoverySession, Segment, Site
import ipaddress as ipaddr_mod
from services.snmp_service import SNMPService
from services.ssh_service import SSHService
from core.logging_config import get_logger

logger = get_logger("crawler_service")

class TopologyCrawler:
    def __init__(self, snmp_service: SNMPService):
        self.snmp = snmp_service
        self.ssh = SSHService()
        self.visited_ips: Set[str] = set()
        self.queue: List[str] = []
        self.topology_map: List[Dict] = []
        self.unknown_devices: List[str] = [] # Şifresi bilinmeyen cihazlar
        # Organizasyon bazlı son başarılı SNMP credential cache'i (performans için)
        # Not: IP bazlı profil mantığı için credential içinde target_ip bilgisini de saklarız.
        # Böylece belirli bir IP'ye özel profil diğer cihazlarda otomatik denenmez.
        self.org_last_snmp_cred: Dict[int, Dict] = {}

    async def start_crawl(self, seed_ip: str, db: Session, organization_id: Optional[int] = None, session_state: Optional[Dict] = None):
        """
        Keşif işlemini başlatır.
        session_state: Canlı durum güncellemesi için referans dict.
        """
        if not organization_id:
            logger.error("Crawler Hata: Organization ID eksik.")
            return {"map": [], "unknowns": []}
            
        # Eğer daha önceki bir discovery oturumundan canlı state geldiyse
        # (özellikle resume / extend senaryoları için) haritayı ve unknown listeleri
        # oradan geri yükleyelim ki yeni tarama mevcut haritanın üzerine eklensin.
        if session_state is not None:
            self.topology_map = list(session_state.get("topology") or [])
            self.unknown_devices = list(session_state.get("unknown_devices") or [])
        else:
            # Tamamen yeni bir oturum için sıfırdan başla
            self.topology_map = []
            self.unknown_devices = []

        # Eğer session_state'de visited bilgisi tutulmuyorsa, en azından bu organizasyon için
        # daha önce keşfedilmiş cihazları visited olarak işaretleyelim ki aynı cihazlar
        # sonsuz döngüye girmesin. Yeni seed IP her zaman yeniden taranmalıdır.
        if not self.visited_ips:
             existing_devices = db.query(Device.ip).filter(Device.organization_id == organization_id).all()
             for d in existing_devices:
                 if d.ip != seed_ip:  # Seed IP her zaman taranmalı ki komşular güncellensin
                    self.visited_ips.add(d.ip)
                    
        # Queue boşsa (yeni tarama) seed ile başlat. Queue doluysa (resume/extend),
        # mevcut kuyruğu koru ve sadece yeni IP'ler dışarıdan eklensin.
        if not self.queue:
            self.queue = [seed_ip]
        
        # Kuyruk bitene kadar veya limit dolana kadar gez
        while self.queue:
            # Kontrol: Session dışarıdan durduruldu mu? DB üzerinden canlı kontrol.
            if organization_id:
                # Aktif ve 'running' statüsünde bir session var mı kontrol et
                # Bu sorgu her adımda yapılır, performans etkisi düşüktür (indeksli sorgu)
                active_session = db.query(DiscoverySession).filter(
                    DiscoverySession.organization_id == organization_id,
                    DiscoverySession.status == "running"
                ).first()
                
                if not active_session:
                     logger.info(f"Crawler durduruluyor (Organizasyon {organization_id} için aktif session bulunamadı veya durduruldu)")
                     break
                 
            current_ip = self.queue.pop(0)
            if current_ip in self.visited_ips:
                continue
            
            self.visited_ips.add(current_ip)
            logger.info(f"Crawling: {current_ip} (OID: {organization_id})")

            # Her adımda en güncel credential listesini çek ki konsoldan /resolve veya
            # yeni seed credential eklendiğinde tarama yeniden baştan başlatılmak
            # zorunda kalmasın.
            credentials = db.query(SNMPCredential).filter(
                SNMPCredential.organization_id == organization_id
            ).all()

            # Kullanıcı tarafından girilen seed credential'ları (isim: Seed-*) öne al
            try:
                credentials.sort(key=lambda c: 0 if (c.name or "").startswith("Seed-") else 1)
            except Exception:
                # Herhangi bir nedenle sort hata verirse sessizce devam et
                pass

            # Doğru krediyi bulmaya çalış
            auth_success = False
            active_cred = None
            connection_type = "SNMP"

            # Seed IP için, bağlantı tercihini credential.connection_type üzerinden oku
            seed_ssh_preferred = False
            if current_ip == seed_ip:
                for c in credentials:
                    try:
                        if c.target_ip == seed_ip:
                            cred_type = getattr(c, "connection_type", None)
                            if cred_type and str(cred_type).upper() == "SSH":
                                seed_ssh_preferred = True
                                logger.info(f"Seed IP {seed_ip} için SSH öncelikli discovery kullanılacak.")
                                break
                    except Exception:
                        continue

            # Eğer subnet girildiyse (örn 192.168.1.0/24), crawler bunu tek bir IP gibi işlemeye çalışıyor olabilir
            if "/" in current_ip:
                try:
                    import ipaddress
                    # Subnet network nesnesi oluştur
                    net = ipaddress.ip_network(current_ip, strict=False)
                    # Network ve broadcast adreslerini hariç tutarak hostları ekle
                    # Mevcut visited ve queue kontrolü ile çakışmaması için
                    for ip in net.hosts():
                        ip_str = str(ip)
                        if ip_str not in self.visited_ips and ip_str not in self.queue:
                             self.queue.append(ip_str)
                    logger.info(f"Subnet {current_ip} genişletildi: {len(self.queue)} IP eklendi.")
                    continue # Subnet string'ini işlemeden kuyruktaki IP'lere geç
                except Exception as e:
                    logger.error(f"HATA: Subnet işleme hatası ({current_ip}): {e}")
                    break

            # Önce organizasyon için daha önce başarılı olmuş credential varsa onu dene,
            # ardından public ve diğer kayıtlılar.
            snmp_creds: List[Dict] = []

            # 1) Organizasyon bazlı son başarılı credential
            last_cred = self.org_last_snmp_cred.get(organization_id) if organization_id else None
            # Eğer son başarılı credential belirli bir IP'ye özelse (target_ip),
            # sadece o IP için tekrar deneyelim. Global profiller (target_ip=None)
            # tüm cihazlarda denenebilir.
            if last_cred:
                target_ip = last_cred.get("target_ip")
                if (not target_ip) or target_ip == current_ip:
                    snmp_creds.append({**last_cred, "type": "SNMP"})

            # 2) Varsayılan public community (global)
            public_cred = {"version": 2, "community": "public", "type": "SNMP", "target_ip": None}
            if not any(c.get("version") == public_cred["version"] and c.get("community") == public_cred["community"] for c in snmp_creds):
                snmp_creds.append(public_cred)

            # 3) Organizasyon kayıtlı SNMP kredileri
            for c in credentials:
                # Eğer credential için özel bir IP tanımlandıysa ve şu anki IP ile uyuşmuyorsa atla
                if c.target_ip and c.target_ip != current_ip:
                    continue

                # Eğer credential açıkça SSH için işaretlendiyse, SNMP tarafında kullanma.
                # Böylece bir switch için girilen SSH parolası, diğer cihazlarda SNMP community
                # olarak yanlışlıkla denenmez.
                cred_type = getattr(c, "connection_type", None)
                if cred_type and str(cred_type).upper() == "SSH":
                    continue
                    
                cred_dict = {
                    "version": c.version,
                    "community": c.community,
                    "username": c.username,
                    "auth_key": c.auth_key,
                    "priv_key": c.priv_key,
                    "auth_proto": getattr(c, "auth_proto", None),
                    "priv_proto": getattr(c, "priv_proto", None),
                    "type": "SNMP",
                    "target_ip": c.target_ip,
                }
                if not any(
                    existing.get("version") == cred_dict["version"]
                    and existing.get("community") == cred_dict["community"]
                    and existing.get("username") == cred_dict["username"]
                    and existing.get("auth_key") == cred_dict["auth_key"]
                    and existing.get("priv_key") == cred_dict["priv_key"]
                for existing in snmp_creds):
                    snmp_creds.append(cred_dict)
            
            # SSH Credentials
            ssh_creds: List[Dict] = []
            for c in credentials:
                if not c.username:
                    continue
                # Eğer credential.connection_type açıkça SNMP ise SSH için kullanma
                cred_type = getattr(c, "connection_type", None)
                if cred_type and str(cred_type).upper() != "SSH":
                    continue
                # IP bazlı profil mantığı: target_ip doluysa sadece o IP için SSH dene
                if c.target_ip and c.target_ip != current_ip:
                    continue
                ssh_creds.append(
                    {
                        "username": c.username,
                        "password": c.community,  # Community alanını şifre (encrypted) olarak kullanıyoruz
                        "type": "SSH",
                        "target_ip": c.target_ip,
                    }
                )

            # Bağlantı denemesi sırası:
            # - Seed IP için ve SSH tercihliyse: önce SSH, sonra SNMP (SNMP uyarıları bastırılmış).
            # - Diğer durumlarda: önce SNMP, sonra SSH (mevcut davranış).

            def _build_snmp_params(cred: Dict, expected: bool) -> Dict:
                # SNMPService'e discovery modu ve log davranışı bilgisini geçir
                return {**cred, "mode": "discovery", "snmp_expected": expected}

            if seed_ssh_preferred:
                # 1) SSH ilk deneme
                for cred in ssh_creds:
                    if await self.ssh.validate_credentials(current_ip, cred["username"], cred["password"], timeout=5):
                        auth_success = True
                        active_cred = cred
                        connection_type = "SSH"
                        logger.info(f"{current_ip} için SSH ile erişim sağlandı (seed SSH preferred).")
                        break

                # 2) SSH başarısızsa, SNMP'yi kısa timeout ile ve uyarı loglarını bastırarak dene
                if not auth_success:
                    logger.info(f"{current_ip} için SSH başarısız, SNMP fallback denenecek.")
                    for cred in snmp_creds:
                        snmp_params = _build_snmp_params(cred, expected=False)
                        sys_name = await self.snmp._get_request(
                            current_ip,
                            "1.3.6.1.2.1.1.5.0",
                            snmp_params,
                            timeout=1.0,
                            retries=0,
                        )
                        if sys_name:
                            auth_success = True
                            active_cred = snmp_params
                            connection_type = "SNMP"
                            if organization_id:
                                self.org_last_snmp_cred[organization_id] = cred
                            break
            else:
                # Mevcut davranış: Önce SNMP Dene (discovery modunda, daha agresif timeout ile)
                for cred in snmp_creds:
                    snmp_params = _build_snmp_params(cred, expected=True)
                    sys_name = await self.snmp._get_request(
                        current_ip,
                        "1.3.6.1.2.1.1.5.0",
                        snmp_params,
                        timeout=1.0,
                        retries=0,
                    )
                    if sys_name:
                        auth_success = True
                        active_cred = snmp_params
                        connection_type = "SNMP"
                        # Bu organizasyon için cache'e al
                        # Not: IP'ye özel profiller target_ip içerdiği için, yukarıda
                        # sadece ilgili IP'de yeniden kullanılacak; diğer cihazlara yayılmaz.
                        if organization_id:
                            self.org_last_snmp_cred[organization_id] = cred
                        break

                # SNMP başarısızsa SSH Dene
                if not auth_success:
                    for cred in ssh_creds:
                        if await self.ssh.validate_credentials(current_ip, cred["username"], cred["password"], timeout=5):
                            auth_success = True
                            active_cred = cred
                            connection_type = "SSH"
                            break
            
            if not auth_success:
                logger.warning(f"Erişim sağlanamadı (SNMP/SSH): {current_ip}")
                self.unknown_devices.append(current_ip)
                # Update live session state
                if session_state is not None:
                    session_state["unknown_devices"] = self.unknown_devices
                
                # Update Database immediately for polling
                if organization_id:
                     try:
                         # Re-query session to get latest state and avoid detachment issues
                         active_session = db.query(DiscoverySession).filter(
                             DiscoverySession.organization_id == organization_id,
                             DiscoverySession.status == "running"
                         ).first()
                         if active_session:
                             # Create a new list to ensure SQLAlchemy detects change
                             active_session.unknown_devices = list(self.unknown_devices)
                             active_session.last_update = datetime.utcnow()
                             db.commit()

                         # Haritada görünmesi için cihazı "Unknown" olarak kaydedelim
                         await self._save_device(db, current_ip, None, organization_id)

                     except Exception as e:
                         logger.error(f"Failed to update unknown devices in DB: {e}")
                         
                continue 

            # Cihazı veritabanına kaydet veya güncelle
            # TODO: _save_device SSH desteği eklenmeli
            if connection_type == "SSH":
                 logger.info(f"SSH cihazı bulundu: {current_ip}")
                 # SSH ile bulunan cihazı da veritabanına kaydedelim
                 # SSH servisinden sistem bilgilerini almak için bir metot lazım,
                 # şimdilik temel bilgilerle kaydediyoruz.
                 try:
                    # Temel kayıt
                    device = db.query(Device).filter(Device.ip == current_ip, Device.organization_id == organization_id).first()
                    loc = self._resolve_device_location(db, current_ip, organization_id)
                    if not device:
                        device = Device(
                            ip=current_ip,
                            organization_id=organization_id,
                            site_id=loc["site_id"],
                            segment_id=loc["segment_id"],
                            hostname=f"SSH-{current_ip}",
                            vendor="Unknown (SSH)",
                            os_family="Unknown",
                            device_type="unknown",
                            is_online=True
                        )
                        db.add(device)
                        db.commit()
                    elif not device.segment_id and loc["segment_id"]:
                        device.site_id = loc["site_id"]
                        device.segment_id = loc["segment_id"]
                        db.commit()
                 except Exception as e:
                     logger.error(f"SSH Device Save Error: {e}")
            else:
                 await self._save_device(db, current_ip, active_cred, organization_id)

            # Komşu IP'leri ve hangi protokol ile keşfedildiklerini tutan dict
            # Örn: {"192.168.1.2": "LLDP", "192.168.1.3": "CDP"}
            neighbor_protocols: Dict[str, str] = {}

            # SNMP komşuları için kullanılacak parametre (SSH cihazlarda opsiyonel)
            snmp_neighbor_params: Optional[Dict] = None

            if connection_type == "SNMP":
                # 1. LLDP - Management Address (IP)
                lldp_ips = await self.snmp._walk_request(
                    current_ip,
                    "1.0.8802.1.1.2.1.4.2.1.3",
                    active_cred,
                    timeout=1.5,
                    retries=0
                )
                # 2. CDP - Cache Address (IP)
                cdp_ips = await self.snmp._walk_request(
                    current_ip,
                    "1.3.6.1.4.1.9.9.23.1.2.1.1.4",
                    active_cred,
                    timeout=1.5,
                    retries=0
                )
                # 3. ARP Table (IPs)
                arp_ips = await self.snmp._walk_request(
                    current_ip,
                    "1.3.6.1.2.1.4.22.1.3",
                    active_cred,
                    timeout=1.5,
                    retries=0
                )

                logger.debug(f"{current_ip} Neighbors Check: LLDP={len(lldp_ips)} CDP={len(cdp_ips)} ARP={len(arp_ips)}")

                # Parse LLDP – L2 komşuluk için en güvenilir kaynak
                if lldp_ips:
                    for raw_ip in lldp_ips:
                        ip = self._parse_hex_or_ip(raw_ip)
                        if self._is_valid_ip(ip):
                            # İlk gelen kaynağı korumak için setdefault kullanıyoruz
                            neighbor_protocols.setdefault(ip, "LLDP")

                # Parse CDP – Cisco ortamlarında ek sinyal
                if cdp_ips:
                    for raw_ip in cdp_ips:
                        ip = self._parse_hex_or_ip(raw_ip)
                        if self._is_valid_ip(ip):
                            # LLDP bilgisini ezmeden, yoksa CDP ile işaretle
                            neighbor_protocols.setdefault(ip, "CDP")

                # Parse ARP – Son çare olarak IP seviyesinde komşuluk
                if arp_ips:
                    for ip in arp_ips:
                        # 127.x ve 169.254.x gibi local/link-local adresleri ve 0.0.0.0'ı hariç tut
                        if (
                            self._is_valid_ip(ip)
                            and not ip.startswith("127.")
                            and not ip.startswith("169.254.")
                            and ip != "0.0.0.0"
                        ):
                            neighbor_protocols.setdefault(ip, "ARP")
                            
            elif connection_type == "SSH":
                # SSH Neighbors Fetch
                neighbors = await self.ssh.get_neighbors(current_ip, active_cred["username"], active_cred["password"], timeout=5)
                for ip in neighbors:
                    if self._is_valid_ip(ip):
                        neighbor_protocols.setdefault(ip, "SSH")
                logger.debug(f"{current_ip} (SSH) Neighbors Found: {len(neighbors or [])}")

                # Ek olarak, uygun bir SNMP credential varsa SNMP komşularını da dene
                # (SSH cihazlarda bile LLDP/CDP/ARP üzerinden ek komşu bulmak için).
                for cred in snmp_creds:
                    try:
                        snmp_params = _build_snmp_params(cred, expected=False)
                        # Önce basit bir GET ile credential çalışıyor mu kontrol et
                        test_name = await self.snmp._get_request(
                            current_ip,
                            "1.3.6.1.2.1.1.5.0",
                            snmp_params,
                            timeout=1.0,
                            retries=0,
                        )
                        if test_name:
                            snmp_neighbor_params = snmp_params
                            logger.info(f"{current_ip} için SSH + SNMP neighbor discovery aktif (SNMP credential bulundu).")
                            break
                    except Exception:
                        continue

                if snmp_neighbor_params:
                    # 1. LLDP - Management Address (IP)
                    lldp_ips = await self.snmp._walk_request(
                        current_ip,
                        "1.0.8802.1.1.2.1.4.2.1.3",
                        snmp_neighbor_params,
                        timeout=1.5,
                        retries=0,
                    )
                    # 2. CDP - Cache Address (IP)
                    cdp_ips = await self.snmp._walk_request(
                        current_ip,
                        "1.3.6.1.4.1.9.9.23.1.2.1.1.4",
                        snmp_neighbor_params,
                        timeout=1.5,
                        retries=0,
                    )
                    # 3. ARP Table (IPs)
                    arp_ips = await self.snmp._walk_request(
                        current_ip,
                        "1.3.6.1.2.1.4.22.1.3",
                        snmp_neighbor_params,
                        timeout=1.5,
                        retries=0,
                    )

                    logger.debug(f"{current_ip} (SSH) SNMP Neighbors Check: LLDP={len(lldp_ips)} CDP={len(cdp_ips)} ARP={len(arp_ips)}")

                    if lldp_ips:
                        for raw_ip in lldp_ips:
                            ip = self._parse_hex_or_ip(raw_ip)
                            if self._is_valid_ip(ip):
                                neighbor_protocols.setdefault(ip, "LLDP")

                    if cdp_ips:
                        for raw_ip in cdp_ips:
                            ip = self._parse_hex_or_ip(raw_ip)
                            if self._is_valid_ip(ip):
                                neighbor_protocols.setdefault(ip, "CDP")

                    if arp_ips:
                        for ip in arp_ips:
                            if (
                                self._is_valid_ip(ip)
                                and not ip.startswith("127.")
                                and not ip.startswith("169.254.")
                                and ip != "0.0.0.0"
                            ):
                                neighbor_protocols.setdefault(ip, "ARP")

            # Eğer hiç IP bulamadıysak isimleri deneyelim (Sadece görsel amaçlı - SNMP Only)
            if not neighbor_protocols and connection_type == "SNMP":
                logger.debug(f"{current_ip} üzerinde komşu IP bulunamadı. İsimler kontrol ediliyor...")
                # LLDP Names
                names = await self.snmp._walk_request(current_ip, "1.0.8802.1.1.2.1.4.1.1.9", active_cred)
                if not names:
                    # CDP Device IDs
                    names = await self.snmp._walk_request(current_ip, "1.3.6.1.4.1.9.9.23.1.2.1.1.6", active_cred)
                
                for name in names:
                    self.topology_map.append({
                        "source": current_ip,
                        "target_name": name,
                        "protocol": "NAME_ONLY"
                    })
            else:
                logger.debug(f"{current_ip} için bulunan komşu IP'ler: {list(neighbor_protocols.keys())}")
                for neighbor_ip, protocol in neighbor_protocols.items():
                    if neighbor_ip == current_ip: continue

                    self.topology_map.append({
                        "source": current_ip,
                        "target_name": neighbor_ip,
                        "protocol": protocol
                    })
                    
                    # Kuyruğa ekle
                    if neighbor_ip not in self.visited_ips and neighbor_ip not in self.queue:
                        # Eğer unknown listesinde varsa ve şimdi tekrar bulunduysa
                        if neighbor_ip in self.unknown_devices:
                             pass # Zaten listelenmiş
                        else:
                             self.queue.append(neighbor_ip)

            # Update live session state after each node
            if session_state is not None:
                session_state["topology"] = self.topology_map

            # Topoloji haritasını da veritabanına periyodik olarak yaz ki
            # discovery devam ederken /topology endpoint'i bağlantıları gösterebilsin.
            if organization_id:
                try:
                    active_session = db.query(DiscoverySession).filter(
                        DiscoverySession.organization_id == organization_id,
                        DiscoverySession.status == "running"
                    ).first()
                    if active_session:
                        # Yeni bir liste kopyası oluştur ki SQLAlchemy değişikliği algılasın
                        active_session.current_topology = list(self.topology_map)
                        active_session.last_update = datetime.utcnow()
                        db.commit()
                except Exception as e:
                    logger.error(f"Failed to update topology map in DB: {e}", exc_info=True)

        return {
            "map": self.topology_map,
            "unknowns": self.unknown_devices
        }

    async def _save_device(self, db: Session, ip: str, cred: Optional[Dict], organization_id: int):
        """Keşfedilen cihazı veritabanına kaydeder"""
        try:
            # Credential yoksa (Erişim sağlanamadı) sadece temel kayıt
            location = self._resolve_device_location(db, ip, organization_id)

            if not cred:
                device = db.query(Device).filter(Device.ip == ip, Device.organization_id == organization_id).first()
                if not device:
                    device = Device(
                        ip=ip,
                        organization_id=organization_id,
                        site_id=location["site_id"],
                        segment_id=location["segment_id"],
                        hostname=f"Unknown-{ip}",
                        vendor="Unknown",
                        os_family="Unknown",
                        device_type="unknown",
                        is_online=True
                    )
                    db.add(device)
                    db.commit()
                elif not device.segment_id and location["segment_id"]:
                    device.site_id = location["site_id"]
                    device.segment_id = location["segment_id"]
                    db.commit()
                return

            # Cihaz detaylarını çek
            details = await self.snmp.get_device_details(ip, cred)
            
            # Veritabanında var mı?
            device = db.query(Device).filter(Device.ip == ip, Device.organization_id == organization_id).first()
            
            if not device:
                device = Device(
                    ip=ip,
                    organization_id=organization_id,
                    site_id=location["site_id"],
                    segment_id=location["segment_id"],
                    hostname=details.get("name"),
                    vendor=self._guess_vendor(details.get("description")),
                    os_family=self._guess_os(details.get("description")),
                    device_type="unknown",
                    is_online=True
                )
                db.add(device)
                db.flush()
            else:
                device.hostname = details.get("name")
                device.vendor = self._guess_vendor(details.get("description"))
                device.os_family = self._guess_os(details.get("description"))
                device.is_online = True
                if not device.segment_id and location["segment_id"]:
                    device.site_id = location["site_id"]
                    device.segment_id = location["segment_id"]
                db.flush()

            # SNMP Info Kaydet/Güncelle
            snmp_info = db.query(SNMPInfo).filter(SNMPInfo.device_id == device.id).first()
            if not snmp_info:
                snmp_info = SNMPInfo(device_id=device.id)
                db.add(snmp_info)
                db.flush()
            
            snmp_info.sys_descr = details.get("description")
            snmp_info.uptime = details.get("uptime")
            snmp_info.location = details.get("location")
            snmp_info.contact = details.get("contact")
            # Legacy JSON support (optional)
            # snmp_info.interfaces = details.get("interfaces") 

            # Interface'leri Kaydet (NetworkInterface Tablosu)
            interfaces_data = details.get("interfaces", [])
            
            # Önce eskileri sil (basit senkronizasyon için)
            db.query(NetworkInterface).filter(NetworkInterface.snmp_info_id == snmp_info.id).delete()
            
            for iface in interfaces_data:
                new_iface = NetworkInterface(
                    snmp_info_id=snmp_info.id,
                    if_index=iface.get("if_index"),
                    name=iface.get("name"),
                    description=iface.get("name"), # Description genelde name ile aynı gelir basic queryde
                    speed=iface.get("speed"),
                    mac_address=iface.get("mac_address"),
                    oper_status=iface.get("status").lower(),
                    in_octets=str(iface.get("in_octets")),
                    out_octets=str(iface.get("out_octets"))
                )
                db.add(new_iface)

            db.commit()
            logger.info(f"Device saved: {ip} with {len(interfaces_data)} interfaces.")
        except Exception as e:
            logger.error(f"Save error for {ip}: {e}", exc_info=True)
            db.rollback()

    def _resolve_device_location(self, db: Session, ip_str: str, organization_id: int) -> Dict:
        """IP adresine göre cihazın site ve segment'ini belirle (en dar CIDR eşleşmesi)"""
        try:
            ip = ipaddr_mod.ip_address(ip_str)
            segments = db.query(Segment).join(Site).filter(
                Site.organization_id == organization_id,
                Segment.network_range.isnot(None),
                Segment.is_active == True
            ).all()

            best_match = None
            best_prefix = -1

            for seg in segments:
                try:
                    network = ipaddr_mod.ip_network(seg.network_range, strict=False)
                    if ip in network and network.prefixlen > best_prefix:
                        best_match = seg
                        best_prefix = network.prefixlen
                except ValueError:
                    continue

            if best_match:
                return {"site_id": best_match.site_id, "segment_id": best_match.id}
        except Exception as e:
            logger.debug(f"Location resolve error for {ip_str}: {e}")

        return {"site_id": None, "segment_id": None}

    def _guess_vendor(self, descr: str) -> str:
        if not descr: return "Unknown"
        d = descr.lower()
        if "cisco" in d: return "Cisco"
        if "huawei" in d: return "Huawei"
        if "juniper" in d: return "Juniper"
        if "linux" in d: return "Linux"
        if "windows" in d: return "Microsoft"
        return "Unknown"

    def _guess_os(self, descr: str) -> str:
        if not descr: return "Unknown"
        d = descr.lower()
        if "ios" in d: return "Cisco IOS"
        if "vrp" in d: return "Huawei VRP"
        if "junos" in d: return "Juniper JunOS"
        if "linux" in d: return "Linux"
        if "windows" in d: return "Windows"
        return "Unknown"

    def _is_valid_ip(self, ip: str) -> bool:
        if not ip: return False
        parts = ip.split('.')
        if len(parts) != 4: return False
        for p in parts:
            if not p.isdigit(): return False
            if not (0 <= int(p) <= 255): return False
        return True

    def _parse_hex_or_ip(self, raw_val: str) -> str:
        if not raw_val: return ""
        if self._is_valid_ip(raw_val):
            return raw_val

        # Binary Data -> IP
        if len(raw_val) == 4:
            try:
                parts = [str(ord(c)) for c in raw_val]
                ip = ".".join(parts)
                if self._is_valid_ip(ip):
                    return ip
            except:
                pass

        # Hex Temizliği
        cleaned = raw_val.replace("0x", "").replace(" ", "").replace(":", "").replace("-", "")
        if len(cleaned) == 8:
            try:
                parts = [str(int(cleaned[i:i+2], 16)) for i in range(0, 8, 2)]
                return ".".join(parts)
            except:
                pass
                
        return raw_val

    def _parse_cdp_ip(self, raw_ip: str) -> str:
        return self._parse_hex_or_ip(raw_ip)
