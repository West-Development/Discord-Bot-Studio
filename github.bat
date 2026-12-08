@echo off
setlocal
cd /d "%~dp0"

echo Aborting any leftover rebase...
git rebase --abort >nul 2>&1
if exist ".git\rebase-merge" rmdir /s /q ".git\rebase-merge"
if exist ".git\rebase-apply" rmdir /s /q ".git\rebase-apply"

echo Checking out main branch...
git checkout -B main

echo Ensuring .gitignore ignores runtime files...
if not exist .gitignore type nul > .gitignore
findstr /x /c:"Projects/" .gitignore >nul 2>&1 || echo Projects/>>.gitignore
findstr /x /c:"dist/" .gitignore >nul 2>&1 || echo dist/>>.gitignore
findstr /x /c:"node_modules/" .gitignore >nul 2>&1 || echo node_modules/>>.gitignore
findstr /x /c:"Base/node_modules/" .gitignore >nul 2>&1 || echo Base/node_modules/>>.gitignore
findstr /x /c:"app-settings.json" .gitignore >nul 2>&1 || echo app-settings.json>>.gitignore
findstr /x /c:"electron/app-settings.json" .gitignore >nul 2>&1 || echo electron/app-settings.json>>.gitignore
findstr /x /c:"electron/library/owned/" .gitignore >nul 2>&1 || echo electron/library/owned/>>.gitignore
findstr /x /c:"verify.js" .gitignore >nul 2>&1 || echo verify.js>>.gitignore

echo Untracking local runtime files...
git rm -f --cached app-settings.json >nul 2>&1
git rm -f --cached electron/app-settings.json >nul 2>&1
git rm -rf --cached electron/library/owned >nul 2>&1
git rm -f --cached verify.js >nul 2>&1

set "MSG="
set /p "MSG=Enter commit message (press Enter for default): "
if "%MSG%"=="" set "MSG=Updated Discord Bot Studio source code"

echo.
echo Staging all changes...
git add -A

echo Committing with message: "%MSG%"...
git commit -m "%MSG%"

echo Pushing to origin/main...
git push -u origin main --force

pause
endlocal