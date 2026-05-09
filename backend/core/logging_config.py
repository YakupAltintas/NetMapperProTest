import logging
import sys
from logging.handlers import RotatingFileHandler
import os

# Log klasörünü oluştur
if not os.path.exists("logs"):
    os.makedirs("logs")

# Log Formatı
LOG_FORMAT = "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
DATE_FORMAT = "%Y-%m-%d %H:%M:%S"

def get_logger(name: str):
    logger = logging.getLogger(name)
    logger.setLevel(logging.INFO)

    # Eğer handler zaten varsa tekrar ekleme (Duplicate log önlemek için)
    if logger.handlers:
        return logger

    # 1. Konsol Çıktısı (Renkli ve düzenli)
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setFormatter(logging.Formatter(LOG_FORMAT, datefmt=DATE_FORMAT))
    logger.addHandler(console_handler)

    # 2. Dosya Kaydı (Rotating - Dosya şişmesini engeller)
    # 5 MB'lık dosyalar, en fazla 3 tane yedek tutar
    file_handler = RotatingFileHandler(
        f"logs/{name}.log", maxBytes=5*1024*1024, backupCount=3, encoding='utf-8'
    )
    file_handler.setFormatter(logging.Formatter(LOG_FORMAT, datefmt=DATE_FORMAT))
    logger.addHandler(file_handler)

    return logger

