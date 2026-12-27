param(
  [Parameter(Mandatory)][string]$Portable,
  [Parameter(Mandatory)][string]$Installed
)
$ErrorActionPreference = 'Stop'
foreach ($file in (Get-ChildItem -LiteralPath $Portable -File -Recurse)) {
  $relative = [IO.Path]::GetRelativePath($Portable, $file.FullName)
  $target = Join-Path $Installed $relative
  if ((Get-FileHash -LiteralPath $target).Hash -eq (Get-FileHash -LiteralPath $file.FullName).Hash) {
    continue
  }
  if ($relative -ne 'image-manager.exe') { throw "Installed file mismatch: $relative" }

  # Tauri patches the bundle type in the NSIS payload. Latin-1 maps each byte
  # to one character, so an ordinal comparison preserves all remaining bytes.
  $expected = [Text.Encoding]::Latin1.GetString([IO.File]::ReadAllBytes($file.FullName))
  $actual = [Text.Encoding]::Latin1.GetString([IO.File]::ReadAllBytes($target))
  $marker = 'TAURI_BUNDLE_TYPE_VAR_UNK'
  $position = $expected.IndexOf($marker, [StringComparison]::Ordinal)
  if ($position -lt 0) { throw 'Missing portable bundle type marker.' }
  $expected = $expected.Remove($position, $marker.Length).Insert($position, 'TAURI_BUNDLE_TYPE_VAR_NSS')
  if (!$expected.Equals($actual, [StringComparison]::Ordinal)) {
    throw 'Installed application differs outside the NSIS bundle type marker.'
  }
}
