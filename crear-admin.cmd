@echo off
rem Doble clic para crear la cuenta de administrador. MySQL debe estar encendido.
cd /d "%~dp0"
call npm run crear-admin
echo.
pause
