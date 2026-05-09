from functools import lru_cache
from typing import List, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict
from cryptography.fernet import Fernet


class Settings(BaseSettings):
    """
    Uygulama genelinde kullanılan environment değişkenleri için
    tip güvenli ve merkezi bir doğrulama katmanı.

    Not:
    - Varsayılanlar development için güvenlidir.
    - Production ortamında kritik alanlar (ör. DATABASE_URL) mutlaka override edilmelidir.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Genel
    ENV: str = "development"

    # Veritabanı
    DATABASE_URL: str = "sqlite:///./netmapper.db"

    # CORS
    CORS_ORIGINS: Optional[str] = None

    # Security - Şifreleme Anahtarı (Production'da mutlaka değiştirilmeli)
    # Varsayılan: Her başlatmada yeni bir key üretir (geliştirme ortamı için kullanışlı ama persistency için kötü)
    # Production için: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    # komutuyla üretilen anahtarı .env dosyasına ekleyin.
    ENCRYPTION_KEY: str = Fernet.generate_key().decode()

    # Gemini / AI log analizi ayarları
    # API anahtarı .env içinden okunur, frontend'e hiçbir zaman gönderilmez.
    GEMINI_API_KEY: Optional[str] = None
    # Uygulama için varsayılan, hızlı ve uygun maliyetli model
    GEMINI_MODEL: str = "gemini-2.5-flash"

    def get_cors_origins(self, default_origins: Optional[List[str]] = None) -> List[str]:
        """
        ENV'den gelen CORS_ORIGINS değerini virgülle ayrılmış string yerine
        güvenli bir listeye dönüştürür.
        """
        if self.CORS_ORIGINS:
            return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]
        return default_origins or []


@lru_cache()
def get_settings() -> Settings:
    return Settings()


# Uygulama genelinde import edeceğimiz singleton benzeri instance
settings = get_settings()
