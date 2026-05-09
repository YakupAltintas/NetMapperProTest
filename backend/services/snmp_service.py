from pysnmp.hlapi.asyncio import (
    get_cmd as getCmd,
    walk_cmd as walkCmd,
    SnmpEngine,
    CommunityData,
    UsmUserData,
    UdpTransportTarget,
    ContextData,
    ObjectType,
    ObjectIdentity
)
import asyncio
from typing import Dict, Any, Optional, List
from core.logging_config import get_logger
from core.security import crypto_service

logger = get_logger("snmp_service")

# PySNMP Constants - Manually defined to avoid import issues
usmHMACMD5AuthProtocol = (1, 3, 6, 1, 6, 3, 10, 1, 1, 2)
usmHMACSHAAuthProtocol = (1, 3, 6, 1, 6, 3, 10, 1, 1, 3)

# SHA-2 Protocols (Modern Security)
usmHMAC128SHA224AuthProtocol = (1, 3, 6, 1, 6, 3, 10, 1, 1, 4)
usmHMAC192SHA256AuthProtocol = (1, 3, 6, 1, 6, 3, 10, 1, 1, 5)
usmHMAC256SHA384AuthProtocol = (1, 3, 6, 1, 6, 3, 10, 1, 1, 6)
usmHMAC384SHA512AuthProtocol = (1, 3, 6, 1, 6, 3, 10, 1, 1, 7)

usmAesCfb128Protocol = (1, 3, 6, 1, 6, 3, 10, 1, 2, 4)
usmDESPrivProtocol = (1, 3, 6, 1, 6, 3, 10, 1, 2, 2)
usmNoAuthProtocol = (1, 3, 6, 1, 6, 3, 10, 1, 1, 1)
usmNoPrivProtocol = (1, 3, 6, 1, 6, 3, 10, 1, 2, 1)

import warnings
# Suppress cryptography warnings
warnings.filterwarnings("ignore", category=DeprecationWarning, module="pysnmpcrypto")

class SNMPService:
    def __init__(self):
        self.port = 161
    
    def _get_auth_strategies(self, params: Dict[str, Any]) -> List[Any]:
        """
        Verilen parametrelere göre denenecek tüm SNMP auth stratejilerini döndürür.
        version: 0 (Auto), 2 (v2c), 3 (v3)

        Discovery modunda (params['mode'] == 'discovery') performans için
        denenen kombinasyonlar sadeleştirilir.

        NOT:
        - Auto modda (version=0) artık ÖNCE v3, SONRA v2c denenir.
        - version=2 ise sadece v2c, version=3 ise sadece v3 stratejileri üretilir.
        """
        version = params.get("version", 0)  # Varsayılan Auto
        mode = params.get("mode") or params.get("discovery_mode")
        is_discovery = mode == "discovery" or mode is True
        strategies: List[Any] = []

        # 1. SNMP v3 User Data (Auto veya v3 ise)
        # Auto modunda sadece username varsa v3 denenir
        if (version == 0 or version == 3) and params.get("username"):
            user = params.get("username")
            
            # Şifreleri çöz
            auth_key = crypto_service.decrypt(params.get("auth_key"))
            priv_key = crypto_service.decrypt(params.get("priv_key"))

            req_auth_proto = params.get("auth_proto")
            req_priv_proto = params.get("priv_proto")

            auth_protocols: List[Any] = []
            if req_auth_proto:
                # Kullanıcı özel bir auth_proto belirlediyse sadece onu dene
                proto = req_auth_proto.upper()
                if proto == "MD5":
                    auth_protocols.append(usmHMACMD5AuthProtocol)
                elif proto == "SHA":
                    auth_protocols.append(usmHMACSHAAuthProtocol)
                elif proto == "SHA224":
                    auth_protocols.append(usmHMAC128SHA224AuthProtocol)
                elif proto == "SHA256":
                    auth_protocols.append(usmHMAC192SHA256AuthProtocol)
                elif proto == "SHA384":
                    auth_protocols.append(usmHMAC256SHA384AuthProtocol)
                elif proto == "SHA512":
                    auth_protocols.append(usmHMAC384SHA512AuthProtocol)
            else:
                # Discovery modunda kombinasyonları sadeleştir
                if auth_key:
                    if is_discovery:
                        # En yaygın ve güvenli kabul edilen SHA kullan
                        auth_protocols = [usmHMACSHAAuthProtocol]
                    else:
                        # Varsayılan yoksa tüm popülerleri dene (Güvenli -> Güvensiz)
                        auth_protocols = [
                            usmHMACSHAAuthProtocol,
                            usmHMACMD5AuthProtocol,
                            usmHMAC192SHA256AuthProtocol,  # SHA256 popülerleşiyor
                            usmHMAC128SHA224AuthProtocol,
                            usmHMAC256SHA384AuthProtocol,
                            usmHMAC384SHA512AuthProtocol,
                        ]
                else:
                    auth_protocols = [usmNoAuthProtocol]

            priv_protocols: List[Any] = []
            if req_priv_proto:
                proto = req_priv_proto.upper()
                if proto == "DES":
                    priv_protocols.append(usmDESPrivProtocol)
                elif proto == "AES":
                    priv_protocols.append(usmAesCfb128Protocol)
            else:
                if priv_key:
                    if is_discovery:
                        # Discovery için tek ve modern bir tercih yeterli
                        priv_protocols = [usmAesCfb128Protocol]
                    else:
                        priv_protocols = [usmAesCfb128Protocol, usmDESPrivProtocol]
                else:
                    priv_protocols = [usmNoPrivProtocol]

            for auth in auth_protocols:
                for priv in priv_protocols:
                    strategies.append(
                        UsmUserData(
                            user,
                            authKey=auth_key,
                            privKey=priv_key,
                            authProtocol=auth,
                            privProtocol=priv,
                        )
                    )

        # 2. SNMP v2c Community Data (Auto veya v2 ise)
        if version == 0 or version == 2:
            # Kullanıcıdan gelen 'community' aslında şifre olabilir.
            # Eğer boşsa 'public' kullan.
            comm = params.get("community")
            if comm:
                # Şifrelenmiş olabilir, çözmeyi dene
                try:
                    comm = crypto_service.decrypt(comm)
                except:
                    pass # Şifreli değilse olduğu gibi kullan
            else:
                comm = "public"
            strategies.append(CommunityData(comm, mpModel=1))

        return strategies

    async def _get_request(self, target_ip, oid, params: Dict[str, Any] = {}, timeout: float = 2.0, retries: int = 1):
        """Asenkron SNMP GET isteği

        timeout/retries parametreleri discovery sırasında daha agresif ayarlarla
        çağrılabilmesi için eklendi.
        """
        strategies = self._get_auth_strategies(params)
        last_error = None
        
        # Debug: İlk stratejinin ne olduğunu görelim (Genelde v2c)
        logger.debug(f"SNMP Debug: {target_ip} için toplam {len(strategies)} strateji denenecek.")

        for i, auth_data in enumerate(strategies):
            # v3 için şifre uzunluk kontrolü (Min 8 karakter)
            is_v3 = isinstance(auth_data, UsmUserData)
            if is_v3:
                if auth_data.authKey and len(str(auth_data.authKey)) < 8:
                    logger.warning(f"Deneme {i+1} atlandı: v3 şifresi çok kısa (<8 karakter).")
                    continue

            auth_type = f"v3 (User: {auth_data.userName})" if is_v3 else f"v2c (Community: {auth_data.communityName})"
            logger.debug(f"Deneme {i+1}: {auth_type} - {target_ip}")

            try:
                # Her deneme için yeni ve temiz bir motor
                snmp_engine = SnmpEngine()
                
                transport = await UdpTransportTarget.create((target_ip, self.port), timeout=timeout, retries=retries)

                errorIndication, errorStatus, errorIndex, varBinds = await getCmd(
                    snmp_engine,
                    auth_data,
                    transport,
                    ContextData(),
                    ObjectType(ObjectIdentity(oid))
                )

                if errorIndication:
                    last_error = f"{auth_type} Error: {errorIndication}"
                    logger.debug(f"{target_ip} Hata ({auth_type}): {errorIndication}")
                    continue
                elif errorStatus:
                    last_error = f"{auth_type} Status: {errorStatus.prettyPrint()}"
                    logger.debug(f"{target_ip} Status ({auth_type}): {last_error}")
                    continue
                else:
                    logger.info(f"{target_ip} Başarılı: {auth_type}")
                    for varBind in varBinds:
                        return str(varBind[1])
            except Exception as e:
                last_error = f"Exception ({auth_type}): {str(e)}"
                logger.debug(f"SNMP Exception for {target_ip} ({auth_type}): {e}")
                continue
                
        if last_error:
            # Discovery sırasında bazı senaryolarda (örn. SSH öncelikli seed IP)
            # SNMP hatalarını sadece debug seviyesinde loglamak isteyebiliriz.
            snmp_expected = params.get("snmp_expected", True)
            if snmp_expected:
                logger.warning(f"SNMP Failed for {target_ip}. Final Error: {last_error}")
            else:
                logger.debug(f"SNMP Failed (suppressed warning) for {target_ip}. Final Error: {last_error}")
        
        return None

    async def _walk_request(self, target_ip, oid, params: Dict[str, Any] = {}, timeout: float = 2.0, retries: int = 1):
        """Asenkron SNMP WALK isteği"""
        strategies = self._get_auth_strategies(params)
        
        valid_auth = None
        
        # Önce basit bir GET ile doğru auth stratejisini bulmaya çalış (v3 için)
        if params.get("version", 2) == 3 and len(strategies) > 1:
             for auth_data in strategies:
                try:
                    transport = await UdpTransportTarget.create((target_ip, self.port), timeout=timeout, retries=0)

                    errorIndication, errorStatus, _, _ = await getCmd(
                        SnmpEngine(),
                        auth_data,
                        transport,
                        ContextData(),
                        ObjectType(ObjectIdentity("1.3.6.1.2.1.1.5.0"))
                    )
                    if not errorIndication and not errorStatus:
                        valid_auth = auth_data
                        break
                except:
                    continue
        
        if not valid_auth:
            valid_auth = strategies[0]

        results = []
        try:
            transport = await UdpTransportTarget.create((target_ip, self.port), timeout=timeout, retries=retries)

            # walkCmd kullanarak tüm ağacı gez
            async for (errorIndication, errorStatus, errorIndex, varBinds) in walkCmd(
                SnmpEngine(),
                valid_auth,
                transport,
                ContextData(),
                ObjectType(ObjectIdentity(oid)),
                lexicographicMode=False
            ):
                if errorIndication or errorStatus:
                    break
                
                for varBind in varBinds:
                    results.append(str(varBind[1]))
        except Exception:
            pass
        return results

    async def get_device_details(self, ip: str, snmp_params: Dict[str, Any] = {}) -> Dict[str, Any]:
        """
        Cihazın detaylı sağlık ve donanım bilgilerini çeker (Asenkron).
        Ayrıca ham veri ile birlikte arayüzün beklediği formatı da döner.
        """
        metrics = await self._fetch_metrics(ip, snmp_params)
        
        # Arayüz uyumluluğu için "interfaces" anahtarını basit liste formatında da dönelim
        # (Veritabanına kaydetme işlemi servis katmanında yapılacak, burası sadece veri çekme)
        
        return metrics

    async def _fetch_metrics(self, ip: str, params: Dict[str, Any]) -> Dict[str, Any]:
        # Discovery modu için daha agresif timeout/retry ayarları
        mode = params.get("mode")
        is_discovery = mode == "discovery" or mode is True

        get_timeout = 1.0 if is_discovery else 2.0
        get_retries = 0 if is_discovery else 1
        walk_timeout = 1.5 if is_discovery else 2.0
        walk_retries = 0 if is_discovery else 1

        # OID Tanımları
        OIDS = {
            "sys_descr": "1.3.6.1.2.1.1.1.0",
            "sys_uptime": "1.3.6.1.2.1.1.3.0",
            "sys_name": "1.3.6.1.2.1.1.5.0",
            "sys_location": "1.3.6.1.2.1.1.6.0",
            "sys_contact": "1.3.6.1.2.1.1.4.0",
            
            # Interface
            "if_descr": "1.3.6.1.2.1.2.2.1.2",
            "if_type": "1.3.6.1.2.1.2.2.1.3",
            "if_speed": "1.3.6.1.2.1.2.2.1.5",
            "if_oper_status": "1.3.6.1.2.1.2.2.1.8", # 1:Up, 2:Down
            "if_phys_address": "1.3.6.1.2.1.2.2.1.6",
            "if_in_octets": "1.3.6.1.2.1.2.2.1.10",
            "if_out_octets": "1.3.6.1.2.1.2.2.1.16",
            "if_in_errors": "1.3.6.1.2.1.2.2.1.14",
            "if_out_errors": "1.3.6.1.2.1.2.2.1.20",

            # Host-Resources / UCD-SNMP tabanlı CPU & RAM metrikleri (mevcutsa)
            # CPU: hrProcessorLoad (1.3.6.1.2.1.25.3.3.1.2) -> Yüzde yük
            "cpu_load": "1.3.6.1.2.1.25.3.3.1.2",
            # Bellek (kB): memTotalReal / memAvailReal (UCD-SNMP)
            "mem_total_kb": "1.3.6.1.4.1.2021.4.5.0",
            "mem_avail_kb": "1.3.6.1.4.1.2021.4.6.0"
        }

        descr = await self._get_request(ip, OIDS["sys_descr"], params, timeout=get_timeout, retries=get_retries) or "Bilinmiyor"
        uptime = await self._get_request(ip, OIDS["sys_uptime"], params, timeout=get_timeout, retries=get_retries) or "0"
        name = await self._get_request(ip, OIDS["sys_name"], params, timeout=get_timeout, retries=get_retries) or ip
        location = await self._get_request(ip, OIDS["sys_location"], params, timeout=get_timeout, retries=get_retries) or "Konum Belirtilmemiş"
        contact = await self._get_request(ip, OIDS["sys_contact"], params, timeout=get_timeout, retries=get_retries) or "İletişim Yok"

        base_info = {
            "description": descr,
            "uptime": uptime,
            "name": name,
            "location": location,
            "contact": contact
        }

        # Interface Detayları
        if_descrs = await self._walk_request(ip, OIDS["if_descr"], params, timeout=walk_timeout, retries=walk_retries)
        if_oper_statuses = await self._walk_request(ip, OIDS["if_oper_status"], params, timeout=walk_timeout, retries=walk_retries)
        if_speeds = await self._walk_request(ip, OIDS["if_speed"], params, timeout=walk_timeout, retries=walk_retries)
        if_phys = await self._walk_request(ip, OIDS["if_phys_address"], params, timeout=walk_timeout, retries=walk_retries)
        if_in_octets = await self._walk_request(ip, OIDS["if_in_octets"], params, timeout=walk_timeout, retries=walk_retries)
        if_out_octets = await self._walk_request(ip, OIDS["if_out_octets"], params, timeout=walk_timeout, retries=walk_retries)
        
        interfaces = []
        if if_descrs and if_oper_statuses:
            count = min(len(if_descrs), len(if_oper_statuses))
            for i in range(count):
                speed_val = if_speeds[i] if i < len(if_speeds) else "0"
                
                try:
                    speed_mbps = int(speed_val) / 1000000
                    speed_str = f"{speed_mbps:.1f} Mbps"
                except:
                    speed_str = "-"
                
                # Hex string mac address conversion could be needed here if raw bytes
                mac = if_phys[i] if i < len(if_phys) else ""

                interfaces.append({
                    "id": i + 1, # SNMP index genelde 1'den başlar ama burada dizi indexi + 1
                    "if_index": i + 1,
                    "name": if_descrs[i],
                    "status": "UP" if if_oper_statuses[i] == '1' else "DOWN",
                    "speed": speed_str,
                    "mac_address": mac,
                    "in_octets": if_in_octets[i] if i < len(if_in_octets) else "0",
                    "out_octets": if_out_octets[i] if i < len(if_out_octets) else "0"
                })

        # CPU & RAM Metrikleri (mevcutsa)
        cpu_usage = None
        try:
            cpu_loads = await self._walk_request(ip, OIDS["cpu_load"], params, timeout=walk_timeout, retries=walk_retries)
            cpu_values = [int(v) for v in cpu_loads if str(v).isdigit()]
            if cpu_values:
                cpu_usage = sum(cpu_values) / len(cpu_values)
        except Exception:
            cpu_usage = None

        memory_total_kb = None
        memory_used_kb = None
        memory_usage = None
        try:
            total_kb_raw = await self._get_request(ip, OIDS["mem_total_kb"], params, timeout=get_timeout, retries=get_retries)
            avail_kb_raw = await self._get_request(ip, OIDS["mem_avail_kb"], params, timeout=get_timeout, retries=get_retries)
            if total_kb_raw and avail_kb_raw and str(total_kb_raw).isdigit() and str(avail_kb_raw).isdigit():
                memory_total_kb = int(total_kb_raw)
                avail_kb = int(avail_kb_raw)
                memory_used_kb = max(memory_total_kb - avail_kb, 0)
                if memory_total_kb > 0:
                    memory_usage = (memory_used_kb / memory_total_kb) * 100.0
        except Exception:
            pass

        metrics: Dict[str, Any] = {
            **base_info,
            "interfaces": interfaces,
            "interface_count": len(interfaces),
            "active_interface_count": len([i for i in interfaces if i["status"] == "UP"]),
            "cpu_usage": cpu_usage,
            "memory_total_kb": memory_total_kb,
            "memory_used_kb": memory_used_kb,
            "memory_usage": memory_usage,
        }

        # Basit bir "Health Score" (0-100) hesapla
        # Not: Bu skor kaba bir tahmindir; gelecekte daha gelişmiş bir algoritma ile
        # interface hata oranları, uptime ve servis durumları da dahil edilebilir.
        score = 100.0

        if isinstance(cpu_usage, (int, float)):
            # 50%'den sonra daha agresif düşüş
            cpu_over = max(cpu_usage - 50.0, 0)
            score -= min(cpu_over * 0.5, 30.0)

        if isinstance(memory_usage, (int, float)):
            mem_over = max(memory_usage - 60.0, 0)
            score -= min(mem_over * 0.4, 25.0)

        # Çok düşük uptime (örneğin yeni reboot) için hafif ceza
        try:
            uptime_ticks = int(str(uptime))
            # sysUpTime genelde 1/100 saniye cinsinden gelir
            uptime_hours = uptime_ticks / (100 * 60 * 60)
            if uptime_hours < 1:
                score -= 5.0
        except Exception:
            pass

        score = max(0.0, min(100.0, score))

        health_level = "healthy"
        if score < 50:
            health_level = "critical"
        elif score < 80:
            health_level = "warning"

        metrics["health_score"] = int(round(score))
        metrics["health_level"] = health_level

        return metrics
