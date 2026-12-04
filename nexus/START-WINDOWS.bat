@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem Запуск NEXUS AI на этом компьютере. Нужен Python 3.11+ с python.org (галочка "Add python.exe to PATH").
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 nexus.py %*
) else (
  python nexus.py %*
)
if errorlevel 1 (
  echo.
  echo Если написано, что Python не найден: установите его с https://www.python.org/downloads/
  echo и при установке отметьте "Add python.exe to PATH".
)
pause