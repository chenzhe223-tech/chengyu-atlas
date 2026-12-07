<#
.SYNOPSIS
  Zero-Token poster onboarding tool: copies a verified WebP into assets/posters/,
  updates data/cities.json (image key + landmark metadata), and registers it in
  data/verified_posters.json.
.EXAMPLE
  .\scripts\add-poster.ps1 -City shanghai -Id sh11 -Name "洛克外滩源" -Cat "历史街区" -Lat 31.24380 -Lng 121.48360 -Anchor "圆明园路近代红砖历史建筑群与外白渡桥真实路网朝向" -File "D:\Downloads\shanghai_rockbund_hd_2k.webp"
#>
param(
  [Parameter(Mandatory = $true)][string]$City,
  [Parameter(Mandatory = $true)][string]$Id,
  [Parameter(Mandatory = $true)][string]$File,
  [string]$Name = "",
  [string]$Cat = "核心地标",
  [double]$Lat = [double]::NaN,
  [double]$Lng = [double]::NaN,
  [string]$Anchor = "",
  [string]$OutputName = "",
  [string]$Tier = "hd-2k",
  [string]$Spec = "2K WebP (1792x2400) · 38°长焦新标"
)

$ErrorActionPreference = "Stop"
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$PostersDir = Join-Path $RootDir "assets\posters"
$CitiesPath = Join-Path $RootDir "data\cities.json"
$VerifiedPath = Join-Path $RootDir "data\verified_posters.json"
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

if (-not (Test-Path -LiteralPath $File -PathType Leaf)) {
  throw "Source image not found: $File"
}
if (-not (Test-Path -LiteralPath $PostersDir)) {
  New-Item -ItemType Directory -Path $PostersDir -Force | Out-Null
}

# 1. Copy image into assets/posters/
$DestFileName = if ([string]::IsNullOrWhiteSpace($OutputName)) { [IO.Path]::GetFileName($File) } else { $OutputName }
$DestPath = Join-Path $PostersDir $DestFileName
Copy-Item -LiteralPath $File -Destination $DestPath -Force
$SizeKB = [Math]::Round((Get-Item -LiteralPath $DestPath).Length / 1KB, 1)
Write-Host "[1/3] Copied poster -> assets/posters/$DestFileName ($SizeKB KB)" -ForegroundColor Green

# 2. Update data/cities.json
$CitiesJson = [IO.File]::ReadAllText($CitiesPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
$TargetCity = $CitiesJson.cities | Where-Object { $_.id -eq $City } | Select-Object -First 1
if (-not $TargetCity) {
  throw "City '$City' not found in data/cities.json"
}

$ImageKey = [IO.Path]::GetFileNameWithoutExtension($DestFileName)
if ($CitiesJson.images.PSObject.Properties.Name -contains $ImageKey) {
  $CitiesJson.images.$ImageKey = $DestFileName
} else {
  $CitiesJson.images | Add-Member -NotePropertyName $ImageKey -NotePropertyValue $DestFileName
}

$ExistingLm = $TargetCity.landmarks | Where-Object { $_.id -eq $Id } | Select-Object -First 1
if ($ExistingLm) {
  if (-not [string]::IsNullOrWhiteSpace($Name))   { $ExistingLm.name = $Name }
  if (-not [string]::IsNullOrWhiteSpace($Cat) -and $PSBoundParameters.ContainsKey("Cat")) { $ExistingLm.cat = $Cat }
  if (-not [double]::IsNaN($Lat)) { $ExistingLm.lat = $Lat }
  if (-not [double]::IsNaN($Lng)) { $ExistingLm.lng = $Lng }
  if (-not [string]::IsNullOrWhiteSpace($Anchor)) { $ExistingLm.anchor = $Anchor }
  Write-Host "[2/3] Updated existing landmark '$Id' ($($ExistingLm.name)) in data/cities.json" -ForegroundColor Green
} else {
  if ([string]::IsNullOrWhiteSpace($Name) -or [double]::IsNaN($Lat) -or [double]::IsNaN($Lng)) {
    throw "Landmark '$Id' does not exist in '$City'. Please provide -Name, -Lat, and -Lng to create it."
  }
  $NewLm = [PSCustomObject]@{
    id     = $Id
    name   = $Name
    cat    = $Cat
    lat    = $Lat
    lng    = $Lng
    view   = "macro"
    anchor = if ([string]::IsNullOrWhiteSpace($Anchor)) { "$Name · WGS-84单视角真实坐标锚定" } else { $Anchor }
  }
  $UpdatedList = @($TargetCity.landmarks) + $NewLm
  $TargetCity.landmarks = $UpdatedList
  Write-Host "[2/3] Added new landmark '$Id' ($Name) to '$City' in data/cities.json" -ForegroundColor Green
}

$CitiesOut = $CitiesJson | ConvertTo-Json -Depth 12
[IO.File]::WriteAllText($CitiesPath, $CitiesOut + "`n", $Utf8NoBom)

# 3. Register in data/verified_posters.json
$VerifiedJson = [IO.File]::ReadAllText($VerifiedPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
$EntryObj = [PSCustomObject]@{
  file      = $DestFileName
  tier      = $Tier
  spec      = $Spec
  updatedAt = (Get-Date -Format "yyyy-MM-dd")
}
if ($VerifiedJson.posters.PSObject.Properties.Name -contains $Id) {
  $VerifiedJson.posters.$Id = $EntryObj
} else {
  $VerifiedJson.posters | Add-Member -NotePropertyName $Id -NotePropertyValue $EntryObj
}

if ($VerifiedJson.cleanedCollageIds -contains $Id) {
  $VerifiedJson.cleanedCollageIds = @($VerifiedJson.cleanedCollageIds | Where-Object { $_ -ne $Id })
}

$VerifiedOut = $VerifiedJson | ConvertTo-Json -Depth 10
[IO.File]::WriteAllText($VerifiedPath, $VerifiedOut + "`n", $Utf8NoBom)
Write-Host "[3/3] Registered '$Id' -> $DestFileName in data/verified_posters.json" -ForegroundColor Green

Write-Host "`nDone! Run '.\scripts\audit.ps1' to verify atlas health." -ForegroundColor Cyan
