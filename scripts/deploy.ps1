<#
.SYNOPSIS
  Zero-Token gated Git commit & push script for Chengyu Atlas.
  Runs audit.ps1 first; blocks push if any broken file or collage reuse exists.
  -DeployWorker additionally assembles a clean static bundle in $env:TEMP,
  deploys it with Wrangler, verifies both public URLs return HTTP 200, and
  asserts the live build actually contains the Stage-2 content signature
  (cache-busted with ?v=<unix seconds>).
  Compatible with Windows PowerShell 5.1 (no && / ?? / -AsHashtable).
.EXAMPLE
  .\scripts\deploy.ps1 -Message "feat: add Shanghai Rockbund & Xujiahui HD posters"
  .\scripts\deploy.ps1 -DryRun
  .\scripts\deploy.ps1 -DryRun -DeployWorker
  .\scripts\deploy.ps1 -DeployWorker -Message "chore: batch import batch 1"
#>
param(
  [string]$Message = "",
  [switch]$DryRun,
  [switch]$SkipAudit,
  [switch]$DeployWorker
)

$ErrorActionPreference = "Stop"
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$WorkerUrl = "https://chengyu-atlas.chenzhe223.workers.dev/"
$VerifiedUrl = "https://chengyu-atlas.chenzhe223.workers.dev/data/verified_posters.json"
$TempRoot = if ($env:TEMP) { $env:TEMP } else { [IO.Path]::GetTempPath() }
$Dist = Join-Path $TempRoot "chengyu_deploy_dist"
$Step = 0
$TotalSteps = if ($DeployWorker) { 7 } else { 4 }

Push-Location $RootDir

function Assert-Http200 {
  param([string]$Url)
  $Response = Invoke-WebRequest -Uri $Url -Method Get -UseBasicParsing -TimeoutSec 30
  if ($Response.StatusCode -ne 200) {
    throw "HTTP $($Response.StatusCode) at $Url (expected 200)"
  }
  Write-Host ("  [200] {0} ({1} bytes)" -f $Url, $Response.RawContentLength) -ForegroundColor Green
}

function Assert-DeploySignature {
  param([string]$BaseUrl)
  $Stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  $HtmlUrl = "{0}?v={1}" -f $BaseUrl, $Stamp
  $Html = Invoke-WebRequest -Uri $HtmlUrl -Method Get -UseBasicParsing -TimeoutSec 30
  if ($Html.StatusCode -ne 200) {
    throw "HTTP $($Html.StatusCode) at $HtmlUrl (expected 200)"
  }
  $Body = [string]$Html.Content
  foreach ($Marker in @("cwCopyItineraryBtn", "cwPosterLightboxBtn")) {
    if ($Body.IndexOf($Marker, [StringComparison]::OrdinalIgnoreCase) -lt 0) {
      throw "Stale live build: HTML signature '$Marker' missing at $HtmlUrl"
    }
  }
  $JsUrl = "{0}js/app.js?v={1}" -f $BaseUrl, $Stamp
  $Js = Invoke-WebRequest -Uri $JsUrl -Method Get -UseBasicParsing -TimeoutSec 30
  if ($Js.StatusCode -ne 200) {
    throw "HTTP $($Js.StatusCode) at $JsUrl (expected 200)"
  }
  $JsBody = [string]$Js.Content
  foreach ($Marker in @("realty-triptych", "ensureCitywalkStyles")) {
    if ($JsBody.IndexOf($Marker, [StringComparison]::OrdinalIgnoreCase) -lt 0) {
      throw "Stale live build: JS signature '$Marker' missing at $JsUrl"
    }
  }
  $JsonUrl = "{0}data/verified_posters.json?v={1}" -f $BaseUrl, $Stamp
  $Json = Invoke-WebRequest -Uri $JsonUrl -Method Get -UseBasicParsing -TimeoutSec 30
  if ($Json.StatusCode -ne 200) {
    throw "HTTP $($Json.StatusCode) at $JsonUrl (expected 200)"
  }
  $Verified = $Json.Content | ConvertFrom-Json
  foreach ($Id in @("sh11", "sh12")) {
    if (-not $Verified.posters.PSObject.Properties.Name -contains $Id) {
      throw "Live verified_posters.json is stale: '$Id' missing at $JsonUrl"
    }
  }
  Write-Host "  [signature] stage2 markers + verified posters OK (cache-busted v=$Stamp)" -ForegroundColor Green
}

try {
  # ---------- 1. Offline QA audit (mandatory for -DeployWorker) ----------
  if ($DeployWorker -or -not $SkipAudit) {
    if ($DeployWorker -and $SkipAudit) {
      Write-Host "[note] -DeployWorker enforces the audit; -SkipAudit was ignored." -ForegroundColor Yellow
    }
    $Step++
    Write-Host "[$Step/$TotalSteps] Running offline QA audit..." -ForegroundColor Cyan
    & (Join-Path $PSScriptRoot "audit.ps1")
    if ($LASTEXITCODE -ne 0) {
      throw "Audit failed. Fix violations before deploying."
    }
  }

  # ---------- 2. Assemble clean static bundle ----------
  if ($DeployWorker) {
    $Step++
    Write-Host "[$Step/$TotalSteps] Assembling clean dist at $Dist ..." -ForegroundColor Cyan
    if (Test-Path -LiteralPath $Dist) {
      Remove-Item -LiteralPath $Dist -Recurse -Force
    }
    New-Item -ItemType Directory -Path $Dist -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $RootDir "index.html") -Destination $Dist -Force
    foreach ($Dir in @("css", "js", "data", "assets")) {
      $Src = Join-Path $RootDir $Dir
      if (-not (Test-Path -LiteralPath $Src -PathType Container)) {
        throw "Required directory is missing: $Dir"
      }
      Copy-Item -LiteralPath $Src -Destination $Dist -Recurse -Force
    }
    $Files = @(Get-ChildItem -LiteralPath $Dist -Recurse -File)
    Write-Host ("  Clean bundle: {0} files, {1:N1} MB" -f $Files.Count, (($Files | Measure-Object -Property Length -Sum).Sum / 1MB)) -ForegroundColor Green
  }

  # ---------- 3. Git status ----------
  $Step++
  Write-Host "[$Step/$TotalSteps] Git status:" -ForegroundColor Cyan
  $Branch = (git rev-parse --abbrev-ref HEAD).Trim()
  Write-Host "Current branch: $Branch" -ForegroundColor Yellow
  git status -sb

  if ($DryRun) {
    Write-Host "`n[DryRun] Stopped before git add / commit / push." -ForegroundColor Yellow
    if ($DeployWorker) {
      Write-Host "[DryRun] Planned: git push origin $Branch" -ForegroundColor Yellow
      Write-Host "[DryRun] Planned: wrangler deploy --name chengyu-atlas --assets $Dist --compatibility-date $(Get-Date -Format 'yyyy-MM-dd') --keep-vars" -ForegroundColor Yellow
      Write-Host "[DryRun] Planned: HTTP 200 check x2 + cache-busted Stage-2 signature check" -ForegroundColor Yellow
    }
    exit 0
  }

  # ---------- 4. Commit ----------
  if ([string]::IsNullOrWhiteSpace($Message)) {
    $Message = "chore(atlas): update verified posters and UI ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))"
  }
  $Step++
  Write-Host "[$Step/$TotalSteps] Staging and committing..." -ForegroundColor Cyan
  $Pending = git status --porcelain
  if (-not [string]::IsNullOrWhiteSpace($Pending)) {
    git add index.html css js data assets/posters scripts
    git commit -m $Message
    if ($LASTEXITCODE -ne 0) {
      throw "git commit failed with code $LASTEXITCODE"
    }
  } else {
    Write-Host "  Working tree clean; skipping commit and continuing." -ForegroundColor Yellow
  }

  # ---------- 5. Push ----------
  $Step++
  Write-Host "[$Step/$TotalSteps] Pushing to origin/$Branch..." -ForegroundColor Cyan
  git push origin $Branch
  if ($LASTEXITCODE -ne 0) {
    throw "git push origin $Branch failed with code $LASTEXITCODE"
  }
  Write-Host "[SUCCESS] Pushed to origin/$Branch." -ForegroundColor Green

  # ---------- 6/7. Wrangler deploy + HTTP verification ----------
  if ($DeployWorker) {
    $Step++
    $CompatDate = Get-Date -Format 'yyyy-MM-dd'
    Write-Host "[$Step/$TotalSteps] Wrangler deploy (compatibility-date $CompatDate)..." -ForegroundColor Cyan
    & wrangler deploy --name chengyu-atlas --assets $Dist --compatibility-date $CompatDate --keep-vars
    if ($LASTEXITCODE -ne 0) {
      throw "wrangler deploy failed with code $LASTEXITCODE"
    }

    $Step++
    Write-Host "[$Step/$TotalSteps] Verifying public URLs..." -ForegroundColor Cyan
    Assert-Http200 -Url $WorkerUrl
    Assert-Http200 -Url $VerifiedUrl
    Assert-DeploySignature -BaseUrl $WorkerUrl
    Write-Host "`n[SUCCESS] Worker deployed; both URLs HTTP 200 and Stage-2 signature live." -ForegroundColor Green
  }
} finally {
  Pop-Location
}
