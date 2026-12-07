@echo off
title To-Do List Kelas - Mode Presentasi
cd /d %~dp0
echo.
echo ============================================
echo   TO-DO LIST KELAS - SEDANG DISIAPKAN
echo ============================================
echo.
echo [1/3] Menyiapkan database demo...
call npm run seed
echo.
echo [2/3] Server dimulai. Membuka browser...
start "" http://localhost:3000/login
echo.
echo [3/3] Aplikasi berjalan di http://localhost:3000
echo       Untuk berhenti: tekan Ctrl+C di jendela ini.
echo.
call npm run dev
pause
