@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Режим без железа, команды с клавиатуры.
python robot.py --sim --text
pause
