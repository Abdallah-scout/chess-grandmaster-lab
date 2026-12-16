@echo off
title Chess Grandmaster Lab
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 or newer is needed. Get it from https://nodejs.org and start this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo First start: installing packages...
  call npm install
  if errorlevel 1 goto failed
)
if not exist dist\index.html (
  echo Building the app...
  call npm run build
  if errorlevel 1 goto failed
)
start "" /b cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:4173"
echo Close this window to stop the app.
node server\index.mjs
pause
exit /b 0
:failed
echo Something went wrong. The message above says what.
pause
exit /b 1
