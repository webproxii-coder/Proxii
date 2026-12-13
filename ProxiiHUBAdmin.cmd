@echo off
setlocal
set "APP_DIR=%~dp0"
start "" /b "%APP_DIR%desktop_app\.venv\Scripts\pythonw.exe" "%APP_DIR%ProxiiHUBAdmin.pyw"
exit /b 0
