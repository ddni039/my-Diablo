@echo off
rem Double-click to extract Diablo IV data (see README.txt)
rem Re-launch inside "cmd /k" so the window never closes by itself, even on errors
if /i not "%~1"=="--stay" (
  start "D4 data extract" cmd /k ""%~f0" --stay"
  exit /b
)
if not exist "%~dp0extract-d4.ps1" (
  echo [ERROR] extract-d4.ps1 not found next to run.bat.
  echo Unzip the whole folder first, then double-click run.bat inside it.
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0extract-d4.ps1"
echo.
echo Finished. You can close this window.
