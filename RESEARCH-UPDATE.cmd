@echo off
setlocal
set "NODE_USE_ENV_PROXY=1"
cd /d "%~dp0"
call check-node.cmd
if errorlevel 1 exit /b 1
rem Local update prototype: inspect first, then explicitly apply the verified package.
node apps\cli\research-update.mjs %*
exit /b %errorlevel%
