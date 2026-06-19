@echo off
REM Plainware Hub - also reachable from phones/tablets on YOUR network.
REM Only use this on a network you trust. Change the password below first.
cd /d "%~dp0"
set HUB_PASSWORD=changeme
node server.mjs --lan
pause
