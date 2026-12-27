# Exercise installation only on disposable GitHub-hosted Windows runners.
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
  throw 'Run only on a GitHub-hosted Windows runner.'
}
$version = (Get-Content -LiteralPath package.json -Raw | ConvertFrom-Json).version
$prefix = "src-tauri\target\distribution\$version\ImageManager-$version-windows-x64"
$installer = (Resolve-Path -LiteralPath "$prefix-setup.exe").Path
$destination = Join-Path $env:RUNNER_TEMP 'ImageManager test installation'
$portable = Join-Path $env:RUNNER_TEMP 'ImageManager ZIP'
if ((Test-Path -LiteralPath $destination) -or (Test-Path -LiteralPath $portable)) {
  throw 'Expected empty runner directories.'
}
Expand-Archive -LiteralPath "$prefix-portable.zip" -DestinationPath $portable
$payload = Get-ChildItem -LiteralPath $portable -File -Recurse

function Invoke-Setup([string]$Path, [string]$Options) {
  $result = Start-Process -FilePath $Path -ArgumentList $Options -WindowStyle Hidden -PassThru -Wait
  if ($result.ExitCode -ne 0) { throw "$Path failed with exit code $($result.ExitCode)" }
}

# NSIS requires /D last, with no quotes even when the directory contains spaces.
foreach ($phase in @('Install', 'Reinstall')) {
  Write-Output "$phase and compare every installed file against the verified ZIP"
  Invoke-Setup $installer "/S /D=$destination"
  & "$PSScriptRoot/compare-install.ps1" -Portable $portable -Installed $destination
}
Invoke-Setup (Join-Path $destination 'uninstall.exe') '/S'
foreach ($file in $payload) {
  $relative = [IO.Path]::GetRelativePath($portable, $file.FullName)
  if (Test-Path -LiteralPath (Join-Path $destination $relative)) {
    throw "File left behind after uninstall: $relative"
  }
}
