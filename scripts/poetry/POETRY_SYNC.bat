@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0site\scripts\poetry\sync.ps1" -PublishApproved
exit /b %errorlevel%
