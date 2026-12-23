#!/bin/bash
set -eu
cd "$(dirname "$0")"
: "${ANDROID_JAR:?}" "${BT:?}" "${KEYSTORE:?}" "${KEYPASS:?}"
mkdir -p build/classes
python3 prepare-voice.py
node bundle.cjs
cp ocr/*.onnx ocr/alphabet.txt build/static/
cp voice/model.zip build/static/mandarin.zip
cat THIRD_PARTY.md notices/JNA.txt notices/ORT.txt notices/Paddle.txt notices/Rapid.txt ocr/ThirdPartyNotices.txt >> build/static/LICENSE.txt
"$BT/aapt2" compile --dir res -o build/resources.zip
"$BT/aapt2" link -I "$ANDROID_JAR" -A build/static --manifest AndroidManifest.xml -o build/app.apk build/resources.zip
javac -encoding UTF-8 --release 8 -classpath "$ANDROID_JAR:ocr/classes.jar:voice/vosk.jar:voice/jna.jar" -d build/classes Main.java ModelIO.java Updater.java ReleaseInfo.java VoiceInput.java Vault.java ScreenGate.java AgentConfig.java Reader.java Files.java LedgerStore.java Archive.java
"$BT/d8" --min-api 26 --lib "$ANDROID_JAR" --output build ocr/classes.jar voice/vosk.jar voice/jna.jar build/classes/cn/weiye/ledger/*.class
(cd build && zip -q app.apk classes.dex)
(cd ocr && zip -qr ../build/app.apk lib)
(cd voice && zip -qr ../build/app.apk lib)
"$BT/zipalign" -f 4 build/app.apk build/aligned.apk
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --out build/SongmoLedger-2.7.4.apk build/aligned.apk
"$BT/apksigner" verify --verbose build/SongmoLedger-2.7.4.apk
