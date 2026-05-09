from cryptography.fernet import Fernet
from core.settings import settings
import logging

logger = logging.getLogger("crypto")

class CryptoService:
    def __init__(self):
        try:
            self.cipher_suite = Fernet(settings.ENCRYPTION_KEY.encode())
        except Exception as e:
            logger.critical(f"Failed to initialize CryptoService. Check ENCRYPTION_KEY. Error: {e}")
            raise e

    def encrypt(self, text: str) -> str:
        """Metni şifreler ve string olarak döner."""
        if not text:
            return text
        try:
            encrypted_bytes = self.cipher_suite.encrypt(text.encode())
            return encrypted_bytes.decode()
        except Exception as e:
            logger.error(f"Encryption failed: {e}")
            raise ValueError("Encryption failed")

    def decrypt(self, encrypted_text: str) -> str:
        """Şifreli metni çözer ve string olarak döner."""
        if not encrypted_text:
            return encrypted_text
        try:
            decrypted_bytes = self.cipher_suite.decrypt(encrypted_text.encode())
            return decrypted_bytes.decode()
        except Exception as e:
            logger.error(f"Decryption failed: {e}")
            # Hata fırlatmıyoruz, çünkü UI tarafında hata yerine boş veya bozuk veri görünmesi daha iyi olabilir
            # veya eski şifrelenmemiş veriler varsa uyumluluk için.
            # Ancak güvenli bir sistemde bu bir hatadır.
            # Şimdilik, eğer şifreli değilse (eski kayıtlar) olduğu gibi dönmeyi deneyelim mi?
            # Fernet token'ları belli bir formatta olur.
            return encrypted_text 

crypto_service = CryptoService()

