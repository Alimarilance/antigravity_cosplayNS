param(
  [string]$TargetDir = (Join-Path $HOME '.gemini\config\plugins\thinking-viewer'),
  [switch]$IncludeDevDeps
)

$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
Write-Host "Installing thinking-viewer from: $RepoRoot"
Write-Host "Target plugin directory: $TargetDir"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js (>= 20.19) is required. Please install Node.js first.'
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  throw 'npm is required. Please verify your Node.js installation.'
}

New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null

$ExcludeDirs = @('.git', 'cache', 'node_modules', 'examples')
$ExcludeExt = @('.zip', '.tgz', '.log')

Get-ChildItem -Path $RepoRoot -Force | ForEach-Object {
  if ($ExcludeDirs -contains $_.Name) { return }
  if (-not $_.PSIsContainer -and ($ExcludeExt -contains $_.Extension.ToLowerInvariant())) { return }

  $Dest = Join-Path $TargetDir $_.Name
  if ($_.PSIsContainer) {
    if (Test-Path $Dest) {
      Remove-Item -Path $Dest -Recurse -Force
    }
    Copy-Item -Path $_.FullName -Destination $Dest -Recurse -Force
  } else {
    Copy-Item -Path $_.FullName -Destination $Dest -Force
  }
}

Push-Location $TargetDir
try {
  if ($IncludeDevDeps) {
    npm install
  } else {
    npm install --omit=dev
  }
} finally {
  Pop-Location
}

Write-Host ''
Write-Host 'Installation complete!' -ForegroundColor Green
Write-Host '1. Restart or refresh the "thinking-viewer" plugin / "viewer" MCP server in Antigravity.'
Write-Host '2. Existing local settings and chat history under cache/ were preserved (if any).'
