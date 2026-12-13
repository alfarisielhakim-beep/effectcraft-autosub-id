@echo off
setlocal
if "%~1"=="" (
    echo Drag file video atau audio ke file .bat ini untuk generate subtitle Bahasa Indonesia ^(.srt^).
    pause
    exit /b 1
)

set "BASE_DIR=%~dp0"
set "PYTHON_EXE=%BASE_DIR%.venv\Scripts\python.exe"
set "SCRIPT_PATH=%BASE_DIR%transcribe.py"

:loop
if "%~1"=="" goto done
echo.
echo [AutoSubtitleID] Memproses: "%~1"
"%PYTHON_EXE%" "%SCRIPT_PATH%" "%~1" --max-words 4 --language id --model large-v3-turbo
shift
goto loop

:done
echo.
echo Selesai! File .srt tersimpan di sebelah file video/audio.
echo Sekarang buka EffectCraft dan klik "Import .srt" di panel AutoSubtitleID.
pause
