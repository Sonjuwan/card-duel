@echo off
setlocal
set "NODE_USE_ENV_PROXY=1"
cd /d "%~dp0"
call check-node.cmd
if errorlevel 1 exit /b 1
if not "%~1"=="" goto command
echo WAYRUNE approved-card research
echo 1. Start or resume
echo 2. Request a saved stop
echo 3. Show progress and active pool
echo 4. Check the latest research program
echo 5. Recover a stale lock
choice /C 12345 /N
if errorlevel 5 (node apps\cli\research-launch.mjs recover & goto done)
if errorlevel 4 (node apps\cli\research-update.mjs latest "" research-install & goto done)
if errorlevel 3 (node apps\cli\research-launch.mjs status & goto done)
if errorlevel 2 (node apps\cli\research-launch.mjs stop & goto done)
node apps\cli\research-launch.mjs start
goto done
:command
node apps\cli\research-launch.mjs %*
exit /b %errorlevel%
:done
pause
