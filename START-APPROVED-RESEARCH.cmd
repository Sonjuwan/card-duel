@echo off
setlocal
set "NODE_USE_ENV_PROXY=1"
cd /d "%~dp0"
call check-node.cmd
if errorlevel 1 exit /b 1
if "%~1"=="" (
  node apps\cli\research-launch.mjs ui
  goto done
)
if "%~1"=="ui" (
  node apps\cli\research-launch.mjs ui %2 %3
  goto done
)
node apps\cli\research-launch.mjs %*
exit /b %errorlevel%
:done
exit /b %errorlevel%
