@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0.tools\node-v22.16.0-win-x64\node.exe" set "PATH=%~dp0.tools\node-v22.16.0-win-x64;%PATH%"
if "%~1"=="" (
  call npm.cmd start
) else (
  call npm.cmd run %*
)
exit /b %ERRORLEVEL%
