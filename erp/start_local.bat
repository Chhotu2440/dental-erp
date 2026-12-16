@echo off
cd /d "%~dp0"
echo Starting Dental Procurement ERP at http://127.0.0.1:8080 ...
start "" http://127.0.0.1:8080
C:\xampp\php\php.exe -S 127.0.0.1:8080
