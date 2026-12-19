"""Fetch the offline Mandarin recognizer, verifying archives before packaging."""
from pathlib import Path
from zipfile import ZipFile
import hashlib
import urllib.request

out = Path(__file__).resolve().parent / 'voice'
out.mkdir(exist_ok=True)
maven = 'https://repo.maven.apache.org/maven2/'

def verified(name, url, digest):
    target = out / name
    if not target.exists() or hashlib.sha256(target.read_bytes()).hexdigest() != digest:
        with urllib.request.urlopen(url, timeout=180) as response:
            raw = response.read()
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError('SHA-256 mismatch for ' + name)
        target.write_bytes(raw)
    return target

verified('model.zip', 'https://alphacephei.com/vosk/models/vosk-model-small-cn-0.22.zip',
         '3af8b0e7e0f835ae9d414ce5df580237a3cfb08d586c9fbbb0f7ff29ad5b14ba')
libs = [
    verified('vosk.aar', maven+'com/alphacephei/vosk-android/0.3.75/vosk-android-0.3.75.aar',
             'ab2f8b91ac8051561aa325546b35fed9a68b36b8121bac5c6fb927525c4adfad'),
    verified('jna.aar', maven+'net/java/dev/jna/jna/5.18.1/jna-5.18.1.aar',
             '7f053e3ec99e14dd71259c82c1c8a02738d64a13c31226b2acc170f3060951e0')
]
for lib in libs:
    with ZipFile(lib) as z:
        lib.with_suffix('.jar').write_bytes(z.read('classes.jar'))
        for name in z.namelist():
            if name.startswith('jni/') and name.endswith('.so') and name.split('/')[1] in (
                    'arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64'):
                dest = out / 'lib' / name[4:]
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(z.read(name))
