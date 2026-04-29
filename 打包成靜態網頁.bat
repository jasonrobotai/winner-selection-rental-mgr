@echo off
chcp 65001 >nul
title 打包靜態網頁

echo ================================
echo   打包成靜態網頁 (可離線使用)
echo ================================
echo.

if not exist "node_modules\" (
    echo 安裝相依套件...
    call npm install
)

echo 打包中...
call npm run build

if errorlevel 1 (
    echo 打包失敗！
    pause
    exit /b 1
)

echo.
echo ================================
echo   打包完成！
echo ================================
echo.
echo 產生的 "dist" 資料夾可以複製到任何電腦
echo 用 Chrome 或 Edge 開啟 dist\index.html 即可使用
echo.
echo 注意：每台電腦的資料是獨立的
echo      搬移資料請使用系統內的「匯出備份」功能
echo.

start explorer dist
pause
