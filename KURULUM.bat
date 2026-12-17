@echo off
rem ============================================================================
rem  KLAN SITESI — KURULUM SIHIRBAZI (tek giris noktasi)
rem
rem  Kullanim: Bu dosyaya CIFT TIKLAYIN.
rem  Asil mantik yanindaki "kurulum.ps1" dosyasinda; bu dosya onu calistirir.
rem  Iki dosya da ayni klasorde olmali (klasoru tasidiginizda birlikte gider).
rem ============================================================================
cd /d "%~dp0"

rem Yanindaki PowerShell sihirbazini calistir (UTF-8, Turkce karakter guvenli)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0kurulum.ps1"

exit /b %errorlevel%

