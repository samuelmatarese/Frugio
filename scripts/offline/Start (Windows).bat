@echo off
rem Starts the Frugio presentation from this folder, without internet (backup if GitHub Pages is down).
rem The page loads modules and data files, which a browser only allows from a file when told so: Chrome or Edge
rem (always there on Windows 10 and 11) get a separate profile with that permission.
setlocal
set "DIR=%~dp0praesentation"
set "URL=file:///%DIR:\=/%/index.html"
set "PROFILE=%TEMP%\frugio-praesentation"
for %%B in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe") do (
  if exist %%B (
    start "" %%B --allow-file-access-from-files --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check --new-window "%URL%"
    exit /b 0
  )
)
echo Weder Chrome noch Edge gefunden. Bitte Google Chrome installieren und nochmals starten.
pause
