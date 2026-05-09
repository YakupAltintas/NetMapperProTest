# NetMapper Pro — Kısa Kullanım Kılavuzu (Arayüz Odaklı)

Bu doküman, NetMapper Pro’yu mümkün olduğunca hızlı ve rahat bir şekilde kullanmaya başlamanız için hazırlandı.  
Amaç, teknik ayrıntılar yerine **arayüzde nereden ne yapılacağını** pratik bir akışla anlatmak.

---

## 0) Kurulum: ne yüklenir, hangi dosyalar oluşturulur?

### Bilgisayarda olması gerekenler

- **Python 3.10+** (backend)
- **Node.js 18+** ve **npm** (frontend)
- İsteğe bağlı: gerçek ağ taraması için **Nmap** (kurulum işletim sistemine göre değişir)

### İlk sefer: paket kurulumu

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
```

```bash
cd frontend
npm install
```

### `.env` dosyaları (önerilir)

`backend` klasöründe `backend/.env`, `frontend` klasöründe `frontend/.env` (veya `.env.local`) dosyalarını oluşturun; içeriklerini aşağıdaki örneklerden kopyalayabilir veya düzenleyebilirsiniz. Tam şablon için [Detaylı kılavuz](KULLANIM_KILAVUZU_DETAYLI.md) bölüm 0.3’e bakın.

`.env` dosyalarını git’e eklemeyin.

**Dosya hiç yoksa** aşağıdaki içerik yeterli geliştirme ortamı için genelde yeterlidir; ihtiyaç oldukça satırları açıp doldurun.

`backend/.env` — minimal örnek:

```env
ENV=development
DATABASE_URL=sqlite:///./netmapper.db
```

İsteğe bağlı olarak aynı dosyaya ekleyebilirsiniz (başındaki `#` işaretini kaldırıp değer yazın):

```env
# CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
# ENCRYPTION_KEY=üretilen-fernet-anahtarı-buraya
# GEMINI_API_KEY=google-ai-api-anahtarı
# GEMINI_MODEL=gemini-2.5-flash
# SMTP_SERVER=smtp.gmail.com
# SMTP_PORT=587
# SMTP_USER=
# SMTP_PASS=
# EMAIL_FROM=noreply@ornek.com
```

`ENCRYPTION_KEY` üretmek için: `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`

`frontend/.env` — minimal örnek:

```env
VITE_API_URL=http://localhost:5555
```

API başka adresteyse bu satırı değiştirin. WebSocket ayrı adres gerektiriyorsa:

```env
# VITE_WS_URL=ws://localhost:5555
```

**Notlar:** `.env` olmadan da çalışır (backend varsayılan SQLite + geliştirme CORS; frontend varsayılan `http://localhost:5555`). Production’da `CORS_ORIGINS` ile `VITE_API_URL` aynı senaryoya göre uyumlu olmalıdır. `GEMINI_API_KEY` yoksa Loglar’daki AI analizi çalışmaz. SQLite ile `netmapper.db` genelde `backend` klasöründe oluşur.

### Docker ile çalıştırma (alternatif)

Ayrıntılı komutlar için kök dizindeki `README.md` bölümü **Kurulum ve Çalıştırma** ve `docker-compose.yml` / `docker-compose.prod.yml` dosyalarına bakın. Docker kullanıyorsanız ortam değişkenleri çoğunlukla `compose` dosyasında tanımlıdır; yine de özel ayar için `backend/.env` kullanılabilir.

---

## 1) Uygulamayı Başlatma

## 1.1 En kolay yöntem (Windows) — `run_netmapper.bat`

Proje kök dizininde bulunan `run_netmapper.bat` dosyasını çalıştırabilirsiniz.  
Bu dosya iki ayrı terminal açar:

- Backend (`uvicorn`, port `5555`)
- Frontend (`vite`)

### Önemli ön koşullar

- Backend için sanal ortam klasörü mevcut olmalı: `backend\.venv`
- Frontend bağımlılıkları kurulmuş olmalı: `frontend\node_modules`

Eğer ilk kurulumsa önce:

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

Sonrasında `run_netmapper.bat` ile tek adımda başlatabilirsiniz.

## 1.2 Manuel başlatma (alternatif)

- **Backend:** `backend` klasörüne geçin (`.env` ve SQLite yolu buraya göredir), sanal ortamı açın, sonra:
  - `python -m uvicorn main:app --host 0.0.0.0 --port 5555`
- **Frontend:** `frontend` klasöründe `npm run dev`

### İlk kullanıcı

Giriş ekranından **kayıt** ile ilk kullanıcı oluşturulabilir (ortamınızda kayıt açıksa). Kurumlar ve keşif için uygun rol atamalarını yönetici hesabından yapın.

---

## 2) Giriş

1. Tarayıcıdan frontend adresini açın (`http://localhost:5173` veya terminalde yazan adres).
2. Kullanıcı adı/şifre ile giriş yapın.
3. İlk girişten sonra `Profilim` sayfasından şifre güncellemek iyi bir başlangıç olur.

---

## 3) Sol Menüde Neler Var?

- `Dashboard`: genel durumun kısa özeti
- `Topoloji`: keşif ve ağ haritası
- `Cihaz Listesi`: envanter tablosu
- `Loglar`: log görüntüleme ve analiz
- `Canlı İzleme / Monitor`: servis kontrolü
- `Simülasyon`: test/lab ortamı
- `Ayarlar`: credential ve sistem ayarları
- `Kurumlar` (superuser): kurum/alan/segment ve kullanıcı yönetimi

---

## 4) İlk Kurulumda Önerilen Akış

Bu sıra, yeni bir ortamı en az sorunla devreye almak için önerilir:

1. `Kurumlar` ekranından kurum yapısını oluşturun.
2. `Ayarlar` ekranından SNMP/SSH profillerini tanımlayın.
3. `Topoloji` ekranından keşif başlatın.
4. Sonuçları `Cihaz Listesi`nde doğrulayın.
5. Gerekli cihazlarda `Monitor` tanımlayın.
6. İhtiyaç varsa `Loglar` ve `Simülasyon` modüllerini kullanın.

---

## 5) Kurum / Alan / Segment Nasıl Eklenir?

Sayfa: `Kurumlar` (`/admin/organizations`)

1. `Yeni Kurum` ile kurum oluşturun.
2. İlgili kurum kartında `Alan & Segment Yönetimi`ni açın.
3. Önce bir alan (site), ardından segment (CIDR/VLAN) ekleyin.

Bu yapı keşif ekranında kapsam seçimi için kullanılacağı için, başlangıçta düzgün tanımlamak işinizi kolaylaştırır.

---

## 6) Keşfi Nereden Başlatacağım?

Sayfa: `Topoloji` (`/topology`)

Discovery panelinde:

1. Kapsamı seçin: `Kurum`, `Alan`, `Segment`
2. Seed IP girin (veya segment CIDR kullanın)
3. Gerekirse kimlik doğrulama yapın
4. Taramayı başlatın

Unknown cihaz çıktığında aynı panel üzerinden credential girerek keşfi devam ettirebilirsiniz.

---

## 7) Günlük Kullanımda Hangi Sayfaya Ne İçin Gidilir?

- `Dashboard`: hızlı durum kontrolü
- `Topoloji`: keşif, harita ve aktif tarama takibi
- `Cihaz Listesi`: arama/filtreleme/sıralama
- `Cihaz Detayı`: CPU, RAM, uptime, arayüz bilgileri
- `Monitor`: HTTP/TCP/ICMP servis kontrolü
- `Loglar`: log toplama ve AI analiz
- `Simülasyon`: deneme/test senaryoları

---

## 8) Kısa Sorun Giderme

- Tarama başlamıyorsa: aktif kurum/kapsam seçimi ve credential kontrolü yapın.
- Cihaz listede görünmüyorsa: filtreleri temizleyip sayfayı yenileyin.
- Simülasyonda kayıt hatası görürseniz: sayfayı yenileyip tekrar deneyin (sistem otomatik toparlama içerir).

---

## 9) Tek Satır Özet

En pratik başlangıç yolu:

`run_netmapper.bat` → `Kurumlar` → `Ayarlar` → `Topoloji` → `Cihaz Listesi` → `Monitor/Loglar`

