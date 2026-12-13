@echo off
setlocal
cd /d "%~dp0"
node scripts/demo.js
if errorlevel 1 pause
