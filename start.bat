@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Kiosk to Chain - dev server
where npm >nul 2>nul || (echo Node.js not found. Install LTS from https://nodejs.org & pause & exit /b 1)
echo Installing / updating dependencies...
call npm install --no-audit --no-fund
echo Starting game at http://localhost:3000
call npm run dev
pause
