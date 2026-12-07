<#
.SYNOPSIS
  Zero-Token gated Git commit & push script for Chengyu Atlas.
  Runs .\scripts\audit.ps1 first; blocks push if any broken file or collage reuse exists.
.EXAMPLE
  .\scripts\deploy.ps1 -Message "feat: add Shanghai Rockbund & Xujiahui HD posters"
  .\scripts\deploy.ps1 -DryRun
#>
param(
  [string]$Message = "",
  [switch]$DryRun,
  [switch]$SkipAudit
)

$ErrorActionPreference = "Stop"
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Push-Location $RootDir

try {
  if (-not $SkipAudit) {
    Write-Host "[1/4] Running offline QA audit..." -ForegroundColor Cyan
    & (Join-Path $PSScriptRoot "audit.ps1")
    if ($LASTEXITCODE -ne 0) {
      throw "Audit failed. Fix violations before deploying (or pass -SkipAudit)."
    }
  }

  Write-Host "`n[2/4] Git status:" -ForegroundColor Cyan
  $Branch = (git rev-parse --abbrev-ref HEAD).Trim()
  Write-Host "Current branch: $Branch" -ForegroundColor Yellow
  git status -sb

  if ($DryRun) {
    Write-Host "`n[DryRun] Stopped before git add / commit / push." -ForegroundColor Yellow
    exit 0
  }

  if ([string]::IsNullOrWhiteSpace($Message)) {
    $Message = "chore(atlas): update verified posters and UI ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))"
  }

  Write-Host "`n[3/4] Staging and committing..." -ForegroundColor Cyan
  git add index.html css js data assets/posters scripts
  git commit -m $Message
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Nothing to commit or commit returned non-zero." -ForegroundColor Yellow
    exit $LASTEXITCODE
  }

  Write-Host "`n[4/4] Pushing to origin/$Branch..." -ForegroundColor Cyan
  git push origin $Branch
  if ($LASTEXITCODE -eq 0) {
    Write-Host "`n[SUCCESS] Pushed to origin/$Branch." -ForegroundColor Green
  }
} finally {
  Pop-Location
}
