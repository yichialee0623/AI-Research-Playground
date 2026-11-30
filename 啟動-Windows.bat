@echo off
chcp 65001 >nul
REM 直接用預設瀏覽器開啟離線版（不需要網路、不需要安裝任何東西）
start "" "%~dp0dist\index.html"
