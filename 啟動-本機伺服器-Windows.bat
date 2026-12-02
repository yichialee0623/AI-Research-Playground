@echo off
chcp 65001 >nul
REM 完整模式：以本機伺服器（http://localhost:8080/）開啟，可顯示公開範例照片並執行真實模型推論，不需要網路。
REM 需要 Node.js（優先使用）或 Python 3。要停止伺服器時，關閉這個視窗即可。
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  echo 使用 Node.js 啟動本機伺服器：http://localhost:8080/
  echo 瀏覽器會自動開啟；要停止時請關閉這個視窗。
  start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:8080/"
  node scripts\serve.mjs dist 8080
  goto :end
)
py -3 --version >nul 2>nul
if %errorlevel%==0 (
  echo 找不到 Node.js，改用 Python 3 啟動本機伺服器：http://localhost:8080/
  start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:8080/"
  py -3 scripts\serve.py dist 8080
  goto :end
)
python --version >nul 2>nul
if %errorlevel%==0 (
  echo 找不到 Node.js，改用 Python 3 啟動本機伺服器：http://localhost:8080/
  start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:8080/"
  python scripts\serve.py dist 8080
  goto :end
)
echo.
echo 找不到 Node.js 或 Python 3，無法啟動完整模式。
echo 請安裝 Node.js：https://nodejs.org/　或改用公開網址：https://yichialee0623.github.io/AI-Research-Playground/
echo 也可以雙擊「啟動-Windows.bat」使用基本教學模式（file://；不含範例照片與真實模型推論）。
:end
pause
