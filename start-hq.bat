@echo off
title BusinessASSITANT HQ - Dijital Sirket Paneli
echo BusinessASSITANT HQ baslatiliyor...
start "" "http://127.0.0.1:8765"
python "%~dp0dashboard\server.py"
pause
