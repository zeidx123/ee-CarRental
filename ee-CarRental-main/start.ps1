Write-Host "========================================" -ForegroundColor Cyan
Write-Host "    DEMARRAGE LOCATION DE VOITURES" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Installation des dependances..." -ForegroundColor Yellow
npm run install-all

Write-Host ""
Write-Host "Demarrage du backend et frontend..." -ForegroundColor Green
npm start

Read-Host "Appuyez sur Entree pour fermer"
