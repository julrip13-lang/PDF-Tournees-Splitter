@echo off
setlocal
cd /d "%~dp0"
echo ================================================
echo   PDF Tournees Splitter - Construction Windows
echo ================================================
echo.
echo Cette operation doit etre faite sur un PC Windows
if not exist package.json (
  echo package.json introuvable.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas disponible sur ce PC.
  echo Demandez a votre service informatique de lancer ce fichier.
  pause
  exit /b 1
)
echo Installation des dependances...
npm install
if errorlevel 1 goto error
echo.
echo Construction du fichier EXE...
npm run build
if errorlevel 1 goto error
echo.
echo TERMINE. Le fichier se trouve dans le dossier dist.
pause
exit /b 0
:error
echo.
echo Echec de la construction. Contactez votre service informatique.
pause
exit /b 1
