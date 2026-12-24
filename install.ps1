$ErrorActionPreference = 'Stop'

$Repo = 'L1r1h28/agy-skills-setting'
$PluginsRoot = if ($env:AGY_PLUGINS_DIR) {
  $env:AGY_PLUGINS_DIR
} else {
  Join-Path $env:USERPROFILE '.gemini\config\plugins'
}
$PluginDir = Join-Path $PluginsRoot 'agy-skills-setting'
$ArchiveUrl = "https://github.com/$Repo/releases/latest/download/agy-skills-setting.zip"

$TempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("agy-skills-setting-" + [guid]::NewGuid().ToString('N'))
$ZipPath = Join-Path $TempRoot 'agy-skills-setting.zip'
$ExtractDir = Join-Path $TempRoot 'extracted'
$BackupDir = Join-Path $TempRoot 'preserve'

try {
  New-Item -ItemType Directory -Force -Path $TempRoot, $ExtractDir, $BackupDir | Out-Null

  Write-Host 'Downloading agy-skills-setting from latest GitHub release...'
  Invoke-WebRequest -Uri $ArchiveUrl -OutFile $ZipPath -UseBasicParsing

  Expand-Archive -Path $ZipPath -DestinationPath $ExtractDir -Force

  New-Item -ItemType Directory -Force -Path $PluginDir | Out-Null

  # Preserve existing user state and custom translation packs on upgrade.
  $SettingsFile = Join-Path $PluginDir 'settings.json'
  if (Test-Path $SettingsFile) {
    Copy-Item -Path $SettingsFile -Destination (Join-Path $BackupDir 'settings.json') -Force
  }
  $DisabledDir = Join-Path $PluginDir 'disabled-skills'
  if (Test-Path $DisabledDir) {
    Copy-Item -Path $DisabledDir -Destination (Join-Path $BackupDir 'disabled-skills') -Recurse -Force
  }
  $TranslationsDir = Join-Path $PluginDir 'translations'
  if (Test-Path $TranslationsDir) {
    $BackupTrans = Join-Path $BackupDir 'translations'
    New-Item -ItemType Directory -Force -Path $BackupTrans | Out-Null
    Get-ChildItem -Path $TranslationsDir -Filter '*.json' -File | ForEach-Object {
      Copy-Item -Path $_.FullName -Destination (Join-Path $BackupTrans $_.Name) -Force
    }
  }

  # Replace plugin runtime files cleanly.
  foreach ($Sub in @('dist', 'skills', 'translations')) {
    $Target = Join-Path $PluginDir $Sub
    if (Test-Path $Target) {
      Remove-Item -Path $Target -Recurse -Force
    }
  }
  Copy-Item -Path (Join-Path $ExtractDir '*') -Destination $PluginDir -Recurse -Force

  # Restore preserved user data.
  $BackupSettings = Join-Path $BackupDir 'settings.json'
  if (Test-Path $BackupSettings) {
    Copy-Item -Path $BackupSettings -Destination (Join-Path $PluginDir 'settings.json') -Force
  }
  $BackupDisabled = Join-Path $BackupDir 'disabled-skills'
  if (Test-Path $BackupDisabled) {
    if (Test-Path $DisabledDir) {
      Remove-Item -Path $DisabledDir -Recurse -Force
    }
    Copy-Item -Path $BackupDisabled -Destination $DisabledDir -Recurse -Force
    if (Test-Path (Join-Path $DisabledDir 'agy-skills-setting-translation')) {
      $ActivePluginSkill = Join-Path $PluginDir 'skills\agy-skills-setting-translation'
      if (Test-Path $ActivePluginSkill) {
        Remove-Item -Path $ActivePluginSkill -Recurse -Force
      }
    }
  }
  $BackupTrans = Join-Path $BackupDir 'translations'
  if (Test-Path $BackupTrans) {
    New-Item -ItemType Directory -Force -Path $TranslationsDir | Out-Null
    Get-ChildItem -Path $BackupTrans -Filter '*.json' -File | ForEach-Object {
      Copy-Item -Path $_.FullName -Destination (Join-Path $TranslationsDir $_.Name) -Force
    }
  }

  Write-Host "Installed agy-skills-setting to: $PluginDir"
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Warning "'node' was not found in PATH. Install Node.js to run this plugin."
  }
  Write-Host "Restart or reload Antigravity, then open 'Built-in Skills' from the left sidebar."
} finally {
  if (Test-Path $TempRoot) {
    Remove-Item -Path $TempRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}
