param([Parameter(Mandatory = $true)][string]$EncodedText)
$ErrorActionPreference = 'Stop'
$text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($EncodedText))
$voice = New-Object -ComObject SAPI.SpVoice
$voices = $voice.GetVoices()
$chosen = $null
for ($index = 0; $index -lt $voices.Count; $index++) {
  $item = $voices.Item($index)
  $language = $item.GetAttribute('Language')
  if ($language -match '(^|;)[0-9a-f]{1,2}09($|;)') {
    $chosen = $item
    if ($language -eq '809') { break }
  }
}
if ($null -eq $chosen) { throw 'No installed English SAPI voice.' }
$voice.Voice = $chosen
$voice.Rate = -1
$memory = New-Object -ComObject SAPI.SpMemoryStream
$format = New-Object -ComObject SAPI.SpAudioFormat
# PCM, 22.05 kHz, signed 16-bit, mono. Do not play on the default output.
$format.Type = 22
$memory.Format = $format
$voice.AudioOutputStream = $memory
if ($null -eq $voice.AudioOutputStream) { throw 'No memory audio output.' }
# Read as plain text, never XML or speech markup.
[void]$voice.Speak($text, 16)
if ($memory.Format.Type -ne 22) { throw 'Unexpected voice format.' }
[Console]::Out.Write([Convert]::ToBase64String($memory.GetData()))
