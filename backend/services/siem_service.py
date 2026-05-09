from datetime import datetime
from typing import Any, Dict, Optional


class SiemNormalizer:
    """
    Ham switch / ağ loglarından normalize edilmiş CEF kayıtları üretmek
    için basit bir adaptör.
    """

    @staticmethod
    def _sanitize(value: Optional[str]) -> str:
        if value is None:
            return ""
        return str(value).replace("\\", "\\\\").replace("=", "\\=").replace("|", "\\|")

    @classmethod
    def to_cef(
        cls,
        *,
        device_vendor: str = "NetMapperPro",
        device_product: str = "SwitchMonitor",
        device_version: str = "1.0",
        signature_id: str,
        name: str,
        severity: int,
        src_ip: Optional[str] = None,
        dst_ip: Optional[str] = None,
        src_port: Optional[int] = None,
        dst_port: Optional[int] = None,
        mac: Optional[str] = None,
        vlan: Optional[str] = None,
        attack_type: Optional[str] = None,
        extra: Optional[Dict[str, Any]] = None,
        timestamp: Optional[datetime] = None,
    ) -> str:
        """
        CEF:0|Vendor|Product|Version|Signature|Name|Severity| extensions
        """
        cef_header = (
            f"CEF:0|{cls._sanitize(device_vendor)}|{cls._sanitize(device_product)}|"
            f"{cls._sanitize(device_version)}|{cls._sanitize(signature_id)}|"
            f"{cls._sanitize(name)}|{severity}"
        )

        extensions: Dict[str, Any] = {}

        if src_ip:
            extensions["src"] = src_ip
        if dst_ip:
            extensions["dst"] = dst_ip
        if src_port is not None:
            extensions["spt"] = src_port
        if dst_port is not None:
            extensions["dpt"] = dst_port
        if mac:
            extensions["dmac"] = mac
        if vlan:
            extensions["cs2Label"] = "vlan"
            extensions["cs2"] = vlan
        if attack_type:
            extensions["cs1Label"] = "attackType"
            extensions["cs1"] = attack_type

        if timestamp:
            extensions["end"] = int(timestamp.timestamp() * 1000)

        if extra:
            for k, v in extra.items():
                if v is None:
                    continue
                extensions[str(k)] = v

        ext_parts = []
        for k, v in extensions.items():
            if isinstance(v, (int, float)):
                ext_parts.append(f"{k}={v}")
            else:
                ext_parts.append(f"{k}={cls._sanitize(str(v))}")

        ext_str = " ".join(ext_parts)
        return f"{cef_header}| {ext_str}".strip()


