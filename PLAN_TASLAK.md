# NetMapper v2.0 - Mimari Beyaz Bülten (White Paper)
> **Baş Mimar (Chief Architect) & CTO Raporu**
> **Tarih:** 24 Ocak 2026
> **Durum:** Onay Bekliyor (Draft)

## 1. ANALİZ VE KAVRAMSALLAŞTIRMA (Legacy Audit)

### Yönetici Özeti
Mevcut NetMapperPro (v3.5) kod tabanı incelendi. Temel ağ keşif fonksiyonlarını (SNMP, SSH, Nmap) yerine getirse de, mimari yapısı bir "Kurumsal Platform"dan ziyade bir "Kavram Kanıtı" (PoC) niteliğindedir. Ölçeklenemeyen monolitik yapısı ve kritik güvenlik açıkları, sistemin sıfırdan tasarlanmasını zorunlu kılmaktadır.

### Kritik Teknik Borçlar ve Mimari Zayıflıklar
*   **Monolitik ve Polling (Sorgulama) Odaklı Yapı:** Sistem, merkezi bir sunucunun tüm cihazlara aktif olarak erişmesine (polling) dayanıyor. Bu yapı ağ büyüdükçe tıkanır; 10.000 cihazlık bir tarama merkezi sunucuyu felç eder. Dağıtık bir yapı yoktur.
*   **Güvenlik Zafiyetleri:**
    *   *Gömülü Sırlar (Hardcoded Secrets):* JWT anahtarları ve Veritabanı şifreleri kodun içine gömülmüş (`settings.py`, `docker-compose.yml`).
    *   *Dinamik Şifreleme Hatası:* Fernet anahtarları her başlatmada yeniden üretiliyor, bu da şifrelenmiş verilerin (credentials) her restart'ta kaybolmasına neden oluyor.
    *   *Zayıf Kimlik Yönetimi:* Varsayılan `admin/admin` şifreleri ve yetersiz RBAC.
*   **Bloklayan Operasyonlar:** `asyncio` kullanılsa da, bloklayan kütüphaneler (paramiko, senkron dosya I/O) gerçek zamanlı izlemeyi sekteye uğratıyor.
*   **Yetersiz Eklenti Mimarisi:** "Plugin" denilen yapılar aslında hardcoded servisler. Yeni protokol eklemek çekirdek kod değişikliği gerektiriyor.
*   **Dağıtım Kırılganlığı:** Docker yapısı temel seviyede. Kubernetes (K8s) veya secret management entegrasyonu yok.

---

## 2. TEKNOLOJİ YIĞINI SEÇİMİ (Tech Stack)

### Dil ve Çalışma Zamanı: **Hibrit (Python + Go)**

*   **Backend Çekirdeği (Beyin): Python 3.12+ (FastAPI)**
    *   *Gerekçe:* Python, veri işleme, orkestrasyon ve hızlı API geliştirme konusunda liderdir. FastAPI, yüksek performanslı async yapısı ve zengin kütüphane desteği (SQLAlchemy, AI/ML araçları) nedeniyle yönetim katmanı için seçilmiştir.
*   **Tarama Ajanları (İşçiler): Go (Golang)**
    *   *Gerekçe:* Dağıtık "Mikro-Ajanlar" için **Go**, Rust ve Python'a tercih edildi.
        *   *Python'a Karşı:* Go, tek bir statik binary üretir (uç noktalara kolay dağıtım), çok daha az bellek tüketir ve binlerce eşzamanlı IP taramasını (goroutines) Python'dan çok daha verimli yönetir.
        *   *Rust'a Karşı:* Rust marjinal olarak daha hızlı olsa da, Go'nun ağ araçları için geliştirme hızı ve standart kütüphanesi (net/http, net) üstündür.
    *   *Rolü:* Yüksek hızlı port tarama, SNMP yürüyüşü (walk) ve uç noktada trafik dinleme.

### Veri Katmanı: **Üçlü Strateji (The Triad)**

*   **Ana Veri Deposu: PostgreSQL (v16+)**
    *   *Rolü:* "Gerçeğin Kaynağı". İlişkisel verileri tutar: Envanter, Kullanıcı Hesapları, Erişim Kontrolleri, Proje Meta Verileri.
*   **Sıcak Veri ve Önbellek: Redis (Cluster)**
    *   *Rolü:* "Sinir Sistemi".
        *   Ajan İletişimi için Mesaj Kuyruğu (Pub/Sub).
        *   Taramalar için Dağıtık Kilit (Distributed Locking).
        *   Gerçek zamanlı oturum durumu önbelleği.
*   **Zaman Serisi: InfluxDB (v2.0)**
    *   *Rolü:* "Kara Kutu". Yüksek hacimli telemetri verilerini tutar:
        *   Zaman içindeki Ping gecikmeleri.
        *   Arayüz trafik istatistikleri (bant genişliği kullanımı).
        *   Binlerce cihazın CPU/RAM geçmişi.
    *   *Neden:* PostgreSQL bu veriyle hızla şişer; InfluxDB yüksek yazma (write) performansı için optimize edilmiştir.

---

## 3. MİMARİ TASARIM (The Blueprint)

### A. Mikro-Ajan Mimarisi (Dağıtık Tarama)
"Merkezi Çekme" (Pull) modelinden "Dağıtık İtme/Çekme" (Push/Pull) modeline geçiyoruz.

*   **Kontrolcü (Merkezi Beyin):**
    *   Ajanlar için gRPC/mTLS endpoint'i sunar.
    *   "Tarama İşleri" (Scan Jobs) dağıtır (Örn: "192.168.10.0/24 subnetini tara").
    *   Sonuçları işler ve veritabanına yazar.
*   **İşçiler (NetAgents):**
    *   Farklı ağ segmentlerine (VLAN, Şube) dağıtılan hafif Go binary'leri.
    *   Kontrolcüye kalıcı bir **WebSocket (WSS)** veya **gRPC** tüneli kurar (Firewall dostu - sadece outbound).
    *   Görevleri yerelde işler ve sonuçları stream eder.
    *   *Fayda:* Her subnete inbound port açmaya gerek kalmaz. Ajan güvenli bölgenin *içinde* çalışır.

### B. Eklenti (Plugin) Motoru
Protokol desteği için modüler tasarım.
*   **Çekirdek:** Soyut bir `ProtocolInterface` tanımlar (Bağlan, Getir, Ayrıştır, Kopar).
*   **Uygulama:** Protokol işleyicilerinin dinamik yüklenmesi.
    *   `protocols/ssh`
    *   `protocols/snmp`
    *   `protocols/mqtt`
*   Yeni protokol eklemek, sadece bu arayüzü implemente edip `PluginRegistry`'ye kaydetmekten ibarettir.

### C. Güvenlik Katmanı (Zero Trust)
*   **mTLS (Karşılıklı TLS):** Kontrolcü ve Ajanlar arasındaki iletişim, dahili CA sertifikaları ile şifrelenir ve karşılıklı doğrulanır.
*   **Vault Entegrasyonu:** HashiCorp Vault (veya basitleştirilmiş bir secret store) şunları yönetir:
    *   Hedef Cihaz Kimlik Bilgileri (Rest durumunda şifreli, sadece iş sırasında Ajana enjekte edilir).
    *   Veritabanı Şifreleri.
    *   API Anahtarları.
*   **Uyumluluk:**
    *   Audit Logging (Kim, neyi, ne zaman taradı).
    *   Encryption at Rest (Hassas DB kolonları için AES-256).
    *   API Gateway seviyesinde katı RBAC (Role Based Access Control).

---

## 4. MÜHENDİSLİK STANDARTLARI (Quality Gate)

### CI/CD Süreçleri
*   **Linting & Stil:** `ruff` (Python), `golangci-lint` (Go).
*   **Test:**
    *   *Birim:* Backend için `pytest`, Ajanlar için `go test`.
    *   *Entegrasyon:* Geçici Postgres/Redis kaldıran Docker tabanlı testler.
*   **Derleme (Build):**
    *   İmajları minimal tutmak için Multi-stage Docker build'leri (Go için Distroless imajlar).

### Dağıtım Stratejisi
*   **Konteynerizasyon:** Her bileşen bir Docker konteyneridir.
*   **Orkestrasyon:**
    *   **Helm Charts:** Kubernetes dağıtımı için (Enterprise).
    *   **Docker Compose:** Geliştiriciler ve tek düğümlü kurulumlar için.

---

## 5. ADIM ADIM YOL HARİTASI (Implementation Roadmap)

### FAZ 1: ANALİZ & TASARIM (Tamamlandı)
Bu aşama mevcut durumun anlaşılması ve yeni mimarinin temellerinin atılmasını kapsar.
*   **1.1 Legacy Audit:** Mevcut kod tabanının analizi ve risklerin belirlenmesi.
*   **1.2 Teknoloji Seçimi:** Hibrit (Python/Go) yapı ve Veritabanı üçlüsü (Postgres/Redis/Influx) onayı.
*   **1.3 Mimari Beyaz Bülten:** Projenin anayasası olan bu dokümanın hazırlanması.

### FAZ 2: TEMEL (FOUNDATION) - "İskeletin Kurulması"
Bu aşamada projenin fiziksel yapısı oluşturulur, CI/CD ve geliştirme ortamı hazırlanır. Kod yazımından ziyade "ortam hazırlığı" odaklıdır.

*   **2.1 Proje Yapılandırması (Monorepo Setup)**
    *   `backend/` (FastAPI), `agent/` (Go), `frontend/` (React) dizinlerinin ayrılması.
    *   Git konfigürasyonu, `.gitignore` ve `README` dosyalarının düzenlenmesi.
*   **2.2 Konteyner Orkestrasyonu (Docker Environment)**
    *   Geliştirme için `docker-compose.yml` hazırlanması.
    *   PostgreSQL, Redis ve InfluxDB servislerinin ayağa kaldırılması ve kalıcı volume tanımları.
    *   Veritabanı bağlantı testleri.
*   **2.3 Backend Çekirdek (The Brain Core)**
    *   FastAPI iskelet projesinin başlatılması.
    *   Konfigürasyon yönetimi (Pydantic Settings, `.env` yükleyici).
    *   Loglama altyapısının (JSON formatlı, rotasyonlu) kurulması.
    *   Veritabanı bağlantı katmanı (SQLAlchemy Async Session) ve Migration altyapısı (Alembic).
*   **2.4 Ajan Çekirdek (The Worker Core)**
    *   Go modülünün (`go mod init`) başlatılması.
    *   Temel CLI yapısı (Cobra veya stdlib flag).
    *   Konfigürasyon okuyucu (Viper veya native).
    *   Basit bir "Loglayıcı" ve "Sinyal Yakalayıcı" (Graceful Shutdown).

### FAZ 3: ÇEKİRDEK UYGULAMA (MVP) - "Sistemin Canlanması"
Bu aşama, sistemin "Minimum Çalışır Ürün" haline gelmesidir. Ajan ve Backend'in ilk kez konuşması hedeflenir.

*   **3.1 İletişim Protokolü (The Synapse)**
    *   Backend üzerinde WebSocket Sunucu (Connection Manager) implementasyonu.
    *   Go Ajan üzerinde WebSocket İstemcisi implementasyonu (`gorilla/websocket` veya native).
    *   İki yönlü mesajlaşma formatının (JSON veya Protobuf) tasarlanması.
    *   Basit Handshake ve "Ping/Pong" testi (Heartbeat).
*   **3.2 Temel Tarama Motoru (Discovery v1)**
    *   **Ajan:** Go tarafında `ICMP Ping Scanner` yazılması (Raw socket veya privileged exec kullanmadan).
    *   **Ajan:** Belirli bir IP aralığını (CIDR) tarayıp "Canlı IP'leri" listeleme yeteneği.
    *   **Backend:** Tarama emrini (Job) üretip kuyruğa (Redis) atması.
    *   **Backend:** Gelen sonuçları alıp PostgreSQL veritabanına (Devices tablosu) kaydetmesi.
*   **3.3 Kimlik Doğrulama (mTLS Başlangıcı)**
    *   Ajan ve Sunucu arasında basit bir Token veya Sertifika tabanlı doğrulama mekanizmasının entegrasyonu.

### FAZ 4: BETA & PROFESYONEL - "Yeteneklerin Artırılması"
Sistemin gerçek bir Ağ Yönetim ürününe dönüştüğü aşamadır. Detaylı veri toplama başlar.

*   **4.1 Gelişmiş Tarama (Discovery v2)**
    *   **Ajan (Port Tarama):** Yüksek hızlı Port Scanner (TCP SYN/Connect) modülü.
    *   **Ajan (SNMP):** Go SNMP kütüphanesi (`gosnmp`) ile cihazlardan OID (SysDescr, Uptime) çekilmesi.
    *   **Backend (Topoloji):** LLDP/CDP verilerinin işlenerek topoloji grafiğinin (Nodes & Edges) oluşturulması.
*   **4.2 Kullanıcı Arayüzü (Frontend Dashboard)**
    *   React + Vite projesinin kurulması.
    *   Modern, Cyber-Style CSS/UI kütüphanesinin (Mantine veya Tailwind) entegrasyonu.
    *   Cihaz Listesi, Detay Sayfası ve Basit Ağ Haritası bileşenleri.
*   **4.3 Eklenti & Güvenlik**
    *   SSH Eklentisinin (Plugin) tasarlanması (Paramiko yerine Go crypto/ssh tercih edilebilir veya Python worker).
    *   Credential'ların güvenli saklanması (Vault entegrasyonu veya AES-GCM şifreleme).

### FAZ 5: KURUMSAL (ENTERPRISE) - "Ölçek ve Uyumluluk"
Sistemin 10.000+ cihazı yönetebilecek ve kurumsal denetimlerden geçebilecek seviyeye gelmesi.

*   **5.1 Yüksek Ölçeklenebilirlik**
    *   Ajanların otomatik güncellenmesi (Auto-update).
    *   Backend'in Kubernetes üzerinde çoklu replica (Horizontal Scale) çalışacak hale getirilmesi.
    *   Redis Cluster ve Zaman Serisi (InfluxDB) optimizasyonları.
*   **5.2 Uyumluluk ve Raporlama**
    *   SOC2 uyumlu Audit Loglama (Kim, ne zaman, hangi komutu çalıştırdı?).
    *   PDF/Excel formatında detaylı Envanter ve Güvenlik Raporları.
    *   SIEM entegrasyonu (Splunk/ELK'ya log basma).

## Kullanıcı Onayı Gerekiyor
> [!IMPORTANT]
> Bu plan, **Hibrit Python/Go** mimarisine geçişi önerir. Bu, karmaşıklığı artırır (iki dil) ancak performansı garanti eder. "Hız" direktifiniz doğrultusunda bu yolda ilerliyoruz.

> [!WARNING]
> Mevcut veritabanı şemasını iptal edip, normalize edilmiş yeni bir yapı kuracağız. Eski verilerin (gerekirse) migrasyonu ayrı bir çalışma gerektirecektir.
