@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   DELIKSAN ИИ: установка обученной версии
echo ============================================
echo.
where ollama >nul 2>nul
if errorlevel 1 (
  echo Сначала установите Ollama: https://ollama.com/download
  start https://ollama.com/download
  pause
  exit /b 1
)
set "gg="
if exist "%~dp0deliksan.gguf" set "gg=%~dp0deliksan.gguf"
if not defined gg if exist "%USERPROFILE%\Downloads\deliksan.gguf" set "gg=%USERPROFILE%\Downloads\deliksan.gguf"
if not defined gg (
  echo Не нашёл файл deliksan.gguf.
  echo Положите его в одну папку с этим установщиком или в «Загрузки» и запустите ещё раз.
  pause
  exit /b 1
)
echo Нашёл: %gg%
for %%F in ("%gg%") do set "gdir=%%~dpF"
echo Скачиваю настройки нейросети...
curl -fsSL -o "%gdir%Modelfile-deliksan" https://mebel-armavir.github.io/obzvon/deliksan/Modelfile-obuchennaya
if errorlevel 1 (
  echo Не получилось скачать настройки. Проверьте интернет.
  pause
  exit /b 1
)
setx OLLAMA_ORIGINS "*" >nul
echo Создаю обученную DELIKSAN ИИ (пару минут)...
cd /d "%gdir%"
ollama create deliksan -f Modelfile-deliksan
if errorlevel 1 (
  echo Не получилось. Напишите в Telegram: @mogmogmog
  pause
  exit /b 1
)
echo.
echo Готово! Обученная DELIKSAN ИИ установлена вместо старой.
echo Файл deliksan.gguf теперь можно удалить, чтобы освободить место.
start https://mebel-armavir.github.io/obzvon/deliksan/
pause
