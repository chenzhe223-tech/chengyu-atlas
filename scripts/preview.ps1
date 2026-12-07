<#
.SYNOPSIS
  Zero-admin local preview server for Chengyu Atlas (Windows PowerShell 5.1).
  Uses Python http.server if available; falls back to pure .NET TcpListener
  (avoids Windows HttpListener URLACL 'Access is denied' errors).
.EXAMPLE
  .\scripts\preview.ps1
  .\scripts\preview.ps1 -Port 8090 -NoBrowser
#>
param(
  [int]$Port = 8080,
  [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Url = "http://127.0.0.1:$Port/"

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host " Chengyu Atlas Local Preview Server" -ForegroundColor Cyan
Write-Host " Root : $RootDir"
Write-Host " URL  : $Url" -ForegroundColor Green
Write-Host " Press Ctrl+C to stop." -ForegroundColor Yellow
Write-Host "==================================================" -ForegroundColor Cyan

if (-not $NoBrowser) {
  Start-Process $Url
}

# Prefer Python http.server if available (clean, concurrent, zero admin required)
$PyCmd = Get-Command python -ErrorAction SilentlyContinue
if ($PyCmd) {
  Push-Location $RootDir
  try {
    & $PyCmd.Source -m http.server $Port --bind 127.0.0.1
  } finally {
    Pop-Location
  }
  exit 0
}

# Pure .NET TcpListener fallback (zero dependencies, zero admin URLACL required)
$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".webp" = "image/webp"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".svg"  = "image/svg+xml"
  ".ico"  = "image/x-icon"
}

$Listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
$Listener.Start()

try {
  while ($true) {
    $Client = $Listener.AcceptTcpClient()
    try {
      $Stream = $Client.GetStream()
      $Reader = New-Object System.IO.StreamReader($Stream, [Text.Encoding]::ASCII, $false, 1024, $true)
      $RequestLine = $Reader.ReadLine()
      if ([string]::IsNullOrWhiteSpace($RequestLine)) { continue }
      while (-not [string]::IsNullOrWhiteSpace($Reader.ReadLine())) { }

      $Parts = $RequestLine.Split(' ')
      $RawPath = if ($Parts.Length -ge 2) { $Parts[1].Split('?')[0] } else { "/" }
      $RelPath = [Uri]::UnescapeDataString($RawPath.TrimStart('/'))
      if ([string]::IsNullOrWhiteSpace($RelPath)) { $RelPath = "index.html" }

      $SafeRel = $RelPath -replace '/', [IO.Path]::DirectorySeparatorChar
      $FullPath = [IO.Path]::GetFullPath((Join-Path $RootDir $SafeRel))

      if ($FullPath.StartsWith($RootDir, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $FullPath -PathType Leaf)) {
        $Ext = [IO.Path]::GetExtension($FullPath).ToLowerInvariant()
        $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
        $Body = [IO.File]::ReadAllBytes($FullPath)
        $Header = "HTTP/1.1 200 OK`r`nContent-Type: $ContentType`r`nContent-Length: $($Body.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n"
        $HeaderBytes = [Text.Encoding]::ASCII.GetBytes($Header)
        $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
        $Stream.Write($Body, 0, $Body.Length)
      } else {
        $Body = [Text.Encoding]::UTF8.GetBytes("404 Not Found: $RelPath")
        $Header = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($Body.Length)`r`nConnection: close`r`n`r`n"
        $HeaderBytes = [Text.Encoding]::ASCII.GetBytes($Header)
        $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
        $Stream.Write($Body, 0, $Body.Length)
      }
      $Stream.Flush()
    } finally {
      $Client.Close()
    }
  }
} finally {
  $Listener.Stop()
}
