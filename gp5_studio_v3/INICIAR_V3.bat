@echo off
setlocal
chcp 65001 >nul
title V3 - Valeton Companion
cd /d "%~dp0"

set "PY=%~dp0.venv-app\Scripts\python.exe"
set "URL=http://127.0.0.1:8756/"

if not exist "%PY%" (
  echo No se encontro el Python de V3 en:
  echo %PY%
  echo.
  echo Crea el entorno con:
  echo python -m venv .venv-app
  echo .venv-app\Scripts\python.exe -m pip install fastapi "uvicorn[standard]" python-multipart
  pause
  exit /b 1
)

rem Si V3 ya responde en este puerto, no se duplica el servidor.
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:8756/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 goto open

echo Levantando V3 en %URL%
start "V3 Server" /min "%PY%" -m uvicorn app.main:app --host 127.0.0.1 --port 8756
timeout /t 3 /nobreak >nul

:open
if /i "%~1"=="--no-open" (
  echo V3 listo en %URL%
  exit /b 0
)
start "" "%URL%"
exit /b 0
