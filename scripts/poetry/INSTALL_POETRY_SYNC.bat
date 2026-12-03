@echo off
echo This installs daily poetry import, testing, commit, push and SITE PUBLICATION at 08:30.
set /p "POETRY_APPROVAL=Type yes to authorize daily publication of eligible poems: "
if not "%POETRY_APPROVAL%"=="yes" exit /b 1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -PublishApproved
exit /b %errorlevel%
