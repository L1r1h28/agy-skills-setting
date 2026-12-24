#!/usr/bin/env sh
set -eu

REPO="L1r1h28/agy-skills-setting"
PLUGIN_DIR="${AGY_PLUGINS_DIR:-$HOME/.gemini/config/plugins}/agy-skills-setting"
ARCHIVE_URL="https://github.com/${REPO}/releases/latest/download/agy-skills-setting.tar.gz"

TMP_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT INT TERM

echo "Downloading agy-skills-setting from latest GitHub release..."
curl -fsSL "$ARCHIVE_URL" -o "$TMP_DIR/agy-skills-setting.tar.gz"

mkdir -p "$TMP_DIR/extracted"
tar -xzf "$TMP_DIR/agy-skills-setting.tar.gz" -C "$TMP_DIR/extracted"

mkdir -p "$PLUGIN_DIR"

# Preserve existing user state and custom translation packs on upgrade.
BACKUP_DIR="$TMP_DIR/preserve"
mkdir -p "$BACKUP_DIR"

if [ -f "$PLUGIN_DIR/settings.json" ]; then
  cp -p "$PLUGIN_DIR/settings.json" "$BACKUP_DIR/settings.json"
fi
if [ -d "$PLUGIN_DIR/disabled-skills" ]; then
  cp -Rp "$PLUGIN_DIR/disabled-skills" "$BACKUP_DIR/disabled-skills"
fi
if [ -d "$PLUGIN_DIR/translations" ]; then
  mkdir -p "$BACKUP_DIR/translations"
  cp -Rp "$PLUGIN_DIR/translations/." "$BACKUP_DIR/translations/"
fi

# Replace plugin runtime files cleanly.
rm -rf "$PLUGIN_DIR/dist" "$PLUGIN_DIR/skills" "$PLUGIN_DIR/translations"
cp -Rp "$TMP_DIR/extracted/." "$PLUGIN_DIR/"

# Restore preserved user data (never overwrite user-added translation packs).
if [ -f "$BACKUP_DIR/settings.json" ]; then
  cp -p "$BACKUP_DIR/settings.json" "$PLUGIN_DIR/settings.json"
fi
if [ -d "$BACKUP_DIR/disabled-skills" ]; then
  rm -rf "$PLUGIN_DIR/disabled-skills"
  cp -Rp "$BACKUP_DIR/disabled-skills" "$PLUGIN_DIR/disabled-skills"
  # Keep a disabled plugin skill from reappearing in skills/.
  if [ -d "$PLUGIN_DIR/disabled-skills/agy-skills-setting-translation" ]; then
    rm -rf "$PLUGIN_DIR/skills/agy-skills-setting-translation"
  fi
fi
if [ -d "$BACKUP_DIR/translations" ]; then
  mkdir -p "$PLUGIN_DIR/translations"
  for f in "$BACKUP_DIR/translations"/*.json; do
    [ -f "$f" ] && cp -p "$f" "$PLUGIN_DIR/translations/"
  done
fi

echo "Installed agy-skills-setting to: $PLUGIN_DIR"
if ! command -v node >/dev/null 2>&1; then
  echo "Warning: 'node' was not found in PATH. Install Node.js to run this plugin."
fi
echo "Restart or reload Antigravity, then open 'Built-in Skills' from the left sidebar."
