@echo off
if not exist "%~dp0publish\SweepTweak.Desktop.exe" (
  echo SweepTweak.Desktop.exe not found. Build the desktop project first.
  pause
  exit /b 1
)
start "" "%~dp0publish\SweepTweak.Desktop.exe"
