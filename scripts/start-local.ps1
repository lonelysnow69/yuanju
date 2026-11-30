param(
  [switch]$NoBrowser,
  [switch]$Watch
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $projectRoot '.runtime'
$errorLog = Join-Path $runtimeDir 'launcher-error.log'
$watchLog = Join-Path $runtimeDir 'watchdog.log'
$runtimeNode = Join-Path $runtimeDir 'node.exe'

function Resolve-QianTiNode {
  if (Test-Path -LiteralPath $runtimeNode) { return $runtimeNode }
  $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($nodeCommand) { return $nodeCommand.Source }
  if ($env:CODEX_MCP_NODE_PATH -and (Test-Path -LiteralPath $env:CODEX_MCP_NODE_PATH)) { return $env:CODEX_MCP_NODE_PATH }
  throw 'Node.js was not found. Run scripts\install-startup.ps1 to pin a local runtime.'
}

function Invoke-QianTiLauncher([string]$nodePath, [string]$launcherPath, [bool]$withoutBrowser) {
  $arguments = @($launcherPath)
  if ($withoutBrowser) { $arguments += '--no-browser' }
  $launcherOutput = & $nodePath @arguments 2>&1
  $exitCode = $LASTEXITCODE
  $launcherOutput | ForEach-Object { Write-Host $_ }
  return $exitCode
}

try {
  New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
  $nodePath = Resolve-QianTiNode
  $launcher = Join-Path $PSScriptRoot 'start-local.mjs'
  if (-not $Watch) {
    exit (Invoke-QianTiLauncher $nodePath $launcher $NoBrowser.IsPresent)
  }

  $watchdogMutex = New-Object System.Threading.Mutex($false, 'Local\QianTiLocalServiceWatchdog')
  if (-not $watchdogMutex.WaitOne(0, $false)) { exit 0 }
  try {
    "$(Get-Date -Format o) QianTi local service watchdog started." | Add-Content -LiteralPath $watchLog -Encoding UTF8
    while ($true) {
      $exitCode = Invoke-QianTiLauncher $nodePath $launcher $true
      if ($exitCode -ne 0) {
        "$(Get-Date -Format o) Service check failed; retrying in 20 seconds." | Add-Content -LiteralPath $watchLog -Encoding UTF8
      }
      Start-Sleep -Seconds 20
    }
  } finally {
    $watchdogMutex.ReleaseMutex()
    $watchdogMutex.Dispose()
  }
} catch {
  New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
  "$(Get-Date -Format o) $($_.Exception.Message)" | Add-Content -LiteralPath $errorLog -Encoding UTF8
  Write-Error $_
  exit 1
}
