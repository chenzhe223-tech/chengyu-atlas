<#
.SYNOPSIS
  Zero-Token offline QA auditor for Chengyu Atlas.
  Checks 23-city verified coverage, missing image files, duplicate collage reuse,
  and oversized assets. Exits with code 1 if hard violations are detected.
.EXAMPLE
  .\scripts\audit.ps1
#>
param(
  [int]$MaxFileSizeKB = 2048
)

$ErrorActionPreference = "Stop"
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$PostersDir = Join-Path $RootDir "assets\posters"
$CitiesPath = Join-Path $RootDir "data\cities.json"
$VerifiedPath = Join-Path $RootDir "data\verified_posters.json"

$CitiesJson = [IO.File]::ReadAllText($CitiesPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
$VerifiedJson = [IO.File]::ReadAllText($VerifiedPath, [Text.Encoding]::UTF8) | ConvertFrom-Json

$PosterMap = @{}
foreach ($prop in $VerifiedJson.posters.PSObject.Properties) {
  $PosterMap[$prop.Name] = $prop.Value
}

$HardErrors = New-Object System.Collections.Generic.List[string]
$Warnings = New-Object System.Collections.Generic.List[string]
$FileUsage = @{}

$TotalLandmarks = 0
$TotalVerified = 0
$TotalHd2k = 0

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host " CHENGYU ATLAS · 23-CITY VERIFIED POSTER AUDIT (ZERO-TOKEN)" -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host ("{0,-10} {1,-6} {2,6} {3,8} {4,7} {5,7}" -f "City", "Code", "Total", "Verified", "HD-2K", "Pct")
Write-Host ("-" * 65)

$AllLandmarkIds = @{}
foreach ($city in $CitiesJson.cities) {
  $cTotal = $city.landmarks.Count
  $cVer = 0
  $cHd = 0
  foreach ($lm in $city.landmarks) {
    $TotalLandmarks++
    $AllLandmarkIds[$lm.id] = "$($city.name) · $($lm.name)"
    if ($PosterMap.ContainsKey($lm.id)) {
      $cVer++
      $TotalVerified++
      $entry = $PosterMap[$lm.id]
      if ($entry.tier -eq "hd-2k") { $cHd++; $TotalHd2k++ }

      $filePath = Join-Path $PostersDir $entry.file
      if (-not (Test-Path -LiteralPath $filePath -PathType Leaf)) {
        $HardErrors.Add("MISSING FILE: $($lm.id) ($($city.name)·$($lm.name)) -> assets/posters/$($entry.file)")
      } else {
        $sizeKB = [Math]::Round((Get-Item -LiteralPath $filePath).Length / 1KB, 1)
        if ($sizeKB -gt $MaxFileSizeKB) {
          $Warnings.Add("LARGE FILE ($sizeKB KB > $MaxFileSizeKB KB): assets/posters/$($entry.file)")
        }
      }

      if (-not $FileUsage.ContainsKey($entry.file)) { $FileUsage[$entry.file] = @() }
      $FileUsage[$entry.file] += "$($lm.id)($($lm.name))"
    }
  }
  $pct = if ($cTotal -gt 0) { [Math]::Round(($cVer / $cTotal) * 100, 1) } else { 0 }
  $color = if ($cHd -gt 0) { "Green" } elseif ($cVer -gt 0) { "White" } else { "DarkGray" }
  Write-Host ("{0,-10} {1,-6} {2,6} {3,8} {4,7} {5,6}%" -f $city.name, $city.code, $cTotal, $cVer, $cHd, $pct) -ForegroundColor $color
}

# Check orphan verified entries
foreach ($id in $PosterMap.Keys) {
  if (-not $AllLandmarkIds.ContainsKey($id)) {
    $HardErrors.Add("ORPHAN VERIFIED ID: '$id' exists in verified_posters.json but not in cities.json")
  }
}

# Check duplicate image reuse (anti-collage hard gate)
foreach ($kv in $FileUsage.GetEnumerator()) {
  if ($kv.Value.Count -gt 1) {
    $HardErrors.Add("SHARED COLLAGE VIOLATION: '$($kv.Key)' reused by $($kv.Value -join ', ')")
  }
}

Write-Host ("-" * 65)
$TotalPct = if ($TotalLandmarks -gt 0) { [Math]::Round(($TotalVerified / $TotalLandmarks) * 100, 1) } else { 0 }
Write-Host ("TOTAL: {0} landmarks | {1} verified ({2}%) | {3} HD-2K new-spec" -f $TotalLandmarks, $TotalVerified, $TotalPct, $TotalHd2k) -ForegroundColor Cyan

if ($Warnings.Count -gt 0) {
  Write-Host "`n[WARNINGS] ($($Warnings.Count))" -ForegroundColor Yellow
  foreach ($w in $Warnings) { Write-Host "  ! $w" -ForegroundColor Yellow }
}

if ($HardErrors.Count -gt 0) {
  Write-Host "`n[FAIL] Hard QA violations ($($HardErrors.Count)):" -ForegroundColor Red
  foreach ($e in $HardErrors) { Write-Host "  X $e" -ForegroundColor Red }
  exit 1
}

Write-Host "`n[PASS] Zero broken links, zero shared-collage violations." -ForegroundColor Green
exit 0
