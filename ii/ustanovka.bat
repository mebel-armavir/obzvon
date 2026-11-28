@echo off
chcp 65001 >nul
echo ============================================
echo   Корица ИИ: установка своей нейросети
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
echo Разрешаю приложению «Корица ИИ» подключаться к нейросети...
setx OLLAMA_ORIGINS "*" >nul
echo.
echo Сколько оперативной памяти у компьютера?
echo   1 - 8 ГБ  (модель полегче, 4.7 ГБ)
echo   2 - 16 ГБ и больше (модель умнее, 9 ГБ)
set /p ram="Введите 1 или 2 и нажмите Enter: "
if "%ram%"=="2" (set model=qwen2.5-coder:14b) else (set model=qwen2.5-coder:7b)
echo.
echo Скачиваю нейросеть %model% (один раз, может занять 10-30 минут)...
ollama pull %model%
echo.
echo Перезапускаю Ollama, чтобы применились настройки...
taskkill /f /im "ollama app.exe" >nul 2>nul
taskkill /f /im ollama.exe >nul 2>nul
start "" ollama serve
timeout /t 3 >nul
echo.
echo Готово! Открываю «Корица ИИ».
start https://mebel-armavir.github.io/obzvon/ii/
pause
