$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$toolsDirectory = Join-Path $root '.tools'
$downloads = Join-Path $root 'tmp/mobile-v0.8.64/downloads'
New-Item -ItemType Directory -Path $toolsDirectory,$downloads -Force | Out-Null
$javaDirectory = Get-ChildItem -LiteralPath $toolsDirectory -Directory -Filter 'jdk-*' | Select-Object -First 1
if (-not $javaDirectory) {
  $archive = Join-Path $downloads 'jdk21.zip'
  if (-not (Test-Path -LiteralPath $archive)) {
    & curl.exe -fL --retry 2 --connect-timeout 30 'https://aka.ms/download-jdk/microsoft-jdk-21-windows-x64.zip' -o $archive --silent --show-error
    if ($LASTEXITCODE -ne 0) { throw 'JDK download failed' }
  }
  Expand-Archive -LiteralPath $archive -DestinationPath $toolsDirectory
  $javaDirectory = Get-ChildItem -LiteralPath $toolsDirectory -Directory -Filter 'jdk-*' | Select-Object -First 1
}
$env:JAVA_HOME = $javaDirectory.FullName
$env:ANDROID_HOME = Join-Path $toolsDirectory 'android-sdk'
$sdkManager = Join-Path $env:ANDROID_HOME 'cmdline-tools/latest/bin/sdkmanager.bat'
if (-not (Test-Path -LiteralPath $sdkManager)) {
  [xml]$repository = (Invoke-WebRequest -Uri 'https://dl.google.com/android/repository/repository2-1.xml').Content
  $package = $repository.SelectNodes("//*[local-name()='remotePackage']") | Where-Object { $_.path -like 'cmdline-tools;*' } | Sort-Object { [int]$_.revision.major } -Descending | Select-Object -First 1
  $entry = $package.archives.archive | Where-Object { $_.'host-os' -eq 'windows' } | Select-Object -First 1
  if (-not $entry.complete.url) { throw 'Android SDK download URL missing' }
  $archive = Join-Path $downloads 'android-command-tools.zip'
  & curl.exe -fL --retry 2 --connect-timeout 30 ('https://dl.google.com/android/repository/' + $entry.complete.url) -o $archive --silent --show-error
  if ($LASTEXITCODE -ne 0) { throw 'Android SDK download failed' }
  $unpacked = Join-Path $downloads 'sdk-unpacked'
  Expand-Archive -LiteralPath $archive -DestinationPath $unpacked
  New-Item -ItemType Directory -Path (Join-Path $env:ANDROID_HOME 'cmdline-tools/latest') -Force | Out-Null
  Copy-Item -Path (Join-Path $unpacked 'cmdline-tools/*') -Destination (Join-Path $env:ANDROID_HOME 'cmdline-tools/latest') -Recurse
}
1..30 | ForEach-Object { 'y' } | & $sdkManager --sdk_root=$env:ANDROID_HOME --licenses *> (Join-Path $downloads 'licenses.log')
& $sdkManager --sdk_root=$env:ANDROID_HOME 'platform-tools' 'platforms;android-36' 'build-tools;36.0.0' *> (Join-Path $downloads 'sdk-install.log')
if ($LASTEXITCODE -ne 0) { throw 'Android SDK installation failed; see sdk-install.log' }
Write-Output "Android build tools ready: $env:ANDROID_HOME"
