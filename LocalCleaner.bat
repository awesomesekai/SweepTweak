@echo off
rem ================================================================
rem  LocalCleaner v1.1 - веб-интерфейс в браузере
rem  Запускает локальный сервер и открывает браузер по умолчанию.
rem  Для системных папок запустите этот файл от администратора.
rem ================================================================
chcp 65001 >nul
start "" powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0web\server.ps1"
exit /b