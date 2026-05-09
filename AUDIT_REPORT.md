# NetMapper Pro — Frontend / Backend Uyumsuzluk Raporu

**Tarih:** 13 Mart 2026  
**Sürüm:** v3.6.1  
**Kapsam:** Tüm frontend API çağrıları ve backend endpoint'leri karşılaştırmalı analiz

---

## 1. Frontend'i Olup Backend'i Olmayan

> Frontend bu endpoint'leri çağırıyor ancak backend'de karşılık gelen route tanımlı değil.

| # | Endpoint | HTTP | Frontend Dosya | Detay |
|---|----------|------|----------------|-------|
| 1 | `/api/v1/notifications/{id}/test` | POST | `components/NotificationSettings.tsx:103` | "Test bildirimi gönder" butonu bu endpoint'i çağırıyor. `notification_routes.py`'da `/test` route'u tanımlı değil — çağrı **404 Not Found** döner. |
| 2 | `/api/v1/auth/change-password` | POST | `pages/UserProfile.tsx:29` *(yorumda)* | Şifre değiştirme fonksiyonu frontend'de yoruma alınmış. Backend'de de bu endpoint hiç tanımlanmamış. Her iki tarafta da eksik. |

---

## 2. Backend'i Olup Frontend'i Olmayan

> Backend'de endpoint mevcut ancak frontend hiçbir sayfada bu endpoint'i çağırmıyor.

| # | Endpoint | HTTP | Backend Dosya | Detay |
|---|----------|------|---------------|-------|
| 3 | `/api/v1/network/devices/{device_id}` | GET | `network_routes.py` → `get_device_detail` | Tekil cihaz bilgisi endpoint'i. Frontend yalnızca `/devices/{id}/details` (SNMP canlı veri) kullanıyor; bu temel bilgi endpoint'i hiç çağrılmıyor. |
| 4 | `/api/v1/network/speedtest` | GET | `network_routes.py` → `run_speedtest` | Hız testi endpoint'i. `config.ts`'de `SPEEDTEST` sabiti tanımlı ama hiçbir sayfada çağrılmıyor. |
| 5 | `/api/v1/monitor/devices/{device_id}/monitors` | POST | `monitor_routes.py` → `create_monitor` | Monitör oluşturma. Backend'de tam CRUD mevcut, frontend'de hiç kullanılmıyor. |
| 6 | `/api/v1/monitor/devices/{device_id}/monitors` | GET | `monitor_routes.py` → `get_monitors` | Monitör listeleme. Aynı durum — backend hazır, frontend entegre değil. |
| 7 | `/api/v1/monitor/monitors/{monitor_id}/check` | POST | `monitor_routes.py` → `check_monitor` | Manuel monitör kontrolü. Backend hazır, frontend'de karşılığı yok. |
| 8 | `/api/v1/monitor/monitors/{monitor_id}` | DELETE | `monitor_routes.py` → `delete_monitor` | Monitör silme. Backend hazır, frontend'de karşılığı yok. |
| 9 | `/api/v1/notifications/{setting_id}` | PUT | `notification_routes.py` → `update_setting` | Bildirim ayarı güncelleme. Frontend yalnızca create/delete yapıyor, update hiç çağrılmıyor. |
| 10 | `/api/v1/logs/logs` | POST | `log_routes.py` → `create_device_log` | Manuel log kaydı oluşturma. Frontend yalnızca listeleme ve SSH toplama kullanıyor. |

---

## 3. Frontend'de Tanımlı Ama Kullanılmayan Sabitler

> `frontend/src/config.ts` içinde tanımlı olan ancak hiçbir dosyada çağrılmayan endpoint sabitleri.

| Sabit | Değer | Durum |
|-------|-------|-------|
| `SPEEDTEST` | `/api/v1/network/speedtest` | Hiçbir sayfada çağrılmıyor |
| `MONITORS` | `/api/v1/monitor` | Hiçbir sayfada çağrılmıyor |
| `PROJECTS` | `/api/v1/auth/projects` | Kullanılmıyor — `${API_ENDPOINTS.AUTH}/projects` şeklinde doğrudan birleştiriliyor |
| `USERS` | `/api/v1/auth/users` | Kullanılmıyor — `${API_ENDPOINTS.AUTH}/users/...` şeklinde doğrudan birleştiriliyor |

---

## 4. Eksik Frontend Entegrasyonları

> Backend hazır, frontend'de UI elementi mevcut ama API bağlantısı yapılmamış.

### 4.1 Monitör CRUD Sistemi (Kritik)

- **Durum:** `DeviceDetail.tsx` içinde "Monitörler" tab'ı var ama yalnızca `EmptyState` gösteriyor.
- **"+ Monitör Ekle" butonunun `onClick` fonksiyonu boş:** `() => {}`
- **Backend'de 4 endpoint hazır:** create, list, check, delete
- **Eksik:** Monitör oluşturma formu, listeleme tablosu, kontrol etme ve silme butonları, tüm API çağrıları.

### 4.2 Şifre Değiştirme (Orta)

- **Durum:** `UserProfile.tsx`'de şifre değiştirme fonksiyonu yoruma alınmış (`// await axios.post`).
- **Backend'de endpoint yok:** `/api/v1/auth/change-password` tanımlı değil.
- **Eksik:** Hem backend endpoint'i hem de frontend form/API entegrasyonu.

### 4.3 Hız Testi / Speedtest (Düşük)

- **Durum:** `config.ts`'de `SPEEDTEST` sabiti tanımlı, backend'de `run_speedtest` route mevcut.
- **Eksik:** Frontend'de bu özelliği kullanan herhangi bir sayfa veya bileşen yok.

---

## 5. Küçük Uyumsuzluklar ve Potansiyel Riskler

| # | Konu | Detay |
|---|------|-------|
| 14 | **Health Check endpoint'leri** | `GET /health` ve `GET /health/details` backend'de mevcut. Frontend hiç çağırmıyor — bunlar genellikle altyapı izleme (Prometheus, uptime robot vb.) içindir, ancak Dashboard'da gösterilebilir. |
| 15 | **`PROJECTS` ve `USERS` sabitleri tutarsızlığı** | `config.ts`'de ayrı sabitler tanımlı ama `AdminProjects.tsx` bunları kullanmıyor, bunun yerine `${API_ENDPOINTS.AUTH}/projects` şeklinde doğrudan birleştiriyor. Bu tutarsızlık bakım zorluğuna yol açabilir. |
| 16 | **Notification PUT (güncelleme) eksik** | Backend'de `PUT /api/v1/notifications/{id}` var ama frontend'de bildirim ayarını güncellemek için form/buton yok — yalnızca oluşturma ve silme mevcut. |

---

## 6. Özet

| Kategori | Sayı |
|----------|------|
| Frontend çağırıyor, backend'de yok | **1** (+1 yorumda) |
| Backend endpoint var, frontend kullanmıyor | **8** |
| Frontend sabiti tanımlı ama kullanılmıyor | **4** |
| Eksik entegrasyonlar (UI mevcut, bağlantı yok) | **3** |
| Küçük uyumsuzluklar / riskler | **3** |
| **Toplam tespit** | **19** |

### Öncelik Sıralaması

| Öncelik | Madde | Neden |
|---------|-------|-------|
| 🔴 **Kritik** | #1 — Notification test endpoint (404 hatası) | Kullanıcı butona tıkladığında hata alıyor |
| 🟠 **Yüksek** | #5-8 — Monitor CRUD entegrasyonu | Backend tamamen hazır, frontend boş bırakılmış |
| 🟡 **Orta** | #2, #12 — Şifre değiştirme | Her iki tarafta da eksik |
| 🟡 **Orta** | #9 — Notification update | Backend var, frontend'de düzenleme yok |
| 🔵 **Düşük** | #4, #13 — Speedtest sayfası | Backend var, frontend sayfası yok |
| 🔵 **Düşük** | #3 — Tekil cihaz bilgisi endpoint'i | `/details` zaten kullanılıyor, bu ek endpoint |
| ⚪ **Bilgi** | #10, #14-16 — Health check, config tutarsızlığı | Fonksiyonel sorun yaratmıyor |

---

## 7. Eşleşen Endpoint'ler (Sorunsuz)

Aşağıdaki endpoint'ler frontend ve backend arasında doğru şekilde eşleşiyor:

| Endpoint | Metod | Frontend | Backend |
|----------|-------|----------|---------|
| `/api/v1/network/devices` | GET | ✅ Dashboard, DeviceList, TopologyMap | ✅ `get_devices` |
| `/api/v1/network/devices/{id}/details` | GET | ✅ DeviceDetail, Topology, ConnectedTopology | ✅ `get_device_realtime_details` |
| `/api/v1/network/devices/{id}` | DELETE | ✅ DeviceList | ✅ `delete_device` |
| `/api/v1/network/scan` | POST | ✅ DiscoveryPanel | ✅ `start_scan` |
| `/api/v1/network/topology` | GET | ✅ TopologyMap | ✅ `get_topology` |
| `/api/v1/network/topology/subgraph` | GET | ✅ ConnectedTopology | ✅ `get_topology_subgraph` |
| `/api/v1/network/ws/traffic` | WS | ✅ Monitor, TopologyMap | ✅ `websocket_traffic` |
| `/api/v1/settings/` | GET | ✅ Settings | ✅ `get_credentials` |
| `/api/v1/settings/` | POST | ✅ Settings | ✅ `create_credential` |
| `/api/v1/settings/{id}` | DELETE | ✅ Settings | ✅ `delete_credential` |
| `/api/v1/discovery/status` | GET | ✅ DiscoveryContext | ✅ `get_status` |
| `/api/v1/discovery/start` | POST | ✅ DiscoveryContext | ✅ `start_discovery` |
| `/api/v1/discovery/validate` | POST | ✅ DiscoveryContext | ✅ `validate_credentials` |
| `/api/v1/discovery/resolve` | POST | ✅ DiscoveryContext | ✅ `resolve_unknown` |
| `/api/v1/discovery/stop` | POST | ✅ DiscoveryContext | ✅ `stop_discovery` |
| `/api/v1/discovery/resume` | POST | ✅ DiscoveryContext | ✅ `resume_discovery` |
| `/api/v1/logs/logs` | GET | ✅ LogsPage | ✅ `list_device_logs` |
| `/api/v1/logs/logs/collect/ssh` | POST | ✅ LogsPage | ✅ `collect_ssh_device_logs` |
| `/api/v1/logs/logs/analyze` | POST | ✅ LogsPage | ✅ `analyze_logs_from_db` |
| `/api/v1/logs/logs/analyze/upload` | POST | ✅ LogsPage | ✅ `analyze_logs_from_upload` |
| `/api/v1/logs/logs/analysis/latest` | GET | ✅ LogsPage | ✅ `get_latest_log_analysis` |
| `/api/v1/notifications/` | GET | ✅ NotificationSettings | ✅ `get_settings` |
| `/api/v1/notifications/` | POST | ✅ NotificationSettings | ✅ `create_setting` |
| `/api/v1/notifications/{id}` | DELETE | ✅ NotificationSettings | ✅ `delete_setting` |
| `/api/v1/notifications/logs` | GET | ✅ NotificationSettings | ✅ `get_logs` |
| `/api/v1/reports/health/excel` | GET | ✅ Dashboard | ✅ `download_health_excel` |
| `/api/v1/reports/inventory/excel` | GET | ✅ DeviceList | ✅ `download_inventory_excel` |
| `/api/v1/auth/token` | POST | ✅ AuthContext | ✅ `login_for_access_token` |
| `/api/v1/auth/refresh` | POST | ✅ AuthContext | ✅ `refresh_access_token` |
| `/api/v1/auth/users/me` | GET | ✅ AuthContext | ✅ `read_users_me` |
| `/api/v1/auth/projects` | GET | ✅ AuthContext | ✅ `list_projects` |
| `/api/v1/auth/projects` | POST | ✅ AdminProjects | ✅ `create_project` |
| `/api/v1/auth/projects/{id}` | PUT | ✅ AdminProjects | ✅ `update_project` |
| `/api/v1/auth/projects/{id}` | DELETE | ✅ AdminProjects | ✅ `delete_project` |
| `/api/v1/auth/projects/my/users` | GET | ✅ AdminProjects | ✅ `list_project_users` |
| `/api/v1/auth/register` | POST | ✅ AdminProjects | ✅ `register_user` |
| `/api/v1/auth/users/{id}` | PUT | ✅ AdminProjects | ✅ `update_user` |
| `/api/v1/auth/users/{id}` | DELETE | ✅ AdminProjects | ✅ `delete_user` |

**Sorunsuz eşleşen:** 38 endpoint + 1 WebSocket = **39 bağlantı**
