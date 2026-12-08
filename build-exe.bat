@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================
echo   Discord Bot Studio - Windows .exe Builder
echo ============================================
echo.

echo [1/3] Checking electron-builder...
call npm ls electron-builder >nul 2>&1
if errorlevel 1 (
    echo     electron-builder not found. Installing...
    call npm install --save-dev electron-builder
    if errorlevel 1 (
        echo     Failed to install electron-builder.
        pause
        exit /b 1
    )
) else (
    echo     electron-builder is already installed.
)
echo.

echo [2/3] Building Windows .exe installer (dist\)...
call npm run dist
if errorlevel 1 (
    echo.
    echo     Build failed. See errors above.
    pause
    exit /b 1
)
echo.

echo [3/3] Opening dist\ folder...
if exist "%~dp0dist" (
    start "" "%~dp0dist"
) else (
    echo     dist folder not found.
)
echo.
echo Done! Drag the generated .exe onto your GitHub Release.
pause
endlocal