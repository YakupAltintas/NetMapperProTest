import paramiko
import asyncio
import socket
from core.logging_config import get_logger
from core.security import crypto_service

logger = get_logger("ssh_service")

class SSHService:
    def __init__(self):
        # Genel kullanım için varsayılan timeout (önceki davranışla uyumlu)
        # Discovery tarafında gerekirse fonksiyon çağrılarında ayrıca override edilir.
        self.timeout = 5

    async def validate_credentials(self, ip: str, username: str, password: str, port: int = 22, timeout: int | None = None) -> bool:
        """
        SSH bağlantısını dener ve başarılı olup olmadığını döndürür.
        Non-blocking olması için run_in_executor kullanılır.

        timeout parametresi discovery sırasında daha agresif ayarlarla
        çağrılabilmesi için opsiyonel hale getirildi.
        """
        # Şifre şifreli gelmiş olabilir (DB'den), çözmeyi dene
        try:
            password = crypto_service.decrypt(password)
        except:
            pass # Şifreli değilse olduğu gibi kullan

        loop = asyncio.get_event_loop()
        try:
            effective_timeout = timeout if timeout is not None else self.timeout
            result = await loop.run_in_executor(None, self._sync_ssh_connect, ip, username, password, port, effective_timeout)
            return result
        except Exception as e:
            logger.error(f"SSH Validation Error for {ip}: {e}")
            return False

    async def get_neighbors(self, ip: str, username: str, password: str, port: int = 22, timeout: int | None = None) -> list:
        """
        SSH üzerinden komşu cihazları çekmeye çalışır.
        Şimdilik Cisco 'show lldp neighbors detail' ve 'show cdp neighbors detail' dener.
        """
        # Şifre şifreli gelmiş olabilir (DB'den), çözmeyi dene
        try:
            password = crypto_service.decrypt(password)
        except:
            pass

        loop = asyncio.get_event_loop()
        try:
            effective_timeout = timeout if timeout is not None else self.timeout
            return await loop.run_in_executor(None, self._sync_get_neighbors, ip, username, password, port, effective_timeout)
        except Exception as e:
            logger.error(f"SSH Get Neighbors Error for {ip}: {e}")
            return []

    def _sync_ssh_connect(self, ip: str, username: str, password: str, port: int, timeout: int) -> bool:
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        try:
            client.connect(
                hostname=ip,
                port=port,
                username=username,
                password=password,
                timeout=timeout,
                allow_agent=False,
                look_for_keys=False
            )
            return True
        except Exception as e:
            logger.warning(f"SSH Connect failed for {ip}: {e}")
            return False
        finally:
            client.close()

    def _sync_get_neighbors(self, ip: str, username: str, password: str, port: int, timeout: int) -> list:
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        neighbors = []
        import time
        import re
        
        try:
            client.connect(
                hostname=ip,
                port=port,
                username=username,
                password=password,
                timeout=timeout,
                allow_agent=False,
                look_for_keys=False
            )
            
            # Shell aç
            shell = client.invoke_shell()
            time.sleep(1)
            
            # Buffer temizle
            if shell.recv_ready():
                shell.recv(65535)

            # Terminal uzunluğunu ayarla
            shell.send("terminal length 0\n")
            time.sleep(0.5)
            if shell.recv_ready():
                shell.recv(65535) # Komut çıktısını yut
            
            # LLDP Neighbors Dene
            shell.send("show lldp neighbors detail\n")
            
            # Çıktı okuma döngüsü (Daha güvenli)
            output = ""
            max_wait = 10 # Maksimum bekleme süresi
            start_time = time.time()
            last_data_time = time.time()
            
            while time.time() - start_time < max_wait:
                if shell.recv_ready():
                    data = shell.recv(65535).decode('utf-8', errors='ignore')
                    output += data
                    last_data_time = time.time()
                else:
                    # Veri gelmiyorsa ve son veriden sonra 1.5 saniye geçtiyse bitmiş sayalım
                    if output and (time.time() - last_data_time > 1.5):
                        break
                    time.sleep(0.1)

            logger.debug(f"SSH LLDP Output for {ip}: {len(output)} bytes")
            
            # LLDP Regex (Cisco ve genel)
            # Management Addresses: 1.1.1.1 veya IP: 1.1.1.1
            ip_pattern = re.compile(r"IP(?: Address)?:?\s*(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})", re.IGNORECASE)
            mgmt_pattern = re.compile(r"Management Address(?:es)?:\s*.*?(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})", re.DOTALL | re.IGNORECASE)
            
            ips = ip_pattern.findall(output)
            # Eğer IP: ile bulamadıysa Management Address dene
            mgmt_ips = mgmt_pattern.findall(output)
            ips.extend(mgmt_ips)
                
            for found_ip in ips:
                if found_ip != ip and found_ip != "0.0.0.0" and not found_ip.startswith("127."):
                    neighbors.append(found_ip)
            
            # Eğer LLDP boşsa veya azsa CDP dene (Yedek olarak)
            if not neighbors:
                shell.send("show cdp neighbors detail\n")
                
                output = ""
                start_time = time.time()
                last_data_time = time.time()
                
                while time.time() - start_time < max_wait:
                    if shell.recv_ready():
                        data = shell.recv(65535).decode('utf-8', errors='ignore')
                        output += data
                        last_data_time = time.time()
                    else:
                         if output and (time.time() - last_data_time > 1.5):
                            break
                         time.sleep(0.1)

                logger.debug(f"SSH CDP Output for {ip}: {len(output)} bytes")

                # CDP Regex
                cdp_pattern = re.compile(r"IP address:?\s*(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})", re.IGNORECASE)
                ips = cdp_pattern.findall(output)
                for found_ip in ips:
                    if found_ip != ip and found_ip != "0.0.0.0":
                        neighbors.append(found_ip)

            client.close()
            unique_neighbors = list(set(neighbors))
            logger.info(f"SSH Neighbors for {ip}: {unique_neighbors}")
            return unique_neighbors
            
        except Exception as e:
            logger.error(f"SSH Neighbor Fetch failed for {ip}: {e}")
            return []
        finally:
            client.close()
