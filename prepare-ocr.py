"""Fetch pinned runtime artifacts, checking their SHA-256 before unpacking."""
from pathlib import Path
import hashlib
import urllib.request
from zipfile import ZipFile

out = Path(__file__).resolve().parent / 'ocr'
out.mkdir(exist_ok=True)
def verified(name, url, sha256):
    dest = out / name
    if dest.exists() and hashlib.sha256(dest.read_bytes()).hexdigest() == sha256:
        return dest
    with urllib.request.urlopen(url, timeout=90) as r:
        raw = r.read()
    if hashlib.sha256(raw).hexdigest() != sha256:
        raise ValueError('SHA-256 mismatch: ' + name)
    dest.write_bytes(raw)
    return dest

aar = verified('ort.aar',
    'https://repo.maven.apache.org/maven2/com/microsoft/onnxruntime/onnxruntime-android/1.22.0/onnxruntime-android-1.22.0.aar',
    '04a4617a9c797cf49225595e45b5546081cb34c86ac817581141577d3b7dbfe2')
wheel = verified('models.zip',
    'https://files.pythonhosted.org/packages/ba/12/1e5497183bdbe782dbb91bad1d0d2297dba4d2831b2652657f7517bfc6df/rapidocr_onnxruntime-1.4.4-py3-none-any.whl',
    '971d7d5f223a7a808662229df1ef69893809d8457d834e6373d3854bc1782cbf')
verified('ThirdPartyNotices.txt',
    'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0/ThirdPartyNotices.txt',
    'e9e90971a8e75a9a8ac0c6412e29c1202d079998389915aa485f46c816c3b4cc')

with ZipFile(aar) as z:
    (out / 'classes.jar').write_bytes(z.read('classes.jar'))
    for name in z.namelist():
        if name.startswith('jni/') and name.endswith('.so'):
            dest = out / 'lib' / name[4:]
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(z.read(name))
with ZipFile(wheel) as z:
    for key in ('det', 'rec'):
        model = z.read('rapidocr_onnxruntime/models/ch_PP-OCRv4_' + key + '_infer.onnx')
        (out / (key + '.onnx')).write_bytes(model)
# The pinned recognition graph ends with a character metadata field.
alphabet = model.rsplit(b'character\x12\x89\xcd\x01', 1)[-1]
if len(alphabet.split(b'\n')) != 6623:
    raise ValueError('Unexpected character metadata')
(out / 'alphabet.txt').write_bytes(alphabet + b'\n ')
