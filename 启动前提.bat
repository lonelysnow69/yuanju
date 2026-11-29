@echo off
setlocal
cd /d "%~dp0"
where pnpm >nul 2>nul
if errorlevel 1 (
  echo 未检测到 pnpm。你可以直接双击 dist-standalone\前提-直接打开.html 使用离线版。
  pause
  exit /b 1
)
start "前提 Demo" cmd /k "cd /d ""%~dp0"" && pnpm start"
timeout /t 2 /nobreak >nul
start "" "http://localhost:4173/"
endlocal
