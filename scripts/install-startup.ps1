param(
  [switch]$StartNow
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$startupDir = [Environment]::GetFolderPath('Startup')
if (-not $startupDir) { throw 'Unable to locate the current user Startup folder.' }

$shortcutPath = Join-Path $startupDir 'QianTi Local Service.lnk'
$powershell = (Get-Command powershell.exe -ErrorAction Stop).Source
$launcher = Join-Path $PSScriptRoot 'start-local.ps1'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $powershell
$shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcher`" -NoBrowser"
$shortcut.WorkingDirectory = $projectRoot
$shortcut.WindowStyle = 7
$shortcut.Description = 'Start the QianTi local service after Windows sign-in'
$shortcut.Save()

Write-Output "Startup shortcut installed: $shortcutPath"
if ($StartNow) {
  & $launcher -NoBrowser
  exit $LASTEXITCODE
}
