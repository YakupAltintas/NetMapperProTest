import platform
from scapy.all import sniff, ARP, IP, Ether, sendp
from scapy.config import conf
import asyncio
import socket
import time
import threading
from core.logging_config import get_logger

logger = get_logger("traffic_service")

# Windows'a özel scapy arayüz fonksiyonu sadece Windows ortamında import edilir.
# Linux tabanlı Docker konteynerlerinde bu modül mevcut değildir (winreg hatası).
if platform.system() == "Windows":
    from scapy.arch.windows import get_windows_if_list  # type: ignore[attr-defined]
else:
    get_windows_if_list = None  # type: ignore[assignment]

class TrafficMonitor:
    def __init__(self):
        self.stop_sniffer = False
        self.packet_queue = asyncio.Queue()
        self.current_ip = self.get_local_ip()
        self.known_macs = set() # Tanıdığımız cihazların listesi
    
    def get_local_ip(self):
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(('8.8.8.8', 80))
            IP = s.getsockname()[0]
        except Exception:
            IP = '127.0.0.1'
        finally:
            s.close()
        return IP

    def get_correct_interface(self):
        target_ip = self.current_ip
        try:
            if get_windows_if_list is None:
                logger.warning(
                    "Windows'a özel trafik izleme arayüzü bu ortamda devre dışı (platform=%s).",
                    platform.system(),
                )
                return None

            if_list = get_windows_if_list()
            for iface in if_list:
                if "ips" in iface and target_ip in iface["ips"]:
                    return iface
        except Exception as e:
            logger.error(f"Arayüz arama hatası: {e}")
        return None

    def start_active_probing(self):
        """
        Ağı canlı tutmak için periyodik olarak Broadcast ARP gönderir.
        Bu, cihazların 'Ben buradayım!' demesini sağlar.
        """
        while not self.stop_sniffer:
            try:
                # Herkese "Ben kimim?" diye sor (Broadcast ARP)
                # Bu zararsızdır ama trafiği tetikler.
                # pdst=Kendi Gateway IP'niz olsa daha iyi ama broadcast de iş görür.
                pkt = Ether(dst="ff:ff:ff:ff:ff:ff") / ARP(pdst="255.255.255.255")
                sendp(pkt, verbose=0)
                
                # Eğer tanıdığımız MAC'ler varsa onlara da özel "Naber?" paketi at
                # (Bu kısım çok agresif olmamalı)
                
            except:
                pass
            time.sleep(2) # 2 saniyede bir dürt

    def start_sniffing_thread(self, loop, queue):
        correct_iface = self.get_correct_interface()
        if correct_iface:
            conf.iface = correct_iface["name"]
            logger.info(f"Canlı İzleme Başladı (Interface: {conf.iface})")
        else:
            logger.error("Uygun ağ kartı bulunamadı!")
            return # Arayüz yoksa başlatma

        # Aktif dürtme thread'ini başlat
        probe_thread = threading.Thread(target=self.start_active_probing, daemon=True)
        probe_thread.start()

        def packet_callback(pkt):
            try:
                src_ip = None
                dst_ip = None
                proto = "UNKNOWN"

                if IP in pkt:
                    src_ip = pkt[IP].src
                    dst_ip = pkt[IP].dst
                    proto = "IP"
                elif ARP in pkt:
                    src_ip = pkt[ARP].psrc
                    dst_ip = pkt[ARP].pdst
                    proto = "ARP"
                
                if src_ip and dst_ip:
                    data = {
                        "type": "traffic",
                        "src": src_ip,
                        "dst": dst_ip,
                        "proto": proto
                    }
                    loop.call_soon_threadsafe(queue.put_nowait, data)
            except:
                pass

        def run_sniffer():
            try:
                # store=False bellek dostudur
                sniff(prn=packet_callback, store=False, filter="arp or ip")
            except Exception as e:
                logger.error(f"Sniffer Hatası: {e}")

        # İŞTE DÜZELTME BURADA: sniff işlemini ayrı bir Thread'de başlatıyoruz!
        sniffer_thread = threading.Thread(target=run_sniffer, daemon=True)
        sniffer_thread.start()

traffic_monitor = TrafficMonitor()
