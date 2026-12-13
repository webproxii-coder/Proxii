$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not (Test-Path '.venv')) {
    & 'C:\Users\olive\AppData\Local\Programs\Python\Python312\python.exe' -m venv .venv
}

& '.\.venv\Scripts\python.exe' -m pip install --upgrade pip
& '.\.venv\Scripts\python.exe' -m pip install -r requirements.txt
Start-Process -FilePath '.\.venv\Scripts\pythonw.exe' -ArgumentList 'run_admin.pyw'
