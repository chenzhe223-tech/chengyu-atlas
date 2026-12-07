<#
.SYNOPSIS
  Batch-import verified posters from a CSV queue by calling add-poster.ps1 row by row.
  CSV columns: city,id,name,cat,lat,lng,anchor,file
  Rows with an empty `file` column are skipped. audit.ps1 runs once at the end.
  Compatible with Windows PowerShell 5.1 (UTF-8 without BOM is handled by add-poster.ps1).
.EXAMPLE
  .\scripts\batch-import.ps1 -CsvPath .\data\batch_queue_bj_sh.csv
#>
param(
  [Parameter(Mandatory = $true)][string]$CsvPath
)

$ErrorActionPreference = "Stop"
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$CsvFull = (Resolve-Path -LiteralPath $CsvPath).Path
$AddPoster = Join-Path $PSScriptRoot "add-poster.ps1"
$AuditScript = Join-Path $PSScriptRoot "audit.ps1"
$Rows = @(Import-Csv -LiteralPath $CsvFull -Encoding UTF8)
$Ok = 0
$Skipped = 0
$Failed = New-Object System.Collections.Generic.List[string]

Write-Host "Batch import from $CsvFull ($($Rows.Count) rows)" -ForegroundColor Cyan

for ($i = 0; $i -lt $Rows.Count; $i++) {
  $Row = $Rows[$i]
  $Line = $i + 1
  $Id = "$($Row.id)"
  $SourceFile = "$($Row.file)"
  if ([string]::IsNullOrWhiteSpace($SourceFile)) {
    $Skipped++
    Write-Host ("[{0}] SKIP {1}: empty file column" -f $Line, $Id) -ForegroundColor DarkGray
    continue
  }

  $Params = @{
    City = "$($Row.city)"
    Id   = $Id
    File = $SourceFile
  }
  if (-not [string]::IsNullOrWhiteSpace("$($Row.name)"))   { $Params["Name"] = "$($Row.name)" }
  if (-not [string]::IsNullOrWhiteSpace("$($Row.cat)"))    { $Params["Cat"] = "$($Row.cat)" }
  if (-not [string]::IsNullOrWhiteSpace("$($Row.anchor)")) { $Params["Anchor"] = "$($Row.anchor)" }

  $LatValue = [double]0
  if ([double]::TryParse("$($Row.lat)", [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$LatValue)) {
    $Params["Lat"] = $LatValue
  }
  $LngValue = [double]0
  if ([double]::TryParse("$($Row.lng)", [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$LngValue)) {
    $Params["Lng"] = $LngValue
  }

  try {
    Write-Host ("[{0}] IMPORT {1} <- {2}" -f $Line, $Id, $SourceFile) -ForegroundColor White
    & $AddPoster @Params
    if (-not $?) { throw "add-poster.ps1 returned a non-success status" }
    $Ok++
  } catch {
    $Failed.Add("$Id (row $Line): $($_.Exception.Message)")
    Write-Host ("  ! FAILED {0}: {1}" -f $Id, $_.Exception.Message) -ForegroundColor Red
  }
}

Write-Host "`nImported: $Ok | Skipped: $Skipped | Failed: $($Failed.Count)" -ForegroundColor Yellow

Write-Host "`nFinal QA audit..." -ForegroundColor Cyan
& $AuditScript
$AuditCode = $LASTEXITCODE

if ($Failed.Count -gt 0) {
  Write-Host "`nFailed rows:" -ForegroundColor Red
  foreach ($F in $Failed) { Write-Host "  X $F" -ForegroundColor Red }
  exit 1
}
exit $AuditCode
