@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Режим без железа: проверка голоса и команд.
python robot.py --sim
pause
