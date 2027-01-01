@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
set "BRANCH=claude/training-documentation-app-pl65iu"
git branch --show-current | findstr /x /l /c:"%BRANCH%" >nul || (
    echo Bitte zuerst den richtigen Branch auschecken.
    exit /b 1
)
node tools/generate.cjs --check || exit /b 1
git status --short || exit /b 1
git diff --cached --quiet
if errorlevel 2 exit /b 1
if not errorlevel 1 (
    echo Bitte zuerst die gewuenschten Dateien mit git add vormerken.
    exit /b 1
)
git diff --cached --stat || exit /b 1
choice /M "Nur die vorgemerkten Dateien committen und auf GitHub veroeffentlichen"
if not errorlevel 1 exit /b 1
if errorlevel 2 exit /b 1
git commit || exit /b 1
git push origin "HEAD:refs/heads/%BRANCH%" || exit /b 1
echo Erfolgreich gepusht.
