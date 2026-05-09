# NetMapperPro — Proje Mimarisi (Uçtan Uca)

Bu doküman, NetMapperPro reposunun **tamamını** kapsayan bir mimari açıklamadır: hangi klasör/dosya ne yapar, içindeki ana yapı taşları nelerdir, değişiklikler nereye etki eder ve uçtan uca akışlar (frontend → backend → servis → DB) nasıl işler.

> Not: Bu doküman “repo snapshot”ına göre hazırlanmıştır. Yeni dosya ekledikçe/taşıdıkça güncellemeniz gerekir.

---

## 1) Büyük Resim: Katmanlar ve Bileşenler

NetMapperPro iki ana bileşenden oluşur:

- **Backend**: FastAPI (Python) + SQLAlchemy + Alembic + servis katmanı  
- **Frontend**: React (Vite) + TypeScript + Context tabanlı state yönetimi

Çalışma mantığı genel olarak şu şekildedir:

```text
Kullanıcı (Browser)
  └─ Frontend (React/Vite)
       ├─ AuthContext: JWT + Project Context Header (X-Project-Id)
       ├─ DiscoveryContext: Discovery console polling (2 sn)
       └─ Axios → Backend API (FastAPI)
             ├─ Router (api/*.py) → validation + auth + project scope
             ├─ Service (services/*.py) → iş mantığı
             ├─ DB (SQLAlchemy models) → kalıcı veri
             └─ Background Tasks / WebSocket
```

Sistemin ana özellikleri:

- **Envanter ve ağ taraması**: Nmap ile subnet scan, cihazları DB’ye yazar.
- **Topoloji keşfi**: SNMP/SSH ile (LLDP/CDP/ARP) komşuluk çıkarır; `DiscoverySession` üzerinden canlı state saklar.
- **Canlı trafik**: Scapy ile paket sniff → backend WebSocket → frontend animasyon/grafik.
- **Monitörleme**: HTTP/TCP/ICMP kontrolleri; durum değişiminde bildirim tetiklenebilir.
- **Bildirim**: Email/Webhook; logları DB’ye yazar.
- **Raporlama**: Excel export (inventory/health).
- **Log merkezi + AI analiz**: Device log toplama (SSH) + DB log analizi (Gemini).
- **RBAC + Multi-tenant (Project)**: Proje bazlı izolasyon; superuser global görünüm.

---

## 2) Repo Kök Dizini: Dosya/Klasör Kataloğu

### 2.1 Kök (Root) Dosyalar

- **`README.md`**: Ürün tanımı, özellikler, kurulum/çalıştırma yönergeleri.
- **`ROADMAP.md`**: Yol haritası.
- **`LICENSE`**: Lisans metni.
- **`pytest.ini`**: Pytest konfigürasyonu.
- **`docker-compose.yml`**: Development Docker Compose (SQLite).
- **`docker-compose.prod.yml`**: Production Docker Compose (PostgreSQL + Nginx).
- **`run_netmapper.bat`**: Windows’ta backend+frontend’i ayrı pencerelerde başlatan script.
- **`NetMapper_PROJECT_REPORT.md` / `.zip`**: Proje raporu/doküman arşivi (uygulama kodundan bağımsız).
- **`dummy/`**: (İçeriğe göre değişebilir) Deneme/dummy alanı.

### 2.2 `backend/` (FastAPI)

Backend içinde ana giriş noktası `backend/main.py`’dir. `api/*_routes.py` dosyaları HTTP/WebSocket endpoint’lerini tanımlar; iş mantığı `services/` altındadır; veri modeli `db/` altındadır.

### 2.3 `frontend/` (React/Vite)

Frontend `frontend/src/main.tsx`’den başlar; `App.tsx` router tanımlar; Context’ler (Auth/Discovery/Toast) uygulamanın ana state yönetimidir; sayfalar `src/pages`’dadır.

---

## 3) Backend Mimarisi (FastAPI)

### 3.1 Giriş Noktası: `backend/main.py`

`backend/main.py` backend uygulamasını ayağa kaldıran ana dosyadır:

- **FastAPI app oluşturur** (`app = FastAPI(...)`)
- **Security headers middleware** ekler (CSP, X-Frame-Options vs.)
- **Rate limiting** kurar (`slowapi`)
- **CORS** konfigürasyonu (ENV `CORS_ORIGINS` veya dev default)
- **Router include** eder:
  - `/api/v1/auth` → `api/auth_routes.py`
  - `/api/v1/discovery` → `api/discovery_routes.py`
  - `/api/v1/network` → `api/network_routes.py`
  - `/api/v1/settings` → `api/settings_routes.py`
  - `/api/v1/monitor` → `api/monitor_routes.py`
  - `/api/v1/notifications` → `api/notification_routes.py`
  - `/api/v1/reports` → `api/report_routes.py`
  - `/api/v1/logs` → `api/log_routes.py`
- **Health endpoint’leri**:
  - `GET /health` → test uyumluluğu için `{status:"ok"}`
  - `GET /health/details` → DB/disk/memory/rate-limit bilgisi
- **Startup event**: Trafik izleme sniffer thread’ini başlatır.
- **Default superuser**: `admin/admin` kullanıcısını (yoksa) oluşturur.

> Etki: Burada eklenen middleware/routers tüm API davranışını etkiler. Yeni endpoint eklenecekse çoğunlukla `api/` altına yazılır ve `main.py`’de include edilir.

### 3.2 Konfigürasyon: `backend/core/`

- **`core/settings.py`**
  - Pydantic Settings ile `.env`/ENV okur.
  - Önemli değişkenler:
    - `ENV` (development/production)
    - `DATABASE_URL` (SQLite/Postgres)
    - `CORS_ORIGINS`
    - `ENCRYPTION_KEY` (Fernet)
    - `GEMINI_API_KEY`, `GEMINI_MODEL`
  - Etki: DB bağlantısı ve şifreleme/AI özellikleri buraya bağlıdır.

- **`core/security.py`**
  - `CryptoService` ile Fernet şifreleme/çözme.
  - Etki: SNMP community / SSH password gibi alanlar DB’de şifreli saklanır; servisler ve API’ler bu yardımcıyla decrypt/encrypt eder.

- **`core/logging_config.py`**
  - `get_logger(name)` ile hem konsola hem `backend/logs/*.log` dosyalarına log yazar (rotating).
  - Etki: Servislerin log çıktıları buraya bağlı.

- **`core/limiter.py`**
  - SlowAPI limiter instance (`Limiter(get_remote_address)`).
  - Etki: Rate limit kuralı eklenen endpoint’ler burada tanımlı limiter ile çalışır.

### 3.3 Veritabanı Katmanı: `backend/db/`

- **`db/database.py`**
  - `engine`, `SessionLocal`, `Base` tanımları.
  - FastAPI dependency: `get_db()` → request boyunca session.

- **`db/models.py`** (SQLAlchemy modelleri)
  - **Multi-tenant temel**: `Project` → cihazlar/cred/session/notification settings project’e bağlı.
  - Ana tablolar:
    - `Project`: tenant/workspace
    - `User`: role + is_superuser + project_id
    - `Device`: ip/mac/hostname/vendor/os_family/is_online + ilişkiler
    - `Service`: port/servis/versiyon (Nmap sonuçları)
    - `SNMPInfo`: sysDescr/uptime/location/contact + interface ilişkisi
    - `NetworkInterface`: arayüzler (ifIndex, MAC, speed, counters)
    - `SNMPCredential`: SNMP v2c/v3 ve ayrıca SSH profilleri (connection_type)
    - `DiscoverySession`: discovery state (status, seed_ip, unknown_devices, current_topology)
    - `Monitor`: HTTP/TCP/ICMP monitör tanımları
    - `NotificationSetting` / `NotificationLog`: bildirim kuralları + gönderim kayıtları
    - `AuditLog`: yönetim aksiyonları (scan/delete vb.)
    - `DeviceLog`: merkezi log tablosu (category, severity, raw, details, cef)
    - `LogAnalysisResult`: AI analiz çıktısı (statistics/analysis/feedback)

> Etki: Frontend ve servisler “çoğunlukla” bu tablolar üzerinden ilerler. Yeni veri alanı eklemek için `models.py` + Alembic migration gerekir.

### 3.4 Alembic Migrasyonları: `backend/alembic/`

- **`alembic/env.py`**: `Base.metadata` ile autogenerate için target metadata.
- **`alembic/versions/*.py`**: şema değişiklikleri.
- **`alembic.ini`**: alembic konfig (default sqlite url).

> Etki: Production Postgres’te şema değişikliği için migrasyonlar kritik. `Base.metadata.create_all()` dev’de işe yarasa da prod’da migrasyon tercih edilir.

### 3.5 Kimlik Doğrulama ve Yetkilendirme: `backend/api/deps.py`

- JWT token `OAuth2PasswordBearer` ile alınır.
- `get_current_user` token decode eder (AuthService), DB’den user çeker.
- Role check:
  - `allow_admin`, `allow_operator`, `allow_viewer`
- Project context:
  - `get_project_context`:
    - Superuser ise `X-Project-Id` header veya `?project_id=` ile scope seçebilir (yoksa global)
    - Normal user ise `user.project_id` zorunlu scope

> Etki: Frontend’in `AuthContext` interceptor’u `X-Project-Id` gönderdiği için, tüm endpoint’ler proje bazlı doğru scope’ta çalışır.

### 3.6 API Katmanı: `backend/api/*_routes.py`

Bu klasör “HTTP sözleşmesi”ni (endpoint + request/response) içerir. İş mantığı çoğunlukla `services/`’a delege edilir.

#### 3.6.1 `api/auth_routes.py`

- `POST /api/v1/auth/token`: login, JWT üretir (token içine `role`, `pid`, `sup` yazar)
- `POST /api/v1/auth/refresh`: sliding session için token yeniler
- `POST /api/v1/auth/register`: admin/superuser kullanıcı ekler
- `GET /api/v1/auth/users/me`: aktif kullanıcı bilgisi
- Superuser project yönetimi:
  - `POST /api/v1/auth/projects`
  - `GET /api/v1/auth/projects`
  - `PUT /api/v1/auth/projects/{id}`
  - `DELETE /api/v1/auth/projects/{id}` (soft delete / toggle)
- Proje kullanıcı listesi:
  - `GET /api/v1/auth/projects/my/users`
- Kullanıcı yönetimi:
  - `DELETE /api/v1/auth/users/{id}`
  - `PUT /api/v1/auth/users/{id}`

#### 3.6.2 `api/network_routes.py`

- `POST /api/v1/network/scan`: subnet taraması (background) → `services/scanner_service.py`
- `GET /api/v1/network/devices`: cihaz listesi (pagination)
- `GET /api/v1/network/devices/{id}`: DB detayı
- `GET /api/v1/network/devices/{id}/details`: SNMP ile canlı detay (health_score dahil)
- `DELETE /api/v1/network/devices/{id}`: cihaz silme + audit log
- `GET /api/v1/network/topology`: normalize edilmiş link listesi (DiscoverySession.current_topology)
- `GET /api/v1/network/topology/subgraph`: root cihaz için 1-hop komşuluk alt topoloji
- `GET /api/v1/network/speedtest`: speed test (threadpool)
- `WS /api/v1/network/ws/traffic`: canlı trafik stream (JWT token query param)

#### 3.6.3 `api/discovery_routes.py`

Discovery “derin topoloji” akışını yönetir:

- `POST /api/v1/discovery/validate`: SNMP/SSH credential test
- `POST /api/v1/discovery/start`: discovery session açar, background task başlatır
- `POST /api/v1/discovery/stop`: session status `paused`
- `POST /api/v1/discovery/resume`: session status `running` + task yeniden başlat
- `GET /api/v1/discovery/status`: polling için session state döner (unknown listesi dahil)
- `POST /api/v1/discovery/resolve`: unknown cihaz için credential ekler, taramayı devam ettirir

Notlar:

- Discovery state DB’de `DiscoverySession` tablosunda tutulur.
- `TopologyCrawler` discovery sırasında `current_topology` ve `unknown_devices` alanlarını sürekli günceller.

#### 3.6.4 `api/settings_routes.py`

SNMP/SSH profillerinin yönetimi:

- `POST /api/v1/settings/`: SNMPCredential ekler (community/auth_key/priv_key şifrelenir)
- `GET /api/v1/settings/`: profil listesi (maskeli değerlerle)
- `DELETE /api/v1/settings/{id}`: profil siler

#### 3.6.5 `api/monitor_routes.py`

Monitör tanımları ve manuel kontrol:

- `POST /api/v1/monitor/devices/{device_id}/monitors`
- `GET /api/v1/monitor/devices/{device_id}/monitors`
- `POST /api/v1/monitor/monitors/{monitor_id}/check`
- `DELETE /api/v1/monitor/monitors/{monitor_id}`

#### 3.6.6 `api/notification_routes.py`

- `POST /api/v1/notifications/settings`
- `GET /api/v1/notifications/settings`
- `PUT /api/v1/notifications/settings/{id}`
- `DELETE /api/v1/notifications/settings/{id}`
- `GET /api/v1/notifications/logs`

> Not: Frontend’de `NotificationSettings.tsx` ayrıca “test” endpoint’i çağırıyor (`POST /api/v1/notifications/{id}/test`), backend’de bu endpoint görünmüyorsa eklenmesi gerekir.

#### 3.6.7 `api/report_routes.py`

- `GET /api/v1/reports/inventory/excel`
- `GET /api/v1/reports/health/excel`

#### 3.6.8 `api/log_routes.py`

Merkezi log sistemi ve AI analizi:

- `GET /api/v1/logs/logs`: device log listesi (filtreli)
- `POST /api/v1/logs/logs`: harici/system içi log ingest (+ gerekirse CEF üret)
- `POST /api/v1/logs/logs/collect/ssh`: cihazdan SSH ile log topla ve DeviceLog yaz
- `POST /api/v1/logs/logs/analyze`: DB loglarını Gemini ile analiz et, sonucu kaydet
- `POST /api/v1/logs/logs/analyze/upload`: dosya yükleyip analiz et, sonucu kaydet
- `GET /api/v1/logs/logs/analysis/latest`: son analiz kaydını döndür

### 3.7 Service Katmanı: `backend/services/`

Bu katman “iş mantığının merkezi”dir.

- **`auth_service.py`**
  - Argon2 password hash/verify
  - JWT create/decode
  - Not: `SECRET_KEY` hardcoded; prod’da ENV’e alınması önerilir.

- **`scanner_service.py`**
  - Nmap ile subnet scan:
    - Önce ping scan → hızlı cihaz keşfi
    - Sonra per-host detay scan → OS/service bilgisi
  - Cihaz tipini `data/device_rules.json` kural motoru + heuristics ile belirler.

- **`snmp_service.py`**
  - PySNMP asyncio ile SNMP GET/WALK
  - v2c + v3 strateji üretimi (auto mod)
  - Discovery modunda timeout/retry daha agresif
  - Cihaz detayları: sysDescr/uptime/interfaces + CPU/RAM + health_score

- **`ssh_service.py`**
  - Paramiko ile SSH login doğrulama
  - `show lldp neighbors detail` / `show cdp neighbors detail` ile neighbor çıkarımı

- **`crawler_service.py`**
  - `TopologyCrawler`: discovery motoru
  - SNMP (LLDP/CDP/ARP) + opsiyonel SSH neighbor keşfi
  - Queue + visited set + unknown device list
  - DiscoverySession state’i DB’ye periyodik yazar

- **`topology_service.py`**
  - `TopologyDiscoverer`: DB’deki `DiscoverySession.current_topology` verisini normalize eder
  - Duplicate linkleri elimine eder
  - `get_subgraph_for_root`: root IP için 1-hop komşuluk döndürür

- **`traffic_service.py`**
  - Scapy sniffing + ARP probing
  - Windows’ta doğru interface seçimi
  - `TrafficMonitor.packet_queue` → WebSocket endpoint tarafından tüketilir

- **`monitor_service.py`**
  - HTTP/TCP/ICMP check’leri
  - Durum değişiminde `NotificationService` tetikleyebilir

- **`notification_service.py`**
  - SMTP email + webhook bildirimleri
  - Gönderimleri `NotificationLog` ile kayıt altına alır

- **`report_service.py`**
  - Pandas + openpyxl ile excel üretimi

- **`speed_service.py`**
  - speedtest-cli üzerinden download/upload/ping

- **`log_service.py`**
  - `create_audit_log`: yönetim aksiyonları için audit
  - `SSHLogService`: SSH olaylarını `DeviceLog` tablosuna SECURITY olarak yazar, CEF üretir

- **`ssh_log_collector.py`**
  - SSH ile “show logging” çıktısı okur
  - Cisco benzeri satırları regex ile parse eder:
    - LOGIN_SUCCESS/FAILED
    - LOGGEDCMD
    - CONFIG_I
    - LOGIN/LOGOUT
  - Sonuçları `SSHLogService` ile DeviceLog’a yazar

- **`siem_service.py`**
  - CEF string üretimi (`SiemNormalizer.to_cef`)

- **`log_analysis_service.py`**
  - DB loglarını veya dosya loglarını parse eder
  - Google Gemini ile analiz eder
  - Sonucu `LogAnalysisResult`’a persist eder

### 3.8 Loglar: `backend/logs/`

Runtime log dosyaları (rotating) burada tutulur. Servis isimleriyle log dosyaları oluşur (`discovery_api.log`, `snmp_service.log`, vb.).

### 3.9 Testler: `backend/tests/`

- **`conftest.py`**: in-memory SQLite + dependency override (`get_db`)
- **`test_auth.py`**: auth akışı testleri (detaya göre değişir)
- **`test_discovery.py`**: discovery start + ssh initial cred senaryosu
- **`test_topology_service.py`**: topology normalize/subgraph vb.
- **`test_simple.py`**: basit smoke test

---

## 4) Frontend Mimarisi (React/Vite)

### 4.1 Giriş Noktaları

- **`frontend/src/main.tsx`**
  - Provider zinciri:
    - `AuthProvider`
    - `ToastProvider`
    - `DiscoveryProvider`

- **`frontend/src/App.tsx`**
  - React Router route haritası
  - Layout guard: `Layout` içinde user yoksa `/login`

### 4.2 Backend Entegrasyonu: `frontend/src/config.ts`

Tüm endpoint URL’leri burada merkezileştirilmiştir:

- `VITE_API_URL` (default `http://localhost:5555`)
- `VITE_WS_URL` (default API’den türetilir)
- `API_ENDPOINTS` objesi:
  - `DEVICES`, `SCAN`, `TOPOLOGY`, `DISCOVERY`, `LOGS`, `MONITORS`, `AUTH`, `NOTIFICATIONS`, `REPORTS`, `TRAFFIC_WS`, vb.

> Etki: Backend URL değişimi bu dosya ve Docker build arg’ları ile yönetilir.

### 4.3 Context’ler (Global State)

- **`context/AuthContext.tsx`**
  - Login/logout, token saklama
  - Axios request interceptor:
    - `Authorization: Bearer <token>`
    - `X-Project-Id`: superuser seçimi veya normal user project_id
  - Token refresh (5 dk) + idle threshold
  - Superuser için projects listesi + project switch

- **`context/DiscoveryContext.tsx`**
  - Discovery console state (isDiscovering, discoveryStatus, unknown list, terminal logs)
  - `GET /discovery/status` polling (2 sn)
  - `startDiscovery`, `stopDiscovery`, `resumeDiscovery`, `validateCredential`, `resolveDevice`

- **`context/ToastContext.tsx`**
  - Global toast sistemi (success/error/warning/info)

### 4.4 UI Yapısı: `components/`

- **`components/Layout.tsx`**
  - Auth guard (user yoksa `/login`)
  - Sidebar + Outlet

- **`components/Sidebar.tsx`**
  - Menü ve proje switcher (superuser)
  - Role bazlı menüler:
    - Superuser: “Projeler”
    - Admin: “Sistem Ayarları”

- **`components/ErrorBoundary.tsx`**
  - React UI crash’lerini yakalar; kullanıcıya yenileme sunar.

- **`components/NotificationSettings.tsx`**
  - Bildirim kuralı oluşturma/silme ve logları görüntüleme

- **`components/topology/*`**
  - `TopologyMap.tsx`: ana topoloji grafiği (ReactFlow) + filtreler + websocket traffic animation
  - `DeviceDetails.tsx`: seçili cihaz sağ paneli + alt topolojiye git + loglara git
  - `DiscoveryPanel.tsx`: discovery “terminal UI” (seed ip + creds + subnet scan)

### 4.5 Sayfalar: `pages/`

- **`pages/Login.tsx`**: login formu → `AuthContext.login` → `/auth/token`
- **`pages/Dashboard.tsx`**
  - `GET /network/devices` ile istatistik çıkarır
  - Excel health report indirir (`/reports/health/excel`)
  - Discovery/scanner aktifse banner gösterir
- **`pages/DeviceList.tsx`**
  - `GET /network/devices`
  - Admin için delete: `DELETE /network/devices/{id}`
  - Excel inventory report: `/reports/inventory/excel`
- **`pages/DeviceDetail.tsx`**
  - `GET /network/devices/{id}/details` (SNMP canlı veriler)
- **`pages/Topology.tsx`**
  - `TopologyMap` ile:
    - `GET /network/devices`
    - `GET /network/topology`
  - Node seçince: `GET /network/devices/{id}/details`
  - Export: PNG/PDF/Pro SVG (client-side)
- **`pages/ConnectedTopology.tsx`**
  - `GET /network/topology/subgraph?device_id=...`
  - root cihaz performance overlay: `GET /network/devices/{id}/details`
- **`pages/Monitor.tsx`**
  - `WS /network/ws/traffic` → canlı trafik ekranı
- **`pages/LogsPage.tsx`**
  - `GET /logs/logs` filtreli liste
  - Topology’den gelindiyse önce `POST /logs/logs/collect/ssh`
  - AI analiz:
    - `POST /logs/logs/analyze`
    - `POST /logs/logs/analyze/upload`
    - `GET /logs/logs/analysis/latest`
- **`pages/Settings.tsx`**
  - Admin: SNMP/SSH profil yönetimi (`/settings`)
  - Bildirim ayarları (`/notifications`)
- **`pages/AdminProjects.tsx`**
  - Superuser: project CRUD + user yönetimi
- **`pages/UserProfile.tsx`**
  - Profil ekranı (şifre değiştirme placeholder)

### 4.6 Tipler ve Yardımcılar

- **`types/`**: API response tipleri (auth/user/log/discovery/network/toast).
- **`utils/deviceHelpers.tsx`**: cihaz tipini türetir + ikon seçer.
- **`utils/topologyExport.ts`**: Pro SVG export (node/edge pozisyonları ile).
- **`utils/formatters.ts`**: uptime/sysDescr formatlama yardımcıları.

---

## 5) Uçtan Uca Akışlar (En Önemli Senaryolar)

### 5.1 Login + Project Context (RBAC + Multi-tenant)

```text
Login.tsx → AuthContext.login()
  → POST /api/v1/auth/token (form-data)
  ← access_token + role + project_id + is_superuser

Sonraki tüm axios istekleri:
  Authorization: Bearer <token>
  X-Project-Id: (superuser seçimi) veya (normal user.project_id)
```

Etki:

- Backend `get_project_context` tüm sorguları project scope’a oturtur.
- Superuser global görünümde `X-Project-Id` göndermeyebilir.

### 5.2 Subnet Tarama (Nmap Scanner)

```text
DiscoveryPanel (Quick Scan) → POST /network/scan {subnet}
  → NetworkScanner.scan_subnet()
     → ping scan (hızlı)
     → detay scan (OS + service)
     → Device + Service tablolarına yaz

Frontend (Dashboard/DeviceList/Topology) periyodik /devices çektiği için sonuçlar UI’a düşer.
```

### 5.3 Discovery / Topoloji Keşfi (SNMP/SSH)

Discovery, “DB’de state tutan” bir state machine olarak çalışır.

**State’ler** (`DiscoverySession.status`):

- `idle` → hiç session yok / boş
- `running` → tarama aktif
- `paused` → kullanıcı durdurdu veya unknown cihaz nedeniyle beklemede
- `finished` → queue bitti ve unknown yok (veya başka bitiş koşulları)
- `error` → task hata
- `cancelled` → yeni tarama başlatırken eskisi iptal

**Akış**:

```text
DiscoveryPanel:
  - seed ip + connectionType girilir
  - validateCredential → POST /discovery/validate
  - success → POST /discovery/start (initial_cred ile)

Backend:
  /discovery/start → DiscoverySession oluşturur
  → background task: run_discovery_task(session_id, seed_ip)
      → TopologyCrawler.start_crawl(seed_ip, db, project_id, session_state)
          - SNMP/SSH ile cihaz erişimi
          - LLDP/CDP/ARP neighbor çıkarımı
          - current_topology + unknown_devices DB’ye yazılır (polling için)

Frontend:
  DiscoveryContext polling → GET /discovery/status (2 sn)
  - unknown cihaz varsa UI “CREDS” moduna geçer
  - resolveDevice → POST /discovery/resolve (credential kaydet)
  - resume → POST /discovery/resume
```

Topoloji görüntüleme:

- `GET /network/topology` → `TopologyDiscoverer.build_topology()`:
  - `DiscoverySession.current_topology` → normalize link listesi
- `GET /network/topology/subgraph` → root cihaz 1-hop alt topoloji

### 5.4 Canlı Trafik (WebSocket)

```text
Backend startup:
  traffic_monitor.start_sniffing_thread(loop, queue)
    → scapy sniff → packet_queue.put_nowait(data)

Backend:
  WS /network/ws/traffic?token=...
    → AuthService.decode_token doğrulama
    → queue.get() → websocket.send_json(data)

Frontend:
  - TopologyMap: edge animasyonu için ws dinler
  - Monitor page: canlı log + grafik üretir
```

### 5.5 Log Merkezi + SSH Log Toplama + AI Analiz

```text
LogsPage:
  GET /logs/logs (filtreli liste)

Topology’den “Logları Gör” ile gelinirse:
  POST /logs/logs/collect/ssh {device_id}
    → SSHLogCollector:
        - SNMPCredential (username + community=password) bul
        - show logging | last N
        - parse (regex)
        - DeviceLog (SECURITY) + CEF üret
  Sonra tekrar GET /logs/logs

AI Analiz:
  POST /logs/logs/analyze (DB logları)
  POST /logs/logs/analyze/upload (dosya)
    → log_analysis_service (Gemini) → LogAnalysisResult kaydı
  GET /logs/logs/analysis/latest → son sonucu getir
```

> Etki: Gemini kullanımı için backend’de `GEMINI_API_KEY` tanımlı olmalıdır.

### 5.6 Bildirimler

```text
Settings (Notifications):
  POST /notifications/settings → NotificationSetting kaydı

Monitor state change veya Discovery finished:
  NotificationService.send_notification(...)
    - settings’e göre email/webhook gönder
    - NotificationLog kaydı oluştur
```

---

## 6) Dağıtım ve Çalıştırma

### 6.1 Development (Docker Compose - SQLite)

- `docker-compose.yml`
  - backend: `5555:5555`, SQLite
  - frontend: `3000:80`

### 6.2 Production (Docker Compose - Postgres + Nginx)

- `docker-compose.prod.yml`
  - `db`: postgres:15
  - `backend`: `DATABASE_URL=postgresql://...`
  - `frontend`: Nginx ile servis; build arg ile Vite env verilir

### 6.3 Dockerfile’lar

- `backend/Dockerfile`
  - nmap + libpcap + gcc kurar (scanner + scapy için)
  - uvicorn ile çalıştırır

- `frontend/Dockerfile`
  - build stage: `npm run build`
  - prod stage: nginx static hosting

### 6.4 Nginx

- `frontend/nginx.conf`
  - SPA fallback: `try_files ... /index.html`
  - `/api` reverse proxy → `backend:5555`
  - bazı security header’lar

### 6.5 Windows Script

- `run_netmapper.bat`
  - backend: uvicorn `0.0.0.0:5555`
  - frontend: `npm run dev` (Vite)

---

## 7) Konfigürasyon (ENV) Referansı

### 7.1 Backend (Örnek)

- `DATABASE_URL` (örn. `sqlite:///./netmapper.db` veya `postgresql://...`)
- `ENV` (development/production)
- `CORS_ORIGINS` (virgülle ayrılmış)
- `ENCRYPTION_KEY` (Fernet key)
- `GEMINI_API_KEY`
- `GEMINI_MODEL`
- `SMTP_SERVER`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- `APP_HOST`, `APP_PORT`

### 7.2 Frontend (Vite)

- `VITE_API_URL` (örn. `http://localhost:5555`)
- `VITE_WS_URL` (örn. `ws://localhost:5555`)

---

## 8) “Bir Dosyayı Değiştirince Nereye Etki Eder?” Kılavuzu

- **`backend/db/models.py` değişirse**
  - DB şeması değişir → Alembic migration gerekir
  - Endpoint response’ları ve frontend tipleri etkilenebilir

- **`backend/api/*_routes.py` değişirse**
  - HTTP sözleşmesi değişir → frontend `API_ENDPOINTS` ve sayfalar etkilenebilir

- **`backend/services/*` değişirse**
  - İş mantığı değişir → çoğunlukla UI aynı kalır ama veri/akış değişir

- **`frontend/src/config.ts` değişirse**
  - Tüm API çağrıları etkilenir (base url, ws url, endpoint path’leri)

- **`frontend/src/context/AuthContext.tsx` değişirse**
  - Header/token davranışı değişir → backend auth + project scope etkilenir

- **`frontend/src/components/topology/*` değişirse**
  - Topoloji ekranı/keşif konsolu davranışı değişir

---

## 9) Bilinen Uyum Noktaları / Dikkat Edilecekler

- **Notification “test” endpoint’i**: Frontend `POST /api/v1/notifications/{id}/test` çağırıyor; backend’de yoksa 404 olur. (Bu istenen bir özellikse backend’e eklenmeli.)
- **`auth_service.py` SECRET_KEY**: production’da ENV’e alınmalı.
- **Sniffing/Scapy**: Docker’da veya yetkisiz ortamlarda sniffing çalışmayabilir; Windows’ta interface seçimi özel.

---

## 10) Hızlı Başlangıç (Geliştirici)

### 10.1 Backend

- `backend/requirements.txt` kur
- `uvicorn main:app --reload --host 127.0.0.1 --port 5555`

### 10.2 Frontend

- `frontend/` içinde `npm install`
- `npm run dev`

### 10.3 Docker

- Dev: `docker-compose up --build`
- Prod: `docker-compose -f docker-compose.prod.yml up -d --build`

---

## 11) Doküman Bakımı (Öneri)

Bu dosya repo mimarisinin “tek kaynak” dokümanıysa:

- Yeni endpoint ekleyince: “3.6 API Katmanı” bölümüne ekleyin.
- Yeni servis ekleyince: “3.7 Service Katmanı” bölümüne ekleyin.
- Yeni sayfa ekleyince: “4.5 Sayfalar” bölümüne ekleyin.
- DB şeması değişince: “3.3 Veritabanı Katmanı” + migrasyon notu ekleyin.


