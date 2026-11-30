@echo off
setlocal
cd /d "%~dp0"

where powershell.exe >nul 2>nul
if errorlevel 1 (
  echo 未检测到 PowerShell，无法启动本地服务。
  echo 你仍可直接打开 dist-standalone\前提-直接打开.html 使用离线版。
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-local.ps1"
if errorlevel 1 (
  echo.
  echo 启动失败，请查看 .runtime\launcher-error.log。
  pause
  exit /b 1
)

endlocal
