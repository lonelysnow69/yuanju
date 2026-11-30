param(
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $projectRoot '.runtime'
$errorLog = Join-Path $runtimeDir 'launcher-error.log'

try {
  New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
  $node = Get-Command node.exe -ErrorAction Stop
  $launcher = Join-Path $PSScriptRoot 'start-local.mjs'
  $arguments = @($launcher)
  if ($NoBrowser) { $arguments += '--no-browser' }
  & $node.Source @arguments
  exit $LASTEXITCODE
} catch {
  New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
  "$(Get-Date -Format o) $($_.Exception.Message)" | Add-Content -LiteralPath $errorLog -Encoding UTF8
  Write-Error $_
  exit 1
}
