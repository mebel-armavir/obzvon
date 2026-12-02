@echo off
chcp 65001 >nul
title DELIKSAN ИИ: установка рук
echo ============================================
echo   DELIKSAN ИИ: установка «рук»
echo   (сам правит файлы, проверяет и публикует)
echo ============================================
echo.
set "R=%USERPROFILE%\DELIKSAN-proekt"
set "PATH=%PATH%;%USERPROFILE%\.local\bin;C:\Program Files\Git\cmd"

echo [1/4] Git (нужен, чтобы сохранять и публиковать сайт)...
where git >nul 2>nul
if errorlevel 1 (
  winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
  where git >nul 2>nul
  if errorlevel 1 (
    echo Не получилось поставить Git автоматически. Скачайте: https://git-scm.com/download/win
    start https://git-scm.com/download/win
    echo После установки запустите этот файл ещё раз.
    pause
    exit /b 1
  )
) else (echo Уже установлен.)

echo.
echo [2/4] Мозг и руки: Claude Code...
where claude >nul 2>nul
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://claude.ai/install.ps1 | iex"
  where claude >nul 2>nul
  if errorlevel 1 (
    echo Не получилось установить. Проверьте интернет и запустите файл ещё раз.
    pause
    exit /b 1
  )
) else (echo Уже установлен.)

echo.
echo [3/4] Скачиваю проект в %R% ...
if exist "%R%\.git" (
  git -C "%R%" pull --ff-only
) else (
  git clone https://github.com/mebel-armavir/obzvon.git "%R%"
)
if not exist "%R%\.git" (
  echo Не получилось скачать проект. Проверьте интернет.
  pause
  exit /b 1
)
git -C "%R%" config user.name >nul 2>nul || git -C "%R%" config user.name "Денис"
git -C "%R%" config user.email >nul 2>nul
if errorlevel 1 (
  set /p mail="Введите почту от GitHub (для подписи изменений) и нажмите Enter: "
  call git -C "%R%" config user.email "%%mail%%"
)
copy /y "%R%\deliksan\ruki\lichnost.md" "%R%\CLAUDE.local.md" >nul

echo.
echo [4/4] Ярлык на рабочий стол...
for /f "usebackq delims=" %%D in (`powershell -NoProfile -Command "[Environment]::GetFolderPath('Desktop')"`) do set "DESK=%%D"
copy /y "%R%\deliksan\ruki\zapusk.bat" "%DESK%\DELIKSAN ИИ.bat" >nul

echo.
echo ============================================
echo   Готово! На рабочем столе: «DELIKSAN ИИ».
echo   При первом запуске откроется браузер: войдите
echo   в аккаунт Claude (подписка Pro или Console-ключ).
echo   При первой публикации Git попросит войти в GitHub.
echo ============================================
pause
start "" "%DESK%\DELIKSAN ИИ.bat"
