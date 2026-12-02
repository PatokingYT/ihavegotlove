@echo off
title ihavegotlove Server
cd /d "%~dp0"
echo ============================================
echo   ihavegotlove - Calendario de Adviento
echo   Abriendo en http://localhost:8080
echo ============================================
start "" http://localhost:8080
python server.py
pause
