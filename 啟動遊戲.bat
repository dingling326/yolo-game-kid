@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem 點兩下這個檔案：啟動辨識服務，遊戲網頁會自己打開。關掉這個黑色視窗就停止
if not exist ".venv\Scripts\python.exe" (
  echo 第一次使用，先安裝環境（約 5～10 分鐘）...
  powershell -NoProfile -ExecutionPolicy Bypass -File setup.ps1
  if errorlevel 1 ( pause & exit /b 1 )
)
".venv\Scripts\python.exe" -m server
pause
