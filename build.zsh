#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
dest="${1:-$PWD/build}"
mkdir -p "$dest"
dest="${dest:A}"
arch="${TIDE_ARCH:-$(uname -m)}"
case "$arch" in
  arm64|x86_64) ;;
  *) echo 'TIDE_ARCH must be arm64 or x86_64' >&2; exit 2 ;;
esac
# Asset generators execute on the build host. Only cross-compile the app.
flags=(-swift-version 5 -target "$arch-apple-macosx14.0")
extra=()
if [[ "${2:-}" = verify ]];then
  flags+=(-D VERIFY)
  extra+=(Tests/Verify.swift Tests/Cadence.swift)
else
  flags+=(-O)
fi
work=$(mktemp -d "$dest/prep.XXXXXX")
app="$work/听潮.app"; res="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$res/Web" "$res/Notices"
cp Info.plist "$app/Contents/"
if [[ "${2:-}" = verify ]];then
  plutil -replace CFBundleIdentifier -string local.tide.codexplayer.validation "$app/Contents/Info.plist"
fi
cp Web/*.js Web/*.css Assets/Coast.png "$res/Web/"
cp Notices/*.txt "$res/Notices/"
cp LICENSE "$res/Notices/Tingchao.txt"
# A file:// image cannot be bound directly as a WebGL texture in WKWebView.
# Bundle the unaltered JPEG locally. Only the Galaxy theme loads this script.
{
  printf '%s' 'supplyPanorama("data:image/jpeg;base64,'
  base64 -i Assets/eso0932a.jpg | tr -d '\r\n'
  printf '%s\n' '")'
} > "$res/Web/panorama.js"
if [[ ! -f "$dest/Surf.caf" || ! -f "$dest/Rain.caf" || Tools/Shore.swift -nt "$dest/Surf.caf" ]];then
  swiftc -O Tools/Shore.swift -o "$work/shore"
  "$work/shore" "$dest"
fi
cp Assets/Piano.m4a "$dest/Surf.caf" "$dest/Rain.caf" "$res/"
cp Web/*.html "$res/Web/"
if [[ ! -f "$dest/Luna.png" || Tools/Luna.swift -nt "$dest/Luna.png" ]]; then
  swiftc -O Tools/Luna.swift -o "$work/moon"
  "$work/moon" "$dest/Luna.png"
fi
cp "$dest/Luna.png" "$res/Web/"
if [[ ! -f "$dest/Tide.icns" || Tools/Icon.swift -nt "$dest/Tide.icns" ]];then
  mkdir "$work/Tide.iconset"
  swift Tools/Icon.swift "$work/Tide.iconset"
  iconutil -c icns "$work/Tide.iconset" -o "$dest/Tide.icns"
fi
cp "$dest/Tide.icns" "$res/"
swiftc $flags Sources/*.swift Vendor/Barbeat/*.swift $extra -o "$app/Contents/MacOS/Tide"
[[ "$(lipo -archs "$app/Contents/MacOS/Tide")" = "$arch" ]]
codesign -s - --force --timestamp=none "$app"
codesign --verify --strict "$app"
if [[ -d "$dest/听潮.app" ]];then
  mv "$dest/听潮.app" "$work/previous.build-copy"
fi
mv "$app" "$dest/听潮.app"
echo "$dest/听潮.app"
