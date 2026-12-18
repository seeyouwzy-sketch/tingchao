#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
for js in Web/*.js; do node --check "$js"; done
node Tests/flow.cjs
node Tests/motion.cjs

# Keep test bundles and analysis fixtures separate from distribution builds.
dest="$PWD/build/tests"
mkdir -p "$dest"
flags=(-swift-version 5)
swiftc $flags Sources/Session.swift Sources/ActiveConversation.swift Tests/SelectionTests.swift -o "$dest/selection"
swiftc $flags Sources/Session.swift Tests/ReaderTests.swift -o "$dest/reader"
swiftc $flags Vendor/Barbeat/*.swift Sources/Music{Analysis,Tap,Follower}.swift Tests/MusicTests.swift -o "$dest/music"
for suite in selection reader music; do "$dest/$suite"; done

# Render the resources from this build in an offscreen WKWebView.
TIDE_ARCH="$(uname -m)" ./build.zsh "$dest"
swift Tests/VisibilityTests.swift "$dest/听潮.app"
