#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [ "$(uname -s)" != Darwin ]; then
  echo 'This build requires a macOS runner with Xcode. No IPA was generated.' >&2
  exit 1
fi
command -v xcodebuild >/dev/null
xcodebuild -version
plutil -lint Suika/Info.plist Suika/PrivacyInfo.xcprivacy Suika.xcodeproj/project.pbxproj
python3 verify-package.py --source-only
mkdir -p build
xcodebuild -project Suika.xcodeproj -scheme Suika -configuration Release \
  -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath build/DerivedData \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build | tee build/xcodebuild.log
app='build/DerivedData/Build/Products/Release-iphoneos/Suika.app'
test -f "$app/Suika"
if [ -e build/Payload ]; then
  echo 'Refusing to reuse an existing Payload. Start with a fresh build directory.' >&2
  exit 1
fi
mkdir build/Payload
ditto "$app" build/Payload/Suika.app
ipa='Suika-1.3.0-unsigned.ipa'
(cd build && /usr/bin/zip -q -r "$ipa" Payload)
python3 verify-package.py "build/$ipa"
shasum -a 256 "build/$ipa" > build/CHECKSUMS.sha256
printf '%s\n' 'Unsigned IPA generated. Requires signing before installation. Not App Store/TestFlight ready.'
