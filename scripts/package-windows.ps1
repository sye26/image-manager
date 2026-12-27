param([switch]$VerifyOnly, [string]$VerifyDirectory)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = Split-Path -Parent $PSScriptRoot
$tauri = Join-Path $root 'src-tauri'
$release = Join-Path $tauri 'target\release'
$config = Get-Content -LiteralPath (Join-Path $tauri 'tauri.conf.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$version = $config.version
$package = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$cargo = Get-Content -LiteralPath (Join-Path $tauri 'Cargo.toml') -Raw
if ($version -notmatch '^\d+\.\d+\.\d+(-[\w.-]+)?$' -or $version -ne $package.version -or
    $cargo -notmatch '(?m)^version\s*=\s*"([^"]+)"' -or $Matches[1] -ne $version) {
  throw 'Check version in package.json, tauri.conf.json and Cargo.toml.'
}
$prefix = "ImageManager-$version-windows-x64"
$out = Join-Path $tauri "target\distribution\$version"
if ($VerifyDirectory) {
  if (!$VerifyOnly) { throw 'A custom directory is for verification only.' }
  $out = (Resolve-Path -LiteralPath $VerifyDirectory).Path
}
$setup = Join-Path $out "$prefix-setup.exe"
$zip = Join-Path $out "$prefix-portable.zip"
$manifest = Join-Path $out 'SHA256SUMS.txt'
$source = Join-Path $release "bundle\nsis\ImageManager_$($version)_x64-setup.exe"
$exe = Join-Path $release 'image-manager.exe'
$bundle = Get-Content -LiteralPath (Join-Path $tauri 'distribution.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$files = [ordered]@{'image-manager.exe' = $exe}
foreach ($entry in $bundle.bundle.resources.PSObject.Properties) {
  $files.Add($entry.Value, (Join-Path $tauri $entry.Name))
}

function Get-StreamDigest([IO.Stream]$Stream) {
  $algorithm = [Security.Cryptography.SHA256]::Create()
  try {
    [BitConverter]::ToString($algorithm.ComputeHash($Stream)).Replace('-', '').ToLowerInvariant()
  } finally { $algorithm.Dispose() }
}

function Get-FileDigest([string]$Path) {
  $inputFile = [IO.File]::OpenRead($Path)
  try { Get-StreamDigest $inputFile } finally { $inputFile.Dispose() }
}

function Get-ChecksumLines {
  foreach ($file in @($setup, $zip)) {
    $hash = Get-FileDigest $file
    "$hash  $([IO.Path]::GetFileName($file))"
  }
}

if (!$VerifyOnly) {
  foreach ($file in @($exe, $source)) {
    if ((Get-Item -LiteralPath $file).VersionInfo.ProductVersion -ne $version) {
      throw "Unexpected binary version in $file"
    }
  }
  [IO.Directory]::CreateDirectory($out) | Out-Null
  Copy-Item -LiteralPath $source -Destination $setup -Force
  $stream = [IO.File]::Create($zip)
  try {
    $archive = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Create)
    try {
      foreach ($file in $files.GetEnumerator()) {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.Value, $file.Key) | Out-Null
      }
    } finally { $archive.Dispose() }
  } finally { $stream.Dispose() }
  Get-ChecksumLines | Set-Content -LiteralPath $manifest -Encoding ASCII
}

$expected = Get-Content -LiteralPath $manifest
if (($expected -join "`n") -cne ((Get-ChecksumLines) -join "`n")) {
  throw 'SHA-256 mismatch. Do not use these packages.'
}
if ((Get-FileDigest $source) -ne (Get-FileDigest $setup)) {
  throw 'Installer differs from the local NSIS build.'
}
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
  if ($archive.Entries.Count -ne $files.Count) { throw 'Unexpected ZIP entry count.' }
  foreach ($file in $files.GetEnumerator()) {
    $item = $archive.GetEntry($file.Key)
    if (!$item -or !$item.Length) { throw "Missing or empty ZIP entry: $($file.Key)" }
    $stream = $item.Open()
    try {
      $actual = Get-StreamDigest $stream
      if ($actual -ne (Get-FileDigest $file.Value)) {
        throw "ZIP content differs from build: $($file.Key)"
      }
    } finally { $stream.Dispose() }
  }
} finally { $archive.Dispose() }
Write-Output "Verified Windows packages in $out"
$expected
