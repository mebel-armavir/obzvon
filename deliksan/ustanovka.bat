@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   DELIKSAN ИИ: установка своей нейросети
echo ============================================
echo.
where ollama >nul 2>nul
if errorlevel 1 (
  echo Сначала установите Ollama: https://ollama.com/download
  echo После установки снова запустите этот файл.
  start https://ollama.com/download
  pause
  exit /b 1
)
echo Разрешаю приложению «DELIKSAN ИИ» подключаться к нейросети...
setx OLLAMA_ORIGINS "*" >nul
echo.
echo Сколько оперативной памяти у компьютера?
echo   1 - 8 ГБ  (полегче, 4.7 ГБ)
echo   2 - 16 ГБ и больше (умнее, 9 ГБ)
set /p ram="Введите 1 или 2 и нажмите Enter: "
if "%ram%"=="2" (set base=qwen2.5:14b& set mf=Modelfile-14b) else (set base=qwen2.5:7b& set mf=Modelfile)
echo.
echo Скачиваю основу нейросети %base% (один раз, может занять 10-30 минут)...
ollama pull %base%
if errorlevel 1 (
  echo Не получилось скачать. Проверьте интернет и запустите файл ещё раз.
  pause
  exit /b 1
)
echo.
echo Создаю DELIKSAN ИИ...
if exist "%~dp0%mf%" (
  copy /y "%~dp0%mf%" "%TEMP%\deliksan.Modelfile" >nul
) else (
  curl -fsSL -o "%TEMP%\deliksan.Modelfile" https://mebel-armavir.github.io/obzvon/deliksan/%mf%
)
ollama create deliksan -f "%TEMP%\deliksan.Modelfile"
if errorlevel 1 (
  echo Не получилось создать нейросеть. Напишите Денису в Telegram: @mogmogmog
  pause
  exit /b 1
)
echo.
echo Перезапускаю Ollama, чтобы применились настройки...
taskkill /f /im "ollama app.exe" >nul 2>nul
taskkill /f /im ollama.exe >nul 2>nul
start "" ollama serve
timeout /t 3 >nul
echo.
echo Готово! Нейросеть «deliksan» установлена. Открываю DELIKSAN ИИ.
start https://mebel-armavir.github.io/obzvon/deliksan/
pause
