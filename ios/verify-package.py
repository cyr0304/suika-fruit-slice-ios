import argparse
import json
import plistlib
from pathlib import Path
import zipfile

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('ipa', nargs='?')
parser.add_argument('--source-only', action='store_true')
args = parser.parse_args()
assert (root / 'build-unsigned.sh').is_file(), 'Cloud build entry script is missing'
info = plistlib.loads((root / 'Suika/Info.plist').read_bytes())
assert info['CFBundlePackageType'] == 'APPL'
assert info['CFBundleIdentifier'] == '$(PRODUCT_BUNDLE_IDENTIFIER)'
privacy = plistlib.loads((root / 'Suika/PrivacyInfo.xcprivacy').read_bytes())
assert privacy['NSPrivacyTracking'] is False
game = root / 'Suika/Game'
for name in ['index.html', 'game.js', 'core.js', 'recording.js', 'ios.css', 'vendor/three.module.min.js', 'vendor/THREE-LICENSE.txt']:
    assert (game / name).is_file(), name
assert '水果派对' in (game / 'index.html').read_text(encoding='utf-8')
assert 'fruitParty' in (game / 'core.js').read_text(encoding='utf-8')
assert 'suikaIOS?.exportFile' in (game / 'recording.js').read_text(encoding='utf-8')
assert not list(root.rglob('*.p12')) and not list(root.rglob('*.mobileprovision'))
if args.source_only:
    print('Source/plist/asset checks passed. This is not an Xcode compilation or device test.')
else:
    assert args.ipa, 'IPA path required'
    with zipfile.ZipFile(args.ipa) as archive:
        assert archive.testzip() is None
        prefix = 'Payload/Suika.app/'
        binary = archive.read(prefix + 'Suika')
        assert len(binary) > 4096 and binary[:4] in [b'\xcf\xfa\xed\xfe', b'\xca\xfe\xba\xbe', b'\xbe\xba\xfe\xca', b'\xca\xfe\xba\xbf'], 'Missing compiled Mach-O executable'
        packaged = plistlib.loads(archive.read(prefix + 'Info.plist'))
        assert packaged['CFBundleIdentifier'] == 'com.suika.fruitslice'
        assert packaged['CFBundleShortVersionString'] == '1.3.0'
        assert archive.read(prefix + 'Game/game.js') == (game / 'game.js').read_bytes()
        assert archive.read(prefix + 'Game/recording.js') == (game / 'recording.js').read_bytes()
        assert not any(n.endswith(('.p12', '.jks', '.keystore')) for n in archive.namelist())
    print(json.dumps({'compiledAppPresent': True, 'archiveValid': True, 'signedForInstallation': False, 'deviceTested': False}))
