@echo off
set "APP_DIR=%~dp0desktop_app"
start "" "%APP_DIR%\.venv\Scripts\pythonw.exe" "%APP_DIR%\run_admin.pyw"
