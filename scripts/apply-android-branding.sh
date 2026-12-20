#!/usr/bin/env bash
set -euo pipefail

# Applies the exact uploaded YouTime clock logo verbatim to all Android launcher
# densities and adds required camera/mic/internet permissions for YouTime.

ICON_SRC="public/icons/icon-512.png"
MASKABLE_SRC="public/icons/icon-maskable-512.png"
RES_DIR="android/app/src/main/res"

if [ ! -f "$ICON_SRC" ] || [ ! -f "$MASKABLE_SRC" ]; then
  echo "ERROR: Missing YouTime icon assets in public/icons/" >&2
  exit 1
fi

if command -v magick >/dev/null 2>&1; then
  IM_CMD="magick"
elif command -v convert >/dev/null 2>&1; then
  IM_CMD="convert"
else
  echo "ERROR: ImageMagick (magick/convert) is required." >&2
  exit 1
fi

# Generate launcher icons for every Android density
declare -A LEGACY_SIZES=(
  ["mipmap-mdpi"]=48
  ["mipmap-hdpi"]=72
  ["mipmap-xhdpi"]=96
  ["mipmap-xxhdpi"]=144
  ["mipmap-xxxhdpi"]=192
)

declare -A FOREGROUND_SIZES=(
  ["mipmap-mdpi"]=108
  ["mipmap-hdpi"]=162
  ["mipmap-xhdpi"]=216
  ["mipmap-xxhdpi"]=324
  ["mipmap-xxxhdpi"]=432
)

for dir in "${!LEGACY_SIZES[@]}"; do
  size="${LEGACY_SIZES[$dir]}"
  mkdir -p "$RES_DIR/$dir"
  "$IM_CMD" "$ICON_SRC" -filter Lanczos -resize "${size}x${size}!" -strip "PNG32:$RES_DIR/$dir/ic_launcher.png"
  "$IM_CMD" "$ICON_SRC" -filter Lanczos -resize "${size}x${size}!" -strip "PNG32:$RES_DIR/$dir/ic_launcher_round.png"
done

for dir in "${!FOREGROUND_SIZES[@]}"; do
  size="${FOREGROUND_SIZES[$dir]}"
  mkdir -p "$RES_DIR/$dir"
  "$IM_CMD" "$MASKABLE_SRC" -filter Lanczos -resize "${size}x${size}!" -strip "PNG32:$RES_DIR/$dir/ic_launcher_foreground.png"
done

# Pure black adaptive icon background matching the uploaded logo frame
mkdir -p "$RES_DIR/values"
cat > "$RES_DIR/values/ic_launcher_background.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#000000</color>
</resources>
XML

# Keep status bar black with crisp icons and prevent top overlap on Android 15+
cat > "$RES_DIR/values/styles.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <item name="colorPrimary">#7C3AED</item>
        <item name="colorPrimaryDark">#000000</item>
        <item name="colorAccent">#A855F7</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowBackground">#000000</item>
        <item name="android:statusBarColor">#000000</item>
        <item name="android:navigationBarColor">#000000</item>
        <item name="android:windowLightStatusBar">false</item>
        <item name="android:windowOptOutEdgeToEdgeEnforcement">true</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:windowBackground">@drawable/splash</item>
        <item name="android:statusBarColor">#000000</item>
        <item name="android:navigationBarColor">#000000</item>
    </style>
</resources>
XML

# Pure black splash screens with exact centered YouTime clock logo
mkdir -p "$RES_DIR/drawable"
"$IM_CMD" "$ICON_SRC" -filter Lanczos -resize 360x360 -gravity center -background "#000000" -extent 1080x1920 -strip "PNG32:$RES_DIR/drawable/splash.png"
for splash_dir in "$RES_DIR"/drawable-port-* "$RES_DIR"/drawable-land-*; do
  if [ -d "$splash_dir" ]; then
    "$IM_CMD" "$ICON_SRC" -filter Lanczos -resize 360x360 -gravity center -background "#000000" -extent 1080x1920 -strip "PNG32:$splash_dir/splash.png"
  fi
done

# Ensure camera, microphone, vibration, and network permissions for Clips/Chat/Voice/Live
MANIFEST="android/app/src/main/AndroidManifest.xml"
if [ -f "$MANIFEST" ]; then
  python3 - "$MANIFEST" <<'PY'
import sys
path = sys.argv[1]
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

perms = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '<uses-permission android:name="android.permission.VIBRATE" />',
]

insert_block = []
for p in perms:
    if p not in content:
        insert_block.append('    ' + p)

if insert_block:
    marker = '</manifest>'
    if marker in content:
        content = content.replace(marker, '\n'.join(insert_block) + '\n' + marker, 1)
        with open(path, 'w', encoding='utf-8') as f:
            f.write(content)
PY
fi

echo "YouTime Android branding & permissions applied successfully."
