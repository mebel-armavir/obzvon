@echo off
chcp 65001 >nul
title DELIKSAN ИИ
set "R=%USERPROFILE%\DELIKSAN-proekt"
set "PATH=%PATH%;%USERPROFILE%\.local\bin;C:\Program Files\Git\cmd"
if not exist "%R%\.git" (
  echo Проект не найден. Сначала запустите установщик DELIKSAN-ruki-ustanovka.bat
  pause
  exit /b 1
)
cd /d "%R%"
echo Обновляю проект...
git pull --ff-only -q
copy /y "deliksan\ruki\lichnost.md" "CLAUDE.local.md" >nul
cls
echo ============================================
echo   DELIKSAN ИИ: пишите задачу и жмите Enter
echo   Выход: напишите /exit
echo ============================================
claude --permission-mode acceptEdits --append-system-prompt "Ты DELIKSAN ИИ, собственная нейросеть Дениса. Отвечай по-русски, коротко и просто."
pause
