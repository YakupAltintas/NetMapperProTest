# NetMapper Pro — Detaylı Kullanım Kılavuzu (Arayüz Öncelikli)

Bu kılavuz, hem günlük kullanıcılar hem de operasyon ekipleri için hazırlandı.  
Anlatımın odağında teknik kod detayları değil, **web arayüzünde nerede hangi işlemin nasıl yapılacağı** var.

Amaç, uygulamayı daha rahat öğrenmenizi ve adımları takip ederken “neden bunu yapıyorum?” sorusuna da yanıt bulmanızı sağlamak.

---

## 0) Sistem gereksinimleri, kurulum ve ortam dosyaları

Bu bölüm, projeyi **ilk kez** ayağa kaldırırken ihtiyaç duyulan yazılımları, oluşturulacak dosyaları ve `.env` yapılandırmasını özetler.

### 0.1 Gerekli yazılımlar

- **Python** 3.10 veya üzeri (backend)
- **Node.js** 18 veya üzeri ve **npm** (frontend)
- **Git** (kaynak kodu klonlamak için)
- **Nmap** — isteğe bağlı; gerçek ağ keşfi/tarama için işletim sisteminize göre kurun

Windows’ta Python ve Node kurulumundan sonra terminalde `python --version` ve `node --version` ile doğrulayın.

### 0.2 Sanal ortam ve paketler (manuel geliştirme)

**Backend**

```bash
cd backend
python -m venv .venv
```

- Windows: `.venv\Scripts\activate`
- Linux / macOS: `source .venv/bin/activate`

```bash
pip install -r requirements.txt
```

**Frontend**

```bash
cd frontend
npm install
```

Oluşan `backend/.venv` ve `frontend/node_modules` klasörleri `run_netmapper.bat` ve günlük geliştirme için gereklidir (git’e eklenmez).

### 0.3 Oluşturmanız gereken dosyalar: `.env`

`backend/.env` ve `frontend/.env` (veya `frontend/.env.local`) dosyalarını kendiniz oluşturun; aşağıdaki şablonları doğrudan bu dosyalara yapıştırabilirsiniz. Gerçek şifreleri ve üretim değerlerini **asla** depoya commit etmeyin.

**Önemli:** `pydantic-settings` `.env` dosyasını **uvicorn’un çalıştırıldığı çalışma dizinine** göre arar. Backend’i `backend` klasöründen çalıştırın.

#### Backend — `backend/.env` (doğrudan kullanılabilir şablon)

Aşağıdaki bloğu `backend/.env` dosyasına yapıştırıp yorum satırlarını (`#`) kaldırarak veya değerleri düzenleyerek kullanabilirsiniz. Zorunlu olanlar pratikte `ENV` ve `DATABASE_URL` satırlarıdır; diğerleri ihtiyaca göre.

```env
# Ortam
ENV=development

# Veritabanı (SQLite — dosya genelde backend/netmapper.db)
DATABASE_URL=sqlite:///./netmapper.db
# PostgreSQL örneği:
# DATABASE_URL=postgresql://kullanici:sifre@localhost:5432/netmapper_db

# CORS — tanımsızsa geliştirme için localhost:5173, 5174, 3000 vb. izinli
# CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

# Production'da sabit Fernet anahtarı şart; üret: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
# ENCRYPTION_KEY=

# Loglar — AI analizi (yoksa sadece bu özellik çalışmaz)
# GEMINI_API_KEY=
# GEMINI_MODEL=gemini-2.5-flash

# E-posta bildirimleri
# SMTP_SERVER=smtp.gmail.com
# SMTP_PORT=587
# SMTP_USER=
# SMTP_PASS=
# EMAIL_FROM=noreply@ornek.com

# uvicorn adresi (main.py — isteğe bağlı)
# APP_HOST=0.0.0.0
# APP_PORT=5555
```

#### Frontend — `frontend/.env` veya `frontend/.env.local`

```env
VITE_API_URL=http://localhost:5555
# WebSocket ayrı gerekiyorsa (yoksa VITE_API_URL'den türetilir):
# VITE_WS_URL=ws://localhost:5555
```

Vite yalnızca `VITE_` ile başlayan değişkenleri derlemeye alır. **`.env` değiştirdikten sonra** `npm run dev` sürecini yeniden başlatın.

### 0.4 Veritabanı dosyası

- **SQLite:** `DATABASE_URL` varsayılan kaldığında veritabanı dosyası genelde `backend/netmapper.db` yolunda oluşturulur (ilk API başlatmasında tablolar `create_all` ile kurulur).  
- **PostgreSQL:** Önce sunucuda veritabanı ve kullanıcı hazırlayın; `DATABASE_URL`’i buna göre ayarlayın. Docker ile örnek: kök dizindeki `docker-compose.prod.yml`.

### 0.5 Docker ile çalıştırma

Tek komutla denemek için kök dizinde:

```bash
docker-compose up --build
```

- Frontend genelde `http://localhost:3000`, API `http://localhost:5555` (compose dosyasındaki port eşlemelerine bakın).  
- Ortam değişkenleri çoğunlukla `docker-compose.yml` / `docker-compose.prod.yml` içindedir; üretimde şifreleri ve `CORS_ORIGINS` değerlerini mutlaka gözden geçirin.

Ayrıntılı adresler ve production adımları için `README.md` içindeki **Kurulum ve Çalıştırma** bölümünü kullanın.

### 0.6 Güvenlik notları (kısa)

- Üretimde `ENCRYPTION_KEY` sabit ve gizli tutulmalıdır.  
- JWT için kodda varsayılan bir `SECRET_KEY` kullanımı vardır; canlı ortamda uygulama kaynak kodunda bu anahtarın güçlendirilmesi / ortam değişkenine taşınması önerilir (geliştirme kılavuzu kapsamı dışında teknik borç olabilir).  
- `GEMINI_API_KEY` ve SMTP şifreleri yalnızca sunucu tarafında `.env` içinde bulunmalıdır.

### 0.7 İlk kullanıcı

Uygulama arayüzünde kayıt (`register`) açıksa ilk kullanıcıyı giriş ekranı üzerinden oluşturabilirsiniz. Sonrasında **Kurumlar** ve rol yönetimi ile organizasyon yapısını tamamlayın.

---

## 1) Uygulamayı Başlatma

## 1.1 `run_netmapper.bat` ile başlatma (önerilen)

Proje kök dizinindeki `run_netmapper.bat` dosyası, backend ve frontend’i iki ayrı pencerede başlatır.

Çalıştırma adımı:

1. Proje klasörüne gidin (`NetMapperPro`).
2. `run_netmapper.bat` dosyasını çift tıklayın.
3. Açılan pencerelerde biri backend, diğeri frontend olarak çalışacaktır.

### Bu dosyanın doğru çalışması için

- Backend sanal ortamı mevcut olmalı: `backend\.venv`
- Frontend bağımlılıkları kurulmuş olmalı: `frontend\node_modules`

Eğer ilk kez kuruyorsanız:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

```bash
cd frontend
npm install
```

## 1.2 Manuel başlatma (alternatif)

Tercih ederseniz ayrı ayrı da çalıştırabilirsiniz:

1. **Backend:** `backend` dizinine gidin, sanal ortamı etkinleştirin, ardından:
   - `python -m uvicorn main:app --host 0.0.0.0 --port 5555`  
   Böylece `backend/.env` ve SQLite dosya yolu doğru dizine göre çözülür.

2. **Frontend:** `frontend` dizininde:
   - `npm run dev`  
   Tarayıcıda gösterilen adres (çoğunlukla `http://localhost:5173`) ile açın.

Frontend’in bağlandığı API adresi `frontend/.env` içindeki `VITE_API_URL` ile aynı olmalıdır (varsayılan: `http://localhost:5555`).

---

## 2) Giriş ve İlk Adımlar

1. Tarayıcıda frontend adresini açın (`http://localhost:5173` veya terminalde verilen adres).
2. Giriş ekranından kullanıcı adı/şifre ile oturum açın.
3. İlk girişten sonra `Profilim` ekranından şifreyi güncellemek güvenlik açısından iyi bir adımdır.

### İlk kullanımda önerilen sıra

1. `Kurumlar` ile hiyerarşiyi oluşturun
2. `Ayarlar` ile SNMP/SSH profillerini tanımlayın
3. `Topoloji` ile discovery başlatın
4. `Cihaz Listesi`nden sonuçları doğrulayın
5. Gerekli cihazlar için `Monitor` ve `Loglar` süreçlerini devreye alın

---

## 3) Arayüz Haritası

Sol menüdeki ana bölümler:

- `Dashboard`
- `Topoloji`
- `Cihaz Listesi`
- `Loglar`
- `Canlı İzleme / Monitor`
- `Simülasyon`
- `Ayarlar`
- `Kurumlar` (superuser)
- `Profilim`

Her kullanıcının göreceği menüler, rolüne göre biraz değişebilir.

---

## 4) Kurumlar Sayfası (`/admin/organizations`)

Bu sayfayı, sistemin “yönetim merkezi” gibi düşünebilirsiniz.  
Kurum, alan (site), segment ve kullanıcı yönetimini tek yerden yürütürsünüz.

## 4.1 Kurum oluşturma

1. `Yeni Kurum` butonuna tıklayın.
2. Formda kurum adı, tipi, iletişim ve açıklama bilgilerini girin.
3. `Oluştur` ile kaydedin.

> Tavsiye: Kurum adını kısa ve ayırt edilebilir seçmek, ileride çok kurumlu kullanımda işleri kolaylaştırır.

## 4.2 Kurum düzenleme ve aktif/pasif

- Kurum kartındaki düzenleme ikonuyla bilgileri güncelleyebilirsiniz.
- Aktif/pasif butonuyla kurumu devre dışı bırakabilir veya tekrar aktif edebilirsiniz.

Bu yöntem, kayıtları tamamen silmeden yönetmenizi sağlar.

## 4.3 Kullanıcı yönetimi

Kurum kartındaki kullanıcı ikonundan ilgili kurumun kullanıcı panelini açabilirsiniz.

Yapabilecekleriniz:

- Yeni kullanıcı ekleme
- Rol güncelleme
- Şifre güncelleme
- Kullanıcı silme

## 4.4 Alan (Site) ve Segment yönetimi

`Alan & Segment Yönetimi` panelinde:

1. Önce alan ekleyin (ör. merkez bina, şube, kampüs).
2. Sonra bu alana segment ekleyin (CIDR, VLAN, gateway).

### Neden önemli?

Topoloji keşfinde kapsam seçimi (`Kurum / Alan / Segment`) bu tanımlara göre çalışır.

---

## 5) Ayarlar Sayfası (`/settings`)

Bu sayfada cihazlara erişmek için gereken kimlik bilgilerini tanımlarsınız.

## 5.1 SNMP

- SNMP v2 veya v3 profilleri tanımlanabilir.
- v3 kullanıyorsanız auth/priv alanlarını dikkatle doldurun.

## 5.2 SSH

- SSH kullanıcı adı/şifre bilgilerini kaydedebilirsiniz.

### Pratik öneri

- Farklı cihaz tipleri için birden fazla profil hazırlamak, discovery sırasında işinizi kolaylaştırır.
- Üretim ortamında varsayılan `public` community’den kaçınmanız önerilir.

---

## 6) Topoloji Sayfası (`/topology`)

Burası keşif ve harita yönetiminin ana ekranıdır.

## 6.1 Discovery paneli

Panel içinde genelde şunları görürsünüz:

- Seed IP / bağlantı tipi
- Credential doğrulama adımları
- Kapsam seçimi (`Kurum / Alan / Segment`)
- Unknown device listesi
- Tarama log terminali

## 6.2 Quick Scan

1. Quick Scan alanına IP veya subnet girin.
2. `TARA` ile başlatın.
3. Sonuçların envantere düştüğünü `Cihaz Listesi`nden kontrol edin.

## 6.3 Derin Discovery (SNMP/SSH)

1. Seed IP girin.
2. Bağlantı tipini seçin.
3. Gerekirse credential doğrulaması yapın.
4. Taramayı başlatın.

Tarama sırasında sistem komşuluk ilişkilerini (LLDP/CDP gibi) kullanarak haritayı genişletir.

## 6.4 Kapsam seçimi (Organization/Site/Segment)

- `Kurum`: daha geniş kapsam
- `Alan`: belirli bir site odaklı tarama
- `Segment`: CIDR bazlı hedefli tarama

Segment seçimi, özellikle büyük ağlarda daha kontrollü ilerleme sağlar.

## 6.5 Unknown cihaz çözümü

Unknown listeden cihazı seçip credential girerek keşfi aynı oturumda devam ettirebilirsiniz.

---

## 7) Cihaz Listesi (`/devices`)

Bu ekran envanteri yönetmek için en çok kullanılan sayfalardan biridir.

Burada:

- Arama
- Filtreleme
- Sıralama
- Sayfalama

için hazır araçlar bulunur.  
Bir satıra tıklayarak cihaz detay ekranına geçebilirsiniz.

---

## 8) Cihaz Detay (`/devices/:id`)

Cihazın teknik durumu bu ekranda toplanır:

- Temel cihaz bilgileri
- CPU/RAM/Uptime
- SNMP/arayüz detayları
- Health score

Ayrıca bu ekrandan monitör oluşturma ve log akışına geçiş gibi işlemleri de başlatabilirsiniz.

---

## 9) Monitor Sayfası (`/monitor`)

Servis erişilebilirliğini daha yakından izlemek için kullanılır.

Desteklenen kontrol tipleri:

- HTTP/HTTPS
- TCP port
- ICMP

Örnek kullanım:

1. Cihazı seçin.
2. Uygun monitor tipini ekleyin.
3. `Check` ile anlık doğrulayın.
4. Sonuçları düzenli olarak takip edin.

---

## 10) Loglar Sayfası (`/logs`)

## 10.1 Log görüntüleme

- Cihaz loglarını listeleyip inceleyebilirsiniz.

## 10.2 SSH ile log toplama

- Cihazdan log çekmeyi arayüzden tetikleyebilirsiniz.

## 10.3 AI analiz

- Toplanan/yüklenen loglar için analiz alabilirsiniz.
- Sonuçlar genelde özet, bulgu ve öneri şeklinde görünür.

> Bu özellik için ilgili AI anahtarı backend tarafında tanımlı olmalıdır.

---

## 11) Dashboard (`/`)

Dashboard’u “hızlı durum ekranı” gibi kullanabilirsiniz:

- Toplam cihazlar
- Online/offline dağılım
- Genel sağlık göstergeleri
- Modüllere hızlı yönlendirme

Günlük operasyona başlarken kısa bir kontrol için oldukça uygundur.

---

## 12) Simülasyon Laboratuvarı (`/simulation`)

Gerçek ağa dokunmadan senaryo test etmek için tasarlanmıştır.

## 12.1 Ağ oluşturma

- `Yeni Ağ` ile boş çalışma alanı açabilirsiniz.
- İsterseniz hazır şablonlardan başlayabilirsiniz.

## 12.2 Cihaz ve bağlantı

- Cihaz preset’lerini sürükleyip bırakın.
- Cihazlar arasında bağlantılar kurun.

## 12.3 Tarama ve trafik senaryoları

- Tarama modları: Quick, Full Port, OS Detection, Vulnerability, Stealth SYN
- Trafik profilleri: Office, Database, IoT, DDoS, Web-heavy vb.

## 12.4 ACL / VLAN / Grup yönetimi

- ACL kuralları tanımlayabilir
- VLAN oluşturabilir
- Cihazları gruplandırabilirsiniz

## 12.5 Kayıt davranışı

- Simülasyon verileri backend’e kaydedilir.
- Gerektiğinde fallback mekanizması ile veri korunur.

---

## 13) Roller ve Yetki Yaklaşımı

- **Viewer:** izleme ve okuma odaklı
- **Operator:** tarama/monitor/log operasyonları
- **Admin:** kurum içi yönetim işlemleri
- **Superuser:** kurum ve kullanıcı üst yönetimi

---

## 14) Günlük Operasyon İçin Öneri

Düzenli kullanımda şu sırayı izlemek pratik olur:

1. `Dashboard` ile genel durumu hızlıca kontrol edin.
2. `Topoloji` ekranında aktif keşif ve unknown listesine bakın.
3. `Cihaz Listesi`nden yeni/çevrimdışı cihazları gözden geçirin.
4. `Monitor` ile kritik servisleri doğrulayın.
5. `Loglar` ile alarm veya anomali incelemesi yapın.

---

## 15) Sık Karşılaşılan Durumlar

## 15.1 Keşif başlamıyorsa

- Aktif kurum/kapsam seçimi doğru mu?
- Credential doğrulaması başarılı mı?
- Seed IP formatı doğru mu?

## 15.2 Cihaz listede görünmüyorsa

- Filtrelerin açık kalmadığını kontrol edin.
- Sayfayı yenileyin ve tekrar arama yapın.

## 15.3 Simülasyon kaydetme hatası

- Sayfayı yenileyip tekrar deneyin.
- Ağ adını güncelleyip kaydetmeyi tekrar tetikleyin.

---

## 16) Kısa Teknik Not (Referans)

Bu bölüm sadece temel referans içindir:

- Backend: FastAPI
- Frontend: React + Vite
- DB: SQLite / PostgreSQL
- API prefix: `/api/v1`
- Health endpoint: `/health`, `/health/details`
- Ortam dosyaları: `backend/.env`, `frontend/.env` — örnek içerik bu kılavuzun bölüm 0.3’ünde

---

## 17) Son Not

Bu kılavuz, arayüz kullanımını kolaylaştırmak için yaşayan bir doküman olarak düşünülmelidir.  
Uygulama geliştikçe adımları güncelleyerek ekibin güncel akışla çalışmasını sağlayabilirsiniz.

