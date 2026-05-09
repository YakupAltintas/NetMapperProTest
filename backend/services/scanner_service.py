import nmap
import asyncio
import json
import os
from db.models import Device, Service, SNMPCredential
from sqlalchemy.orm import Session
from datetime import datetime
from typing import Optional
from core.logging_config import get_logger

logger = get_logger("scanner_service")

class NetworkScanner:
    def __init__(self):
        self.nm = nmap.PortScanner()
        self.device_rules = self._load_rules()

    def _load_rules(self):
        """Yüklenen kuralları hafızaya alır"""
        try:
            # Docker veya local path fark etmeksizin çalışması için
            base_path = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            rules_path = os.path.join(base_path, "data", "device_rules.json")
            
            with open(rules_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
                logger.info(f"Device classification rules loaded: {len(data.get('priority_rules', []))} rules.")
                return data.get('priority_rules', [])
        except Exception as e:
            logger.error(f"Failed to load device rules: {e}")
            return []

    def _determine_device_type(self, ip, os_family, vendor, hostname):
        """
        IP, OS, Vendor ve Hostname bilgisine göre cihaz tipini belirler.
        JSON tabanlı kural motorunu kullanır.
        """
        os_fam = (os_family or "").lower()
        vnd = (vendor or "").lower()
        host = (hostname or "").lower()
        ip_addr = ip or ""
        
        # 1. Özel Gateway Tespiti (.1 veya .254 kuralı - Hardcoded kalabilir çünkü IP pattern'i JSON'da zor olabilir)
        if ip_addr.endswith(".1") or ip_addr.endswith(".254"):
             # PC değilse router varsayalım
            if "windows" not in os_fam and "linux" not in os_fam: 
                 # Ancak emin olmak için kurallara da bakalım, eğer kural 'server' diyorsa serverdır.
                 # Ama önce router mı diye hızlıca bakalım
                 if "router" in host or "gateway" in host or "cisco" in vnd:
                     return "router"

        # 2. Kural Motorunu Çalıştır
        for rule in self.device_rules:
            match = False
            conditions = rule.get("match_any", {})
            target_type = rule.get("type", "generic")
            
            # Vendor Kontrolü
            if "vendor" in conditions:
                for v in conditions["vendor"]:
                    if v in vnd:
                        match = True
                        break
            
            # Eğer vendor eşleştiyse diğerlerine bakmaya gerek yok (match_any mantığı)
            # Ancak, daha spesifik kurallar için (örn: HP Server vs HP Printer) 
            # kural sırası önemlidir. JSON dosyasındaki sıra önceliktir.
            if match: return target_type

            # OS Kontrolü
            if "os_family" in conditions:
                for o in conditions["os_family"]:
                    if o in os_fam:
                         return target_type
            
            # Hostname Kontrolü
            if "hostname" in conditions:
                for h in conditions["hostname"]:
                    if h in host:
                        return target_type

        # 3. Hiçbir kural eşleşmezse
        # Linux genelde sunucudur ama masaüstü de olabilir. Varsayılan Desktop/Generic.
        if "linux" in os_fam: return "server" # Linux varsayılan server kabul edelim
        if "windows" in os_fam: return "desktop"

        return "generic"

    def scan_subnet(self, subnet: str, db: Session, organization_id: Optional[int] = None):
        """
        Nmap ile subnet taraması yapar ve veritabanını günceller.
        Bloklayıcı işlemdir, arka planda çalıştırılmalıdır.
        """
        logger.info(f"Nmap Taraması Başlatıldı: {subnet} (OID: {organization_id})")
        
        if not organization_id:
            logger.error("HATA: Organizasyon ID belirtilmedi, tarama iptal edildi.")
            return []

        # -sn: Ping Scan (Cihaz keşfi)
        # -O: OS Detection
        # -sV: Service Version Detection
        try:
            self.nm.scan(hosts=subnet, arguments='-sn -PE') # Hızlı keşif için önce sadece Ping
            
            active_hosts = self.nm.all_hosts()
            logger.info(f"{len(active_hosts)} aktif cihaz bulundu. Veritabanına kaydediliyor...")
            
            # 1. AŞAMA: Tüm cihazları HIZLICA kaydet
            for host in active_hosts:
                try:
                    # Sadece bu organizasyona ait cihazı ara
                    device = db.query(Device).filter(
                        Device.ip == host, 
                        Device.organization_id == organization_id
                    ).first()
                    
                    if not device:
                        device = Device(
                            ip=host, 
                            first_seen=datetime.utcnow(),
                            is_online=True,
                            last_seen=datetime.utcnow(),
                            hostname=f"Scanning... ({host})", # Geçici isim
                            organization_id=organization_id
                        )
                        db.add(device)
                    else:
                        device.is_online = True
                        device.last_seen = datetime.utcnow()
                except Exception as e:
                    logger.error(f"Ön Kayıt Hatası ({host}): {e}")
            
            db.commit() # Toplu commit
            logger.info(f"Tüm cihazlar veritabanına eklendi. Detaylı tarama başlıyor...")

            # 2. AŞAMA: Detaylı Tarama
            for host in active_hosts:
                logger.debug(f"Detaylı Taranıyor: {host}")
                try:
                    # Cihazı tekrar çek (Session güvenliği için)
                    device = db.query(Device).filter(
                        Device.ip == host,
                        Device.organization_id == organization_id
                    ).first()
                    if not device: continue

                    # Detaylı tarama yap
                    try:
                        # Her cihaz için detaylı tarama
                        self.nm.scan(host, arguments='-sS -sV -O --version-intensity 5')
                        
                        mac = "Bilinmiyor"
                        vendor = "Bilinmiyor"
                        
                        if 'mac' in self.nm[host]['addresses']:
                            mac = self.nm[host]['addresses']['mac']
                            if 'vendor' in self.nm[host] and mac in self.nm[host]['vendor']:
                                vendor = self.nm[host]['vendor'][mac]
                        
                        # OS Tahmini
                        os_family = "Bilinmiyor"
                        os_acc = 0
                        if 'osmatch' in self.nm[host] and len(self.nm[host]['osmatch']) > 0:
                            os_family = self.nm[host]['osmatch'][0]['name']
                            os_acc = int(self.nm[host]['osmatch'][0]['accuracy'])

                        hostname = self.nm[host].hostname() if self.nm[host].hostname() else ""

                        # Cihazı güncelle
                        device.mac = mac
                        device.vendor = vendor
                        device.hostname = hostname
                        device.os_family = os_family
                        device.os_accuracy = os_acc
                        device.device_type = self._determine_device_type(host, os_family, vendor, hostname)
                        
                        # Servisleri Güncelle
                        # Önceki servisleri sil (Cascading delete çalışır ama manual temizlik daha güvenli olabilir)
                        db.query(Service).filter(Service.device_id == device.id).delete()
                        
                        if 'tcp' in self.nm[host]:
                            for port, info in self.nm[host]['tcp'].items():
                                service = Service(
                                    device_id=device.id,
                                    port=port,
                                    protocol='tcp',
                                    service_name=info['name'],
                                    version=info['product'] + " " + info['version'],
                                    state=info['state']
                                )
                                db.add(service)
                        
                        db.commit()
                        logger.info(f"Cihaz Detayları Güncellendi: {host} ({os_family})")
                    
                    except Exception as scan_err:
                        logger.warning(f"Detaylı Tarama Hatası ({host}): {scan_err}")
                        continue

                except Exception as e:
                    logger.error(f"Genel Hata ({host}): {e}")
                    db.rollback()
                    continue

        except Exception as e:
            logger.error(f"Tarama Hatası: {e}")
            return []
            
        return active_hosts
