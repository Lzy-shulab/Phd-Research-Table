$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location -LiteralPath $root
$toolDirectory = Join-Path $root '.tools'
$javaDirectory = Get-ChildItem -LiteralPath $toolDirectory -Directory -Filter 'jdk-*' | Select-Object -First 1
if (-not $javaDirectory) { throw 'Run scripts/setup-android.ps1 first.' }
$env:JAVA_HOME = $javaDirectory.FullName
$env:ANDROID_HOME = Join-Path $toolDirectory 'android-sdk'
$env:GRADLE_USER_HOME = Join-Path $toolDirectory 'gradle'
$signingDirectory = Join-Path $toolDirectory 'android-signing'
$signingFile = Join-Path $signingDirectory 'keystore.properties'
if (-not (Test-Path -LiteralPath $signingFile)) {
  New-Item -ItemType Directory -Path $signingDirectory -Force | Out-Null
  $keyFile = Join-Path $signingDirectory 'research-notes.jks'
  if (Test-Path -LiteralPath $keyFile) { throw 'Existing Android signing key found without its settings; preserve it and restore keystore.properties.' }
  $bytes = [byte[]]::new(32)
  $random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $random.GetBytes($bytes)
  $random.Dispose()
  $env:RESEARCH_ANDROID_KEY_PASSWORD = [Convert]::ToBase64String($bytes)
  & (Join-Path $env:JAVA_HOME 'bin/keytool.exe') -genkeypair -keystore $keyFile -storetype JKS -alias research-notes -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Research Notes' -storepass:env RESEARCH_ANDROID_KEY_PASSWORD -keypass:env RESEARCH_ANDROID_KEY_PASSWORD *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Android signing key creation failed' }
  $keyPath = $keyFile.Replace('\','/')
  [System.IO.File]::WriteAllText($signingFile, "storeFile=$keyPath`nstorePassword=$env:RESEARCH_ANDROID_KEY_PASSWORD`nkeyAlias=research-notes`nkeyPassword=$env:RESEARCH_ANDROID_KEY_PASSWORD`n")
  $env:RESEARCH_ANDROID_KEY_PASSWORD = $null
}
[System.IO.File]::WriteAllText((Join-Path $root 'mobile/android/local.properties'), ('sdk.dir=' + $env:ANDROID_HOME.Replace('\','/') + "`n"))
& npm.cmd run build:mobile
if ($LASTEXITCODE -ne 0) { throw 'Mobile web build failed' }
& npx.cmd cap sync android
if ($LASTEXITCODE -ne 0) { throw 'Capacitor sync failed' }
Push-Location (Join-Path $root 'mobile/android')
try {
  $gradleArguments = @('assembleRelease', '--no-daemon', '--console=plain')
  $proxySettings = Get-ItemProperty -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings' -ErrorAction SilentlyContinue
  if ($proxySettings.ProxyEnable -eq 1 -and $proxySettings.ProxyServer -match '^([^:]+):(\d+)$') {
    $gradleArguments += @("-Dhttps.proxyHost=$($Matches[1])", "-Dhttps.proxyPort=$($Matches[2])", "-Dhttp.proxyHost=$($Matches[1])", "-Dhttp.proxyPort=$($Matches[2])")
  }
  $localGradle = Join-Path $toolDirectory 'gradle-8.14.3/bin/gradle.bat'
  if (Test-Path -LiteralPath $localGradle) { & $localGradle @gradleArguments }
  else { & ./gradlew.bat @gradleArguments }
  if ($LASTEXITCODE -ne 0) { throw 'Android build failed' }
}
finally { Pop-Location }
$androidBuild = [System.IO.File]::ReadAllText((Join-Path $root 'mobile/android/app/build.gradle'))
$versionMatch = [regex]::Match($androidBuild, 'versionName\s+"([^"]+)"')
if (-not $versionMatch.Success) { throw 'Android version missing' }
$destination = Join-Path $root ('release/Research-Notes-' + $versionMatch.Groups[1].Value + '.apk')
Copy-Item -LiteralPath (Join-Path $root 'mobile/android/app/build/outputs/apk/release/app-release.apk') -Destination $destination
Write-Output "Android app: $destination"
