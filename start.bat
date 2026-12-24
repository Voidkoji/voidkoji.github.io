@echo off
cd /d "%~dp0"
title Portfolio
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js is not installed yet. It is free.
  echo   A download page will open. Install it with the default options, then double-click start.bat again.
  echo.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)
node server\index.js
pause
