# NetMapper Pro (Enterprise Edition) 🚀

**NetMapper Pro**, kurumsal ağlar, ofisler ve ev kullanıcıları için geliştirilmiş, modüler ve modern bir **Ağ Yönetim ve İzleme Sistemi (NMS)**'dir. Kamuya açık bir açık kaynak lisansı ile dağıtılmamaktadır; lisans metni aşağıdaki [License](#license) bölümünde yer alır.

Sürüm: **v3.8.1 (Simulation UX & Custom Templates)**

Artık **Merkezi Tarama Konsolu**, **Docker & Docker Compose**, **Rate Limiting**, **İyileştirilmiş Error Handling** ve **Test Altyapısı** ile kurumsal dağıtıma hazır. v3.6 ile **Framer Motion animasyonları**, **gelişmiş Toast sistemi**, **tablo sıralama & sayfalama**, **breadcrumb navigasyonu** ve **profesyonel micro-interactions** eklendi. v3.6.1 ile **Topoloji sayfası tamamen yeniden tasarlandı**: custom ReactFlow node'ları, glassmorphism paneller, canlı ağ istatistikleri, dairesel CPU/RAM gauge'leri ve interaktif legend. v3.7.0 ile **Ağ Simülasyon Laboratuvarı** eklendi. v3.8.0 ile **proje modeli Organization > Site > Segment hiyerarşisine taşındı**, discovery kapsam seçimi eklendi ve yönetim ekranları yeniden tasarlandı. v3.8.1 ile simülasyonda **çoklu cihaz ekleme**, **genişletilmiş uç nokta preset'leri**, **özel şablon düzenleme/silme** ve **şablon topolojisini mevcut ağdan güncelleme** desteği geldi.

![Status](https://img.shields.io/badge/Status-Active-success)
![Backend](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python-blue)
![Frontend](https://img.shields.io/badge/Frontend-React%20%7C%20Vite-yellow)
![Security](https://img.shields.io/badge/Security-JWT%20%7C%20Argon2-red)
![Monitoring](https://img.shields.io/badge/Monitoring-HTTP%20%7C%20TCP%20%7C%20SNMP-purple)
![License](https://img.shields.io/badge/License-All%20rights%20reserved-lightgrey)

---

## 📚 Dokümantasyon

- [**Kısa (hızlı başlangıç):**](KULLANIM_KILAVUZU_KISA.md) — kurulum, `.env` ve arayüz odaklı pratik akış
- [**Detaylı (adım adım):**](KULLANIM_KILAVUZU_DETAYLI.md) — aynı konuların genişletilmiş hali ve tüm modüller
- [**Mimari (repo rehberi):**](MIMARI.md) — klasör yapısı, uçtan uca akışlar, backend/frontend eşlemesi

**API belgeleri (backend çalışırken):** [Swagger UI](http://localhost:5555/docs) · [ReDoc](http://localhost:5555/redoc)

---

## 📁 Proje yapısı (özet)

| Yol | İçerik |
|-----|--------|
| `backend/` | FastAPI uygulaması (`main.py`), `api/`, `services/`, `db/`, Alembic migrasyonları |
| `frontend/` | React (Vite + TypeScript), `src/pages`, `src/components` |
| `docker-compose.yml` | Geliştirme: SQLite, frontend `3000` → Nginx, backend `5555` |
| `docker-compose.prod.yml` | Production: PostgreSQL 15, backend `5555`, frontend `80` (Nginx) |
| `pytest.ini` | Kök `pytest` ayarları; testler `backend/tests/` altında |
| `run_netmapper.bat` | Windows: backend + frontend’i ayrı pencerelerde başlatır |

---

## 🆕 Son Güncellemeler (v3.8.1)

### Ağ Simülasyon Laboratuvarı — Çoklu cihaz ve şablon yönetimi (v3.8.1)

- **Çoklu cihaz ekleme:** Tasarım araç çubuğunda *Çoklu Ekle* ile alt ağ (CIDR), isteğe bağlı IP aralığı, cihaz sayısı (1–500) ve birden fazla cihaz preset'i seçerek toplu sanal cihaz oluşturma. IP, MAC, hostname, servisler ve metrikler otomatik atanır; tek adımda geri alma (undo) desteklenir.
- **Uç nokta preset'leri:** Simülasyonda *Cihaz Ekle* ve *Çoklu Ekle* içindeki **Uç Noktalar** kategorisine tablet, Android telefon, Windows/Linux dizüstü ve masaüstü, geliştirici istasyonu, Chromebook, ince istemci, VoIP masa telefonu, POS/kiosk gibi ek cihaz şablonları eklendi.
- **Özel şablon düzenleme ve silme:** *Şablonlar* sekmesinde kaydettiğiniz özel şablonlarda düzenle ve sil aksiyonları her zaman görünür (dokunmatik ve hover olmadan erişilebilir). Eski kayıtlar da özel şablon olarak tanınır.
- **Şablon içeriğini güncelleme:** Şablon düzenlerken *Topolojiyi mevcut ağdan güncelle* seçeneği ile tasarım ekranındaki ağdan cihaz seçerek şablonun cihaz, bağlantı, subnet, VLAN, grup ve ACL içeriğini yenileyebilirsiniz; yalnızca ad/açıklama/kategori güncellemek için bu seçenek kapalı bırakılabilir.

### Organization Hiyerarşisi ve Discovery Kapsamı (v3.8.0)

- **Veri modeli güncellendi:** `Project` yapısı `Organization > Site > Segment` hiyerarşisine dönüştürüldü.
- **Discovery kapsam seçimi:** Topoloji panelinde tarama artık `Kurum / Alan / Segment` kapsamında başlatılabiliyor.
- **Segment odaklı tarama:** Segment seçildiğinde CIDR kapsamı doğrudan discovery akışına taşınıyor.
- **Otomatik konumlandırma:** Bulunan cihazlar IP/CIDR eşleşmesine göre uygun site/segment ile ilişkilendiriliyor.
- **Yeni endpoint:** Discovery için kapsam ağacı sağlayan `GET /api/v1/discovery/scope-tree` eklendi.
- **Auth/CRUD genişletmeleri:** Organization, Site ve Segment yönetimi için API akışları tamamlandı.

### Yönetim Ekranı UI Yenilemesi (v3.8.0)

- **Admin Organizations sayfası** tamamen yenilendi.
- Kurum, kullanıcı, alan ve segment yönetimi için modern kart/panel/modal akışı eklendi.
- UX iyileştirmeleri: daha net görsel hiyerarşi, aksiyon butonları, kaydırmalı yönetim panelleri.

### Simülasyon Senkronizasyon Düzeltmesi (v3.8.0)

- Simülasyonda zaman zaman görülen `PUT /api/v1/simulation/{id} -> 404` senaryosu için otomatik toparlama eklendi.
- Stale backend id durumunda frontend artık `PUT` sonrası `POST` fallback ile kaydı yeniden oluşturup id eşlemesini güncelliyor.
- Silme tarafında da `404` durumunda local eşleme temizlenerek tekrar hata üretmesi engelleniyor.

### Metin / Lokalizasyon Düzeltmeleri (v3.8.0)

- Arayüzdeki ASCII Türkçe metinler standart Türkçe karakterlerle güncellendi.
- Yönetim ekranları ve ilgili backend mesajlarında dil tutarlılığı iyileştirildi.

### Ağ Simülasyon Laboratuvarı (v3.7.0 + v3.8.1)

- **Sanal Ağ Tasarımcısı:** Sürükle-bırak ile cihaz ekleme, bağlantı oluşturma ve ağ topolojisi tasarlama. Router, Switch, Firewall, AP, Server, IoT ve daha fazlası için hazır cihaz preset'leri; **çoklu cihaz ekleme** (alt ağ + IP aralığı + çoklu preset, v3.8.1).
- **Hazır ve özel şablonlar:** Small Office, Enterprise Campus, Data Center, IoT Network ve ISP gibi 5 kategoride hazır şablonlar; mevcut ağı **şablon olarak kaydetme**, özel şablonlarda **düzenle / sil** ve isteğe bağlı **topolojiyi tasarım ağından güncelleme** (v3.8.1).
- **Tarama Simülasyonu:** 5 farklı tarama modu (Quick, Full Port, OS Detection, Vulnerability, Stealth SYN). 16 gerçek CVE kaydıyla güvenlik açığı tespiti simülasyonu.
- **Canlı Trafik Simülasyonu:** 6 trafik profili (Random, Office, Database, IoT Telemetry, DDoS Attack, Web-heavy). ACL/Firewall kuralları ile paket engelleme simülasyonu. `@tanstack/react-virtual` ile sanallaştırılmış trafik tablosu.
- **Ağ Güvenliği:** ACL kuralları tanımlama (allow/deny), VLAN segmentasyonu, cihaz grupları oluşturma ve Network Health Score (kullanılabilirlik, performans, güvenlik bazlı 0-100 skor).
- **Gelişmiş Özellikler:** Undo/Redo (Ctrl+Z/Y) desteği, ağ klonlama, cihaz çoğaltma, çoklu seçim ve toplu silme, tarama/trafik sonuçları dışa aktarma (TXT/CSV), 3 topoloji yerleşim algoritması (Grid, Circular, Hierarchical).
- **Performans İzleme:** CPU/RAM metrik dalgalanması, eşik aşımı uyarı sistemi, zaman serisi performans grafiği ve otomatik kaydetme (30 saniye).
- **Backend Persistence:** Simülasyon ağları artık sadece localStorage yerine API üzerinden veritabanında saklanıyor. `SimulationNetwork` modeli, kullanıcı ve organizasyon bazlı izolasyon, CRUD endpoint'leri (`/api/v1/simulation`). Backend erişilemezse localStorage fallback olarak çalışır.

### Topoloji Sayfası Yeniden Tasarımı (v3.6.1)

- **Custom ReactFlow Node'ları:** Glassmorphism kart tasarımı; cihaz tipi bazlı gradient arka plan (core vs endpoint); online/offline ping animasyonlu LED; health score gradient bar; seçim durumunda glow ring; 4 yönlü handle.
- **Topoloji Toolbar:** Glassmorphism floating bar; gradient başlık; canlı tarama durumu göstergesi; dropdown export menüsü (PNG/SVG/PDF); framer-motion giriş animasyonu.
- **Ağ İstatistik Overlay'i:** Toplam cihaz, online/offline sayıları, bağlantı ve backbone sayısı; online yüzde progress bar; slide-in animasyonu.
- **Cihaz Tipi Legend'ı:** 12 cihaz tipi (Router, Switch, Firewall, AP, Server, Database, Storage, Printer, Camera, Mobile, Laptop, Desktop) ikon ve renkleriyle; backbone vs access link renkleri; online/offline göstergeleri; animasyonlu açılır/kapanır panel.
- **DeviceDetails Sidebar:** Framer-motion slide-in/out; glassmorphism; tab sistemi (Bilgi/SNMP) animated indicator ile; CPU/RAM için SVG dairesel gauge'ler; hızlı aksiyon butonları; detay sayfasına yönlendirme.
- **Discovery Terminal:** macOS tarzında üst çubuk; glassmorphism terminal; animasyonlu log girişleri; step geçişleri (AnimatePresence); otomatik scroll; iyileştirilmiş unknown device listesi.
- **ConnectedTopology:** Aynı custom node tipleri; glassmorphism toolbar ve durum paneli; ambient glow efektleri; animasyonlu performans overlay'i (CPU/RAM progress bar).

### Profesyonel UI/UX Yenileme (v3.6)

- **Animasyonlu Login Sayfası:** Canvas tabanlı gerçek zamanlı ağ parçacık (particle) animasyonu, glassmorphism kart tasarımı, CSS grid overlay, radial gradient glow efekti ve Framer Motion ile kademeli giriş animasyonları. Şifre göster/gizle toggle ve loading spinner eklendi.
- **Sayfa Geçiş Animasyonları:** `framer-motion` + `AnimatePresence` ile tüm sayfa geçişlerinde yumuşak fade+slide animasyonu. Layout bileşeni route key bazlı animasyon yönetimi sağlıyor.
- **Dashboard Zenginleştirme:** Animated Counter Hook ile 0'dan hedefe smooth cubic-ease sayaç animasyonu; skeleton loading state'leri; boş durum (empty state) yönlendirmesi; uptime oranı ve çevrimdışı cihaz istatistik kartları; motion staggered giriş animasyonları; hover'da yükselme efekti; animasyonlu uptime progress bar'ı; vendor ve OS dağılımı görsel çizgileri.
- **Tablo İyileştirmeleri (DeviceList):** Sütun bazlı sıralama (IP, Hostname, Vendor, OS, Durum — ASC/DESC); sayfa başı 10/25/50/100 seçenekli sayfalama; checkbox ile çoklu satır seçimi ve toplu silme; animasyonlu filtre paneli; port overflow göstergesi (+N); skeleton loading ve akıllı empty state.
- **Breadcrumb Navigasyonu:** Tüm sayfalara entegre edilen reusable breadcrumb bileşeni — Home ikonu, tıklanabilir ara linkler, aktif sayfa göstergesi ve truncate desteği.
- **Gelişmiş Toast Sistemi:** Her toast'ın altında kalan süreyi gösteren progress bar; opsiyonel action butonları; maksimum 5 toast stack limiti; Framer Motion ile akıcı giriş/çıkış ve layout animasyonları; tip bazlı glow efektleri; hata toast'ları için uzatılmış süre.
- **Empty State İllüstrasyonları:** Tüm sayfalardaki boş durumlar için animasyonlu, ikon bazlı merkezi bileşen — Dashboard, DeviceList, DeviceDetail, Monitor ve Settings sayfalarına entegre.
- **Micro-Interactions:** Buton press efekti; hover'da kart yükselmesi; cam efekti (backdrop-blur); Online/Offline badge'lerinde pulse dot; tab animasyonları; tutarlı focus ring'ler; progress bar genişlik animasyonları; shimmer skeleton efekti.

### API Düzeltmeleri

- **Notification Routes:** Bildirim CRUD endpoint'leri `/settings` alt yolundan root seviyeye taşındı — frontend ile URL uyumsuzluğundan kaynaklanan 404 hatası giderildi.
- **Trailing Slash:** Settings ve Notifications endpoint'lerindeki 307 Temporary Redirect sorunu frontend config'deki URL'lere trailing slash eklenerek çözüldü.

### Önceki Sürüm (v3.5.x)

- **Bağlı Cihazlar Topolojisi:** Topoloji haritasında bir switch/router seçildiğinde, sağdaki `DeviceDetails` panelinden erişilebilen yeni bir **"Bağlı Cihazlar"** görünümü eklendi.
- **Alt Topoloji API'si:** Root cihaza ait 1-hop komşuluk ilişkilerini dönen yeni subgraph endpoint'i.
- **Protokol Rozetleri:** Alt topoloji üzerindeki bağlantılar cam efektli rozetler ile görsel olarak vurgulanıyor.
- **Cihaz Performans Özeti:** Alt topoloji ekranında root cihaz için CPU/RAM kullanımı ve uptime bilgisi overlay'i.

---

## 🌟 Öne Çıkan Özellikler

### 1. 🧠 Akıllı Cihaz Sınıflandırma (YENİ v3.0)
*   **Rule Engine:** JSON tabanlı kurallar seti ile cihazları otomatik tanır (Vendor, OS, Hostname analizi).
*   **Geniş Kütüphane:** Router, Switch, Firewall, Access Point, Camera, Printer, Mobile, Laptop gibi özel tipleri ayırt eder.

### 2. 🗄️ İlişkisel Interface Yönetimi (YENİ v3.0)
*   **SQL Tabanlı Veri:** Port/Interface verileri (Hız, MAC, Durum, Paket Sayacı) artık JSON yerine ilişkisel tablolarda tutulur.
*   **Derin Analiz:** Hangi portun ne kadar veri tükettiğini veya hata ürettiğini veritabanı seviyesinde sorgulayabilirsiniz.

### 3. 🎨 Yeni Nesil Görselleştirme ve UX
*   **Modüler Mimari:** Harita, Terminal ve Detay panelleri bağımsız bileşenlere ayrıldı.
*   **Canlı Trafik Animasyonu:** Ağdaki paket akışını ve cihazlar arası trafiği gerçek zamanlı olarak izleyin.
*   **Akıllı Veri Gösterimi:** Karmaşık SNMP verileri insan tarafından okunabilir formatlarda.

### 4. 🖥️ Sunucu ve Uygulama İzleme (APM)
*   **HTTP/HTTPS Monitörü:** Web sitelerinizin erişilebilirliğini ve yanıt sürelerini (ms) ölçer.
*   **TCP Port Kontrolü:** Veritabanı (1433, 5432), SSH (22) veya RDP (3389) gibi kritik servislerin ayakta olup olmadığını denetler.

### 5. 🔐 Güvenlik ve Erişim Yönetimi
*   **JWT Authentication:** Güvenli oturum yönetimi.
*   **Rol Tabanlı Erişim (RBAC):** Admin, Operator ve Viewer yetkilendirmesi.
*   **Pasif (Soft) Silme:** Kurumlar silinmek yerine pasife alınabilir, veri kaybı önlenir.

### 6. 🕷️ Akıllı Topoloji Keşfi
*   **Interactive Crawler:** LLDP/CDP komşulukları üzerinden otomatik haritalandırma.
*   **Persistent Discovery State:** Tarama durumları RAM yerine veritabanında tutulur, sunucu kapansa bile işlem devam eder.

### 7. 🔍 Gelişmiş Envanter Yönetimi
*   **Detaylı Filtreleme:** Cihazları Durum (Online/Offline), Tip (Switch, Server) ve Marka (Cisco, HP) kriterlerine göre süzün.
*   **Akıllı Arama:** IP, Hostname, MAC Adresi veya Vendor ismine göre anlık arama yapın.

### 8. 💎 Modern ve Akıcı Arayüz
*   **Glassmorphism:** Yarı saydam paneller, neon efektler ve modern bulanıklık (blur) efektleri.
*   **Kullanıcı Odaklı:** İyileştirilmiş navigasyon, özel scrollbarlar ve yumuşak animasyonlar.

### 9. 🛡️ Hata Yönetimi ve Stabilite (YENİ v3.3)
*   **Error Boundary:** React bileşen hataları artık tüm uygulamayı çökertmiyor, kullanıcıya anlamlı hata mesajları gösteriliyor.
*   **Input Validation:** IP adresi ve subnet formatları backend seviyesinde doğrulanıyor.
*   **Profesyonel Loglama:** Tüm aktif `print()` ifadeleri (13 adet) logger sistemine dönüştürüldü. Sistem logları yapılandırılmış dosya sisteminde saklanıyor.

### 10. ⚡ Performans ve Ölçeklenebilirlik (YENİ v3.3)
*   **Pagination:** Cihaz listesi API'si artık sayfalama desteği ile büyük veri setlerini verimli şekilde yönetiyor.
*   **Health Check:** Sistem durumu `/health` ve ayrıntılı altyapı sağlığı `/health/details` endpoint'leri üzerinden izlenebilir (DB bağlantısı, disk alanı, RAM kullanımı, rate limiting durumu vb.).
*   **Subnet Tarama:** Crawler artık subnet'leri otomatik genişletip işleyebiliyor.

### 11. 🎮 Gelişmiş Tarama Kontrolü (YENİ v3.3)
*   **Stop/Resume:** Taramaları istediğiniz zaman durdurup devam ettirebilirsiniz.
*   **Persistent State:** Tarama durumu sayfa değişikliklerinde korunuyor.
*   **SNMP Fallback:** SNMP sorgularında birden fazla credential deneniyor, bağlantı başarısızlıkları kullanıcıya bildiriliyor.

### 12. 🔧 Production-Ready Altyapı (YENİ v3.4)
*   **Rate Limiting:** DDoS saldırılarına karşı API endpoint'lerinde `slowapi` tabanlı hız sınırlaması.
*   **Containerization:** Docker ve Docker Compose desteği ile tek komutla kurulum.
*   **Stabilite:** Veritabanı transaction yönetimi (rollback) ve hata yakalama iyileştirmeleri.
*   **Test Altyapısı:** Pytest entegrasyonu ve temel test senaryoları (hazır durumda).
*   **Config Validation:** Kritik environment değişkenleri `pydantic-settings` tabanlı `Settings` katmanı ile tip güvenli olarak doğrulanır.

### 13. 🔔 Alarm ve Raporlama (YENİ v3.4)
*   **Akıllı Bildirimler:** Cihaz durum değişikliklerinde (UP/DOWN) veya keşif tamamlandığında Email/Webhook (Slack, Teams) bildirimi gönderir.
*   **Excel Raporlama:** Envanter ve sağlık durumunu tek tıkla Excel formatında dışa aktarın.
*   **Notification Logs:** Gönderilen tüm bildirimlerin tarihçesini saklar.

### 14. 🎯 Merkezi Tarama Yönetimi (YENİ v3.5)
*   **Tek Noktadan Kontrol:** Tüm tarama işlemleri (IP, Subnet, Topoloji) artık Topoloji sayfasındaki Discovery Console üzerinden yönetiliyor.
*   **Hızlı Erişim:** Dashboard üzerinden tek tıkla tarama konsoluna erişim sağlayan modern yönlendirme sistemi.
*   **Quick Scan:** IP veya Subnet bazlı hızlı tarama özelliği konsola entegre edildi.

### 15. 🩺 Cihaz ve Topoloji Health Score (YENİ v3.5.x)
*   **SNMP Tabanlı Health Score:** Cihazların CPU/RAM kullanımı ve uptime değerlerinden 0-100 arası bir sağlık skoru üretilir (yeşil/sarı/kırmızı).
*   **Detay Ekranında Rozetler:** `DeviceDetail` sayfasında ve Topoloji sağ panelindeki `DeviceDetails` bileşeninde health score, cihazın online durumuyla birlikte renkli badge olarak gösterilir.
*   **Sistem Sağlığı:** Uygulama sunucusunun genel durumu `/health/details` endpoint'i ile; veritabanı bağlantısı, disk alanı, bellek kullanımı ve rate limiting bilgileriyle birlikte gözlemlenebilir.

### 16. ✨ Profesyonel UI/UX (YENİ v3.6)
*   **Framer Motion Animasyonları:** Sayfa geçişleri, kart girişleri, toast bildirimleri ve tab geçişlerinde akıcı animasyonlar.
*   **Animated Counter:** Dashboard istatistik kartlarında sayıların 0'dan hedefe animasyonlu sayımı.
*   **Gelişmiş Toast:** Progress bar, action butonları, stack limiti ve tip bazlı glow efektleri.
*   **Tablo Sıralama & Sayfalama:** DeviceList'te sütun bazlı sıralama, çoklu sayfa desteği ve toplu seçim/silme.
*   **Breadcrumb:** Tüm sayfalarda konum göstergesi ile zenginleştirilmiş navigasyon.
*   **Skeleton Loading:** Veri yüklenirken shimmer efektli placeholder'lar.
*   **Empty State:** Boş sayfalarda kullanıcıyı yönlendiren animasyonlu bileşenler.

### 17. 🗺️ Topoloji Sayfası Yeniden Tasarımı (YENİ v3.6.1)
*   **Custom Node'lar:** ReactFlow için glassmorphism kart tasarımlı özel node bileşeni; cihaz tipi bazlı gradient, online/offline LED, health score bar.
*   **Canlı İstatistikler:** Toplam cihaz, online/offline sayıları, bağlantı sayısı ve online yüzde progress bar içeren floating overlay.
*   **Interaktif Legend:** 12 cihaz tipi ve bağlantı renkleriyle animasyonlu açılır/kapanır panel.
*   **SVG Gauge'ler:** DeviceDetails sidebar'ında CPU ve RAM kullanımı için dairesel ilerleme göstergeleri.
*   **Glassmorphism Terminal:** Discovery Panel'de macOS tarzı başlık çubuğu, animasyonlu log girişleri ve step geçişleri.

### 18. 🧪 Ağ Simülasyon Laboratuvarı (v3.7.0 · genişletildi v3.8.1)
*   **Sanal Ağ Oluşturucu:** Sürükle-bırak ile sanal cihaz ve bağlantılar; Router, Switch, Firewall, AP, Server, NAS, IoT ve **genişletilmiş uç nokta** preset'leri (tablet, Android, Windows/Linux laptop/desktop, geliştirici istasyonu, Chromebook, ince istemci, VoIP, POS vb.).
*   **Çoklu cihaz ekleme (v3.8.1):** CIDR, isteğe bağlı IP aralığı, adet ve birden fazla preset ile toplu oluşturma; otomatik IP/MAC/hostname ve tek undo adımı.
*   **Şablonlar:** Hazır ağ şablonları; özel şablon kaydetme; **düzenle / sil** ve **topolojiyi mevcut tasarım ağından güncelleme** (v3.8.1).
*   **Tarama Simülasyonu:** 5 tarama modu — Quick, Full Port, OS Detection, Vulnerability (16 gerçek CVE), Stealth SYN.
*   **Trafik Simülasyonu:** 6 profil (Office, DDoS, IoT vb.) ile gerçekçi paket üretimi; ACL kurallarıyla engelleme simülasyonu; sanallaştırılmış tablo.
*   **Ağ Güvenliği:** ACL/Firewall kuralları, VLAN segmentasyonu, cihaz grupları ve 0-100 arası Network Health Score.
*   **Undo/Redo & Gelişmiş İşlemler:** Tam geri al/yinele desteği, ağ klonlama, cihaz çoğaltma, çoklu seçim, toplu silme, dışa aktarma (TXT/CSV).
*   **Backend Persistence:** API-tabanlı kalıcı depolama (`/api/v1/simulation` CRUD endpoint'leri), kullanıcı/organizasyon izolasyonu, localStorage offline fallback.

---

## 🛠️ Kurulum ve Çalıştırma

### Ön Gereksinimler
*   **Docker & Docker Compose** (önerilen tek komutla kurulum için)
*   Alternatif olarak: **Python 3.10+** (Docker imajı `python:3.10-slim`), **Node.js 20+** ve npm (Vite 7 / mevcut frontend zinciri için önerilir; daha eski Node sürümleri uyumsuz olabilir)
*   Gerçek ağ taraması için: **Nmap**; Windows’ta paket yakalama için genelde **Npcap**
*   İsteğe bağlı: gelişmiş SNMP/SSH taramaları için ağ erişimi ve güvenlik duvarı kuralları

### 1. Docker ile Hızlı Kurulum (Development)

```bash
# Geliştirme ortamını ayağa kaldırın (SQLite)
docker-compose up --build
```
Uygulama adresleri:
*   Frontend: `http://localhost:3000` (container içi Nginx; Vite dev sunucusu değildir)
*   Backend API: `http://localhost:5555`

Geliştirme `docker-compose.yml` içinde backend CORS kökenleri `http://localhost:3000` olarak ayarlıdır; yalnızca Vite ile (`5173`) çalışıyorsanız manuel kurulum veya `CORS_ORIGINS` güncellemesi gerekir.

### 2. Production Deployment (PostgreSQL) 🚀

Kurumsal/Canlı ortamlar için **PostgreSQL** içeren production yapısını kullanın:

```bash
# Production ortamını ayağa kaldırın (PostgreSQL + Nginx)
docker-compose -f docker-compose.prod.yml up -d --build
```

Bu komut:
*   **PostgreSQL 15** veritabanı sunucusunu başlatır.
*   **Backend** servisini Postgres'e bağlar.
*   **Frontend** servisini Nginx üzerinden optimize edilmiş şekilde sunar.

#### Doğrulama
*   **Frontend:** `http://localhost` (veya sunucu IP adresiniz)
*   **Backend API:** `http://localhost:5555`

**Güvenlik:** `docker-compose.prod.yml` içindeki veritabanı parolası örnek amaçlıdır. Canlı ortamda mutlaka güçlü parolalar ve gizli yönetimi (ör. Docker secrets / `.env`) kullanın; `CORS_ORIGINS` ile ön yüz adresinizi eşleştirin.

### 3. Manuel Kurulum (Geliştirme İçin)

#### Backend Kurulumu

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# Mac/Linux: source .venv/bin/activate

pip install -r requirements.txt
python -m uvicorn main:app --reload --host 127.0.0.1 --port 5555
```

Sanal ortam klasörü `venv` yerine `.venv` de olabilir; önemli olan etkinleştirdikten sonra `pip install` ile bağımlılıkların kurulmasıdır.

İsteğe bağlı: `backend/.env` dosyasını oluşturup [Kısa kılavuz](KULLANIM_KILAVUZU_KISA.md) veya [Detaylı kılavuz](KULLANIM_KILAVUZU_DETAYLI.md) bölüm 0’daki örnek içerikle doldurun (veritabanı, CORS, `ENCRYPTION_KEY`, `GEMINI_API_KEY`, SMTP vb.).

**CORS:** `CORS_ORIGINS` tanımlı değilse backend, Vite varsayılanı olan `http://localhost:5173` (ve birkaç yedek port) ile Docker geliştirme adresi `http://localhost:3000` için kökenlere izin verir.

#### Frontend Kurulumu

```bash
cd frontend
npm install
npm run dev
```

İsteğe bağlı: `frontend/.env` oluşturup kılavuzdaki `VITE_API_URL` / `VITE_WS_URL` örneklerini kullanın.

Tarayıcıda geliştirme sunucusu: `http://localhost:5173` (Vite varsayılanı; port meşgulse farklı olabilir).

#### Windows: tek tıkla başlatma

Proje kökünde `run_netmapper.bat`, `backend` içinde `.venv` etkinleştirilmiş olarak Uvicorn’u ve `frontend` için `npm run dev` komutunu ayrı CMD pencerelerinde açar. Önce `backend` ve `frontend` için bir kez sanal ortam / `npm install` adımlarını tamamlayın.

#### İlk giriş (geliştirme)

Veritabanında `admin` kullanıcısı yoksa backend açılışında varsayılan süper kullanıcı oluşturulur: kullanıcı adı **`admin`**, şifre **`admin`**. **Üretim ortamında bu hesabı devre dışı bırakın veya şifreyi mutlaka değiştirin.**

### 4. Testler (pytest)

Tüm testler `backend/tests/` altındadır. Kök dizindeki `pytest.ini` yapılandırması kullanılır; komutları `backend` klasöründen çalıştırın:

```bash
cd backend
python -m pytest
```

---

## License

This project is under active development and is not licensed for public use,
distribution, or modification at this time.

All rights are reserved by the author.  
Licensing terms may be defined and published in the future.
