@echo off
echo ========================================
echo    INICIANDO SERVIDOR DO SITE
echo ========================================
echo.
cd /d "%~dp0"
echo Verificando dependencias...
if not exist "node_modules" (
    echo Instalando dependencias...
    call npm install
)
echo.
echo Iniciando servidor...
echo Acesse: http://localhost:3000
echo.
echo Para parar o servidor, pressione Ctrl+C
echo.
node meu-site/server/server.js
pause

