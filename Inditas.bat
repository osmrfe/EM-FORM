@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Emika V0.02 helyi webes prototipus inditasa...
start "Emika helyi webszerver" /min cmd /c "py -m http.server 8766 2>nul || python -m http.server 8766"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8766/index.html"
echo.
echo A rendszer a bongeszoben megnyilt.
echo Leallitas: a hatterben futo Emika helyi webszerver ablakaban Ctrl+C.
pause
