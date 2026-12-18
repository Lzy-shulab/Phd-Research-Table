param([Parameter(Mandatory=$true)][string[]]$RelativePaths, [string]$Batch = ('2026-11-19-mobile-' + (Get-Date -Format 'HHmmss')), [string]$Reason = '本轮可重新生成的构建或测试产物')
$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath((Split-Path $PSScriptRoot -Parent)).TrimEnd('\')
$batchDirectory = [System.IO.Path]::GetFullPath((Join-Path (Join-Path $root 'delete') $Batch))
if (-not $batchDirectory.StartsWith($root + '\delete\', [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Invalid archive destination' }
function Assert-InsideProject([string]$path) {
  $full = [System.IO.Path]::GetFullPath($path)
  if (-not $full.StartsWith($root + '\', [System.StringComparison]::OrdinalIgnoreCase)) { throw "Outside workspace: $full" }
  $cursor = $full
  while ($cursor -and $cursor.Length -ge $root.Length) {
    if (Test-Path -LiteralPath $cursor) {
      if ((Get-Item -LiteralPath $cursor -Force).Attributes -band [System.IO.FileAttributes]::ReparsePoint) { throw "Reparse point: $cursor" }
    }
    $cursor = Split-Path $cursor -Parent
  }
}
function FileStats([string]$path) {
  $item = Get-Item -LiteralPath $path -Force
  $children = if ($item.PSIsContainer) { @(Get-ChildItem -LiteralPath $path -Recurse -Force) } else { @($item) }
  if (@($children | Where-Object { $_.Attributes -band [System.IO.FileAttributes]::ReparsePoint }).Count) { throw "Reparse point inside $path" }
  $files = @($children | Where-Object { -not $_.PSIsContainer })
  if ($path.StartsWith((Join-Path $root 'release'), [System.StringComparison]::OrdinalIgnoreCase)) {
    if (@($files | Where-Object { $_.Name -match '\.(sqlite|db)(-|$)|\.pdf$|workspace-location\.json|^\.env' }).Count) { throw 'Possible user data found in release directory; leaving it in place.' }
  }
  return @{ count=$files.Count; bytes=([long](($files | Measure-Object Length -Sum).Sum)) }
}
$entries = @()
foreach ($relative in $RelativePaths) {
  $source = [System.IO.Path]::GetFullPath((Join-Path $root $relative))
  if (-not (Test-Path -LiteralPath $source)) { continue }
  Assert-InsideProject $source
  if ($source.StartsWith((Join-Path $root '工作台数据'), [System.StringComparison]::OrdinalIgnoreCase) -or $source.StartsWith((Join-Path $root '.tools/android-signing'), [System.StringComparison]::OrdinalIgnoreCase)) { throw 'User data cannot be archived by this script.' }
  $destination = [System.IO.Path]::GetFullPath((Join-Path $batchDirectory $relative))
  Assert-InsideProject $destination
  if (Test-Path -LiteralPath $destination) { throw "Destination exists: $destination" }
  $before = FileStats $source
  New-Item -ItemType Directory -Path (Split-Path $destination -Parent) -Force | Out-Null
  Move-Item -LiteralPath $source -Destination $destination
  $after = FileStats $destination
  if ((Test-Path -LiteralPath $source) -or $before.count -ne $after.count -or $before.bytes -ne $after.bytes) { throw "Archive verification failed: $source" }
  $entries += "| $source | $destination | $($before.count) | $($before.bytes) | $Reason | $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') |"
  $manifest = "# 待删除清单`n`n| 原路径 | 现路径 | 文件数 | 字节数 | 归类理由 | 移动时间 |`n|---|---|---:|---:|---|---|`n" + ($entries -join "`n") + "`n"
  [System.IO.File]::WriteAllText((Join-Path $batchDirectory '待删除清单.md'), $manifest, [System.Text.Encoding]::UTF8)
}
Write-Output "Archived $($entries.Count) generated paths."
