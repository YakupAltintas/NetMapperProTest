import speedtest
from core.logging_config import get_logger

logger = get_logger("speed_service")

def run_speed_test_sync():
    """
    İnternet hızını ölçer. 
    Bu işlem 10-30 saniye sürebilir.
    """
    logger.info("Hız Testi Başlatılıyor...")
    try:
        st = speedtest.Speedtest()
        
        # En iyi sunucuyu bul
        logger.info("En iyi sunucu aranıyor...")
        st.get_best_server()
        
        # İndirme Hızı
        logger.info("İndirme (Download) ölçülüyor...")
        download_bps = st.download()
        
        # Yükleme Hızı
        logger.info("Yükleme (Upload) ölçülüyor...")
        upload_bps = st.upload()
        
        # Ping
        ping = st.results.ping
        
        # Sonuçları Mbps'ye çevir (1 Mbps = 1.000.000 bps)
        result = {
            "download": round(download_bps / 1_000_000, 2),
            "upload": round(upload_bps / 1_000_000, 2),
            "ping": round(ping, 1),
            "server": st.results.server["sponsor"]
        }
        
        logger.info(f"Test Bitti: {result}")
        return result
        
    except Exception as e:
        logger.error(f"Hız Testi Hatası: {e}")
        return {"error": str(e)}

