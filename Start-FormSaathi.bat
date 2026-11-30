@echo off
title FormSaathi Server (Port 3000)
cd /d "%~dp0"
echo Starting FormSaathi on http://localhost:3000 ...
echo Keep this window open while using FormSaathi or the Chrome Extension.
echo.
if not exist ".next" (
  echo Building FormSaathi first...
  call npm.cmd run build
)
start "" http://localhost:3000
call npm.cmd run start
pause
