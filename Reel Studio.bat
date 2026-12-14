@echo off
rem Double-click on Windows to start Reel Studio. Installs what's missing the first time,
rem starts the app and opens it in your browser. Close this window to stop it.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get the LTS version from https://nodejs.org, then double-click this again. & pause & exit /b 1)
if exist .env powershell -NoProfile -Command "(Get-Content .env) -replace '^STUDIO_PASSWORD=change-me$','STUDIO_PASSWORD=' | Set-Content .env"
if not exist .env (copy .env.example .env >nul & echo Created .env: add ANTHROPIC_API_KEY and ELEVENLABS_API_KEY there for AI scripts + your voice.)
if not exist node_modules (
  echo First run: installing, a few minutes...
  call npm install || (pause & exit /b 1)
  call npm run setup || (pause & exit /b 1)
)
set PORT=3000
for /f "tokens=2 delims==" %%a in ('findstr /b "PORT=" .env') do set PORT=%%a
start "" powershell -NoProfile -Command "for($i=0;$i -lt 60;$i++){try{Invoke-WebRequest -UseBasicParsing http://localhost:%PORT%/health | Out-Null; break}catch{Start-Sleep 1}}; Start-Process http://localhost:%PORT%/reels"
call npm start
pause
