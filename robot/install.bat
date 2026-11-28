@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Устанавливаю программы для робота...
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
if errorlevel 1 (
  echo.
  echo Ошибка установки. Проверь, что Python установлен с галочкой "Add Python to PATH".
  pause
  exit /b 1
)
python -c "import voice; voice.ensure_model()"
echo.
echo Готово! Теперь запускай start.bat
pause
