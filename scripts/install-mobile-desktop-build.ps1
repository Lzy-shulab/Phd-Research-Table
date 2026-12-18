param([string]$Version = '0.8.65')
$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath((Split-Path $PSScriptRoot -Parent)).TrimEnd('\')
Set-Location -LiteralPath $root
$stage = Join-Path $root 'tmp/mobile-v0.8.64/windows-release'
$release = Join-Path $root 'release'
$installerName = "PhD-Research-Workbench-$Version-Setup.exe"
$program = Join-Path $release 'win-unpacked/PhD 科研工作台.exe'
foreach ($path in @((Join-Path $stage 'win-unpacked'), (Join-Path $stage $installerName), (Join-Path $release 'win-unpacked'), (Join-Path $release $installerName))) {
  $full = [System.IO.Path]::GetFullPath($path)
  if (-not $full.StartsWith($root + '\', [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Build promotion path outside workspace' }
  $cursor = $full
  while ($cursor -and $cursor.Length -ge $root.Length) {
    if ((Test-Path -LiteralPath $cursor) -and ((Get-Item -LiteralPath $cursor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Build promotion path contains a reparse point' }
    $cursor = Split-Path $cursor -Parent
  }
}
if (-not (Test-Path -LiteralPath (Join-Path $stage $installerName))) { throw 'Installer is not ready' }
$newFiles = @(Get-ChildItem -LiteralPath (Join-Path $stage 'win-unpacked') -Recurse -Force)
if (@($newFiles | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }).Count) { throw 'Program build contains a reparse point' }
if (@($newFiles | Where-Object { $_.Name -match '\.(sqlite|db)(-|$)|\.pdf$|workspace-location\.json' }).Count) { throw 'Program build contains non-program files' }
$programFiles = @($newFiles | Where-Object { -not $_.PSIsContainer })
$programBytes = [long](($programFiles | Measure-Object Length -Sum).Sum)
$installerBytes = (Get-Item -LiteralPath (Join-Path $stage $installerName)).Length
$running = @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq $program })
if ($running.Count) {
  $running | ForEach-Object { Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }
  foreach ($process in $running) { Wait-Process -Id $process.ProcessId -Timeout 10 -ErrorAction SilentlyContinue }
}
& python scripts/mobile-data-check.py capture tmp/mobile-v0.8.64/data-before-promotion.json
if ($LASTEXITCODE -ne 0) { throw 'Cannot read production database' }
$oldPaths = @('release/win-unpacked')
$oldPaths += @(Get-ChildItem -LiteralPath $release -File | Where-Object { $_.Name -match '^PhD-Research-Workbench-.*-Setup\.exe$' } | ForEach-Object { 'release/' + $_.Name })
& (Join-Path $PSScriptRoot 'archive-mobile-artifacts.ps1') -RelativePaths $oldPaths -Batch ('2026-11-20-' + $Version + '-previous-program') -Reason '已由最新版程序产物替代的旧程序与安装包'
Move-Item -LiteralPath (Join-Path $stage 'win-unpacked') -Destination (Join-Path $release 'win-unpacked')
Move-Item -LiteralPath (Join-Path $stage $installerName) -Destination (Join-Path $release $installerName)
$promotedFiles = @(Get-ChildItem -LiteralPath (Join-Path $release 'win-unpacked') -Recurse -File)
if ($promotedFiles.Count -ne $programFiles.Count -or [long](($promotedFiles | Measure-Object Length -Sum).Sum) -ne $programBytes -or (Get-Item -LiteralPath (Join-Path $release $installerName)).Length -ne $installerBytes -or (Test-Path -LiteralPath (Join-Path $stage 'win-unpacked'))) { throw 'Program promotion content mismatch' }
& python scripts/mobile-data-check.py compare tmp/mobile-v0.8.64/data-before-promotion.json
if ($LASTEXITCODE -ne 0) { throw 'Production data changed during program promotion' }
if ($running.Count) {
  $env:ELECTRON_RUN_AS_NODE = $null
  Start-Process -FilePath $program -ArgumentList '--desktop-widget' -WorkingDirectory (Split-Path $program -Parent) -WindowStyle Hidden
}
Write-Output "Formal desktop release updated to $Version"
