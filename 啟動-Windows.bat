@echo off
chcp 65001 >nul
REM 基本教學模式（file://）：直接用預設瀏覽器開啟，不需要網路或安裝任何東西。
REM 這個模式不會顯示公開範例照片，也不能執行真實模型推論；需要時請改用「啟動-本機伺服器-Windows.bat」。
start "" "%~dp0dist\index.html"
