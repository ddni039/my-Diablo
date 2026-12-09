@echo off
rem Double-click to extract Diablo IV data (see README.txt)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0extract-d4.ps1" %*
pause
