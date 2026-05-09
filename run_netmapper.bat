@echo off
setlocal

REM NetMapper Pro - Backend + Frontend başlatıcı
REM Bu dosyayı proje kök dizininden (NetMapperPro) çalıştırın.

echo NetMapper Pro servisleri baslatiliyor...

REM Backend API (FastAPI + Uvicorn)
echo Backend baslatiliyor...
start "NetMapper Backend" cmd /K "cd /D %~dp0backend && call .venv\Scripts\activate.bat && python -m uvicorn main:app --host 0.0.0.0 --port 5555"

REM Frontend (Vite + React)
echo Frontend baslatiliyor...
start "NetMapper Frontend" cmd /K "cd /D %~dp0frontend && npm run dev"

echo Backend ve Frontend ayri pencerelerde baslatildi.

endlocal
exit /B 0


