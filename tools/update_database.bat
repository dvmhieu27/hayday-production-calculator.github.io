@echo off
rem Hay Day Production Calculator - update the database folder from a Hay Day .xapk / .apk / .apks
rem Use: drag the Hay Day .xapk file onto this file (or: update_database.bat "path\to\file.xapk").
rem It reads the game data out of the file with hayday_fetch.py, then replaces everything in ..\database with it.
setlocal EnableExtensions
title Hay Day Production Calculator - update database

set "TOOLS=%~dp0"
for %%I in ("%TOOLS%..") do set "ROOT=%%~fI"
set "DB=%ROOT%\database"
set "APK=%~1"

if "%APK%"=="" (
  echo.
  echo  Drag the Hay Day .xapk file onto update_database.bat to update the database folder.
  echo.
  pause & exit /b 1
)
if not exist "%APK%" (
  echo  File not found: "%APK%"
  pause & exit /b 1
)
if /i not "%~x1"==".xapk" if /i not "%~x1"==".apk" if /i not "%~x1"==".apks" (
  echo  "%~nx1" is not a .xapk, .apk or .apks file.
  pause & exit /b 1
)

rem ---- Python 3.8+ ----
set "PY="
py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>&1 && set "PY=py -3"
if not defined PY python -c "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>&1 && set "PY=python"
if not defined PY (
  echo  Python 3.8 or newer is needed: https://www.python.org/downloads/
  echo  ^(tick "Add python.exe to PATH" during the installation^)
  pause & exit /b 1
)
rem Zstandard decoder: built into Python 3.14+, otherwise the zstandard package
%PY% -c "import compression.zstd" >nul 2>&1 || %PY% -c "import zstandard" >nul 2>&1 || (
  echo  Installing the zstandard package for Python...
  %PY% -m pip install --user --quiet zstandard
)

rem ---- read the game data into a temporary folder ----
set "WORK=%TEMP%\hayday_data_%RANDOM%%RANDOM%"
echo.
echo  Reading game data from "%~nx1" ...
echo.
%PY% "%TOOLS%hayday_fetch.py" --apk "%APK%" --out "%WORK%"
if errorlevel 1 goto failed
if not exist "%WORK%\fingerprint.json" goto failed
if not exist "%WORK%\csv\data\processing_buildings.csv" goto failed
if not exist "%WORK%\csv\data\languages.csv" goto failed
if not exist "%WORK%\csv\localization\texts.csv" goto failed

rem ---- replace the database folder (only now that the new data is complete) ----
echo.
echo  Replacing "%DB%" ...
if exist "%DB%" rd /s /q "%DB%"
if exist "%DB%" (
  echo  Could not delete "%DB%". Close any program that uses files in it and try again.
  goto cleanup_fail
)
mkdir "%DB%"
xcopy "%WORK%\csv\*" "%DB%\" /E /I /Y /Q >nul
if errorlevel 1 goto copy_failed
copy /y "%WORK%\fingerprint.json" "%DB%\fingerprint.json" >nul
if errorlevel 1 goto copy_failed
rd /s /q "%WORK%" 2>nul

echo.
echo  Done. The database folder now holds the game data of "%~nx1".
echo.
pause
exit /b 0

:copy_failed
echo  Copying the new data into "%DB%" failed.
goto cleanup_fail
:failed
echo.
echo  Reading the game data failed, so the database folder was left as it was.
:cleanup_fail
if defined WORK rd /s /q "%WORK%" 2>nul
echo.
pause
exit /b 1
