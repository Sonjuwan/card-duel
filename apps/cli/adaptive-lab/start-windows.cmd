@echo off
setlocal
cd /d "%~dp0"
if not exist "node.exe" (
  echo node.exe is missing. Extract the complete ZIP and try again.
  pause
  exit /b 1
)
"node.exe" "apps\cli\adaptive-lab\server.ts" --open
set "wayrune_exit=%ERRORLEVEL%"
if not "%wayrune_exit%"=="0" pause
exit /b %wayrune_exit%
