@echo off
chcp 65001 >nul
title 贏家甄選不動產管理系統

echo ================================
echo   贏家甄選不動產管理系統 啟動中...
echo ================================
echo.

:: 檢查是否已有 node_modules
if not exist "node_modules\" (
    echo [1/2] 首次執行，安裝相依套件 (需要 1~2 分鐘)...
    call npm install
    if errorlevel 1 (
        echo.
        echo 錯誤：npm install 失敗，請確認已安裝 Node.js
        echo 下載 Node.js：https://nodejs.org/
        pause
        exit /b 1
    )
    echo.
)

echo [2/2] 啟動開發伺服器...
echo.
echo 請稍後，瀏覽器會自動開啟 http://localhost:3000
echo 關閉此視窗即可停止系統
echo.

:: 延遲 2 秒後自動開啟瀏覽器
start /min cmd /c "timeout /t 2 >nul && start http://localhost:3000"

call npm run dev
pause
