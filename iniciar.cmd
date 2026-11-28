@echo off
rem Doble clic para arrancar la aplicacion. Cierra la ventana para apagarla.
cd /d "%~dp0"
echo Cuando aparezca "Aplicacion disponible", abre http://localhost:3001
call npm start
echo.
pause
