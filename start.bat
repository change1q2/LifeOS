@echo off
REM ===== LifeOS TEST environment launcher (Windows) =====
REM Backend 3001 (server\.env -> Turso lifeosttst) + Frontend 5174
REM Opens two persistent windows; keep both open to keep the app running.

if not exist "D:\npm-tmp" mkdir "D:\npm-tmp"
if not exist "D:\npm-cache" mkdir "D:\npm-cache"
set "TMP=D:\npm-tmp"
set "TEMP=D:\npm-tmp"
set "NODE_OPTIONS=--max-old-space-size=4096"

REM --- free ports 3001 / 5174 from any stale process so re-runs are clean ---
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":3001" ^| findstr "LISTENING"') do taskkill /PID %%P /F >nul 2>&1
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":5174" ^| findstr "LISTENING"') do taskkill /PID %%P /F >nul 2>&1

start "LifeOS-TEST-Server" cmd /k "cd /d D:\project\LifeOS\server && set TMP=D:\npm-tmp&& set TEMP=D:\npm-tmp&& set NODE_OPTIONS=--max-old-space-size=4096&& npx tsx src/index.ts"

start "LifeOS-TEST-Client" cmd /k "cd /d D:\project\LifeOS\client && set TMP=D:\npm-tmp&& set TEMP=D:\npm-tmp&& set NODE_OPTIONS=--max-old-space-size=4096&& npx vite --host 0.0.0.0 --port 5174 --strictPort"

echo.
echo LifeOS TEST environment is starting in two new windows...
echo   Backend : http://localhost:3001/api   (DB: Turso lifeosttst)
echo   Frontend: http://localhost:5174/
echo   Login   : admin / admin123
echo Keep both windows open to keep the app running.
pause
