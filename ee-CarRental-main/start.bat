@echo off
echo ========================================
echo    DEMARRAGE LOCATION DE VOITURES
echo ========================================
echo.

echo Installation des dependances...
call npm run install-all

echo.
echo Demarrage du backend et frontend...
call npm start

pause
