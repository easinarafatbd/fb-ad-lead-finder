@echo off
:: Bot PC: leave Remote Desktop WITHOUT locking this PC, so Chrome and the extension keep collecting.
:: Double-click it instead of pressing X on the Remote Desktop window. It asks for admin once (Yes).

:: 1) Needs admin: ask for it, then start again
net session >nul 2>&1
if %errorlevel% neq 0 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

:: 2) Keep the PC awake while plugged in (no sleep, screen never turns off)
powercfg /change standby-timeout-ac 0
powercfg /change monitor-timeout-ac 0
powercfg /change hibernate-timeout-ac 0

:: 3) Hand this session back to the PC's own screen: Remote Desktop closes, but nothing locks
echo Disconnecting... Chrome keeps running. Connect again any time with Remote Desktop.
powershell -NoProfile -Command "tscon.exe ((Get-Process -Id $PID).SessionId) /dest:console"
if %errorlevel% neq 0 (
  echo.
  echo Could not disconnect this way. Are you connected with Windows Remote Desktop?
  pause
)
