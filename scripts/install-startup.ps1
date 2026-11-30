param(
  [switch]$StartNow
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $projectRoot '.runtime'
$runtimeNode = Join-Path $runtimeDir 'node.exe'
$startupDir = [Environment]::GetFolderPath('Startup')
if (-not $startupDir) { throw 'Unable to locate the current user Startup folder.' }

New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
if (-not (Test-Path -LiteralPath $runtimeNode)) {
  $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
  $nodeSource = if ($nodeCommand) { $nodeCommand.Source } elseif ($env:CODEX_MCP_NODE_PATH -and (Test-Path -LiteralPath $env:CODEX_MCP_NODE_PATH)) { $env:CODEX_MCP_NODE_PATH } else { $null }
  if (-not $nodeSource) { throw 'Unable to locate Node.js. Open the project from Codex once, then run the startup installer again.' }
  Copy-Item -LiteralPath $nodeSource -Destination $runtimeNode -Force
}

$shortcutPath = Join-Path $startupDir 'QianTi Local Service.lnk'
$powershell = (Get-Command powershell.exe -ErrorAction Stop).Source
$launcher = Join-Path $PSScriptRoot 'start-local.ps1'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $powershell
$shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcher`" -NoBrowser -Watch"
$shortcut.WorkingDirectory = $projectRoot
$shortcut.WindowStyle = 7
$shortcut.Description = 'Start the QianTi local service after Windows sign-in'
$shortcut.Save()

Write-Output "Startup shortcut installed: $shortcutPath"
Write-Output "Pinned Node runtime: $runtimeNode"
if ($StartNow) {
  & $launcher -NoBrowser
  exit $LASTEXITCODE
}
