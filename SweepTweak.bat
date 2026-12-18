@echo off
if exist "%~dp0SweepTweak.Desktop.exe" (
  start "" "%~dp0SweepTweak.Desktop.exe"
  exit /b
)
if exist "%~dp0desktop\publish\SweepTweak.Desktop.exe" (
  start "" "%~dp0desktop\publish\SweepTweak.Desktop.exe"
  exit /b
)
echo SweepTweak.Desktop.exe not found. Build the desktop app first.
pause
exit /b 1
