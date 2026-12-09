@echo off
title HeadStart
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Opening nodejs.org - install the LTS version, then double-click this file again.
  start https://nodejs.org
  pause
  exit /b
)
if not exist node_modules (
  echo Installing HeadStart - the first run takes 1-2 minutes...
  call npm install
)
echo Starting HeadStart at http://localhost:3000 - keep this window open.
call npm run dev
pause
