$ErrorActionPreference = 'Stop'
$startupDir = [Environment]::GetFolderPath('Startup')
if (-not $startupDir) { throw 'Unable to locate the current user Startup folder.' }

$shortcutPath = Join-Path $startupDir 'QianTi Local Service.lnk'
if (Test-Path -LiteralPath $shortcutPath) {
  Remove-Item -LiteralPath $shortcutPath -Force
  Write-Output "Startup shortcut removed: $shortcutPath"
} else {
  Write-Output 'No QianTi startup shortcut was found.'
}
