# Songmo Ledger · 松墨账簿

[简体中文](README.md) · **English** · **[Try the Playground](https://haowen-xiao.github.io/SongmoLedger/#en)**

Manage contracts, invoices, payments and expenses by project on Android. Records and attachments stay on the device. Day-to-day use requires no server. The app runs on Android 8 or later with a recent Android System WebView. The app interface is in Chinese.

On Overview, tap the layout icon next to Search to choose Standard (标准) or Compact (紧凑). Compact reduces spacing while keeping font sizes and page order. Android remembers the choice locally. It is excluded from ledger backups.

## Try a shared purchase

Open the [Playground](https://haowen-xiao.github.io/SongmoLedger/#en). In Overview (总览), scroll to the Sankey diagram (供货流向桑基图) and select either ribbon from 网络设备集采. The school project takes ¥35,000 of a ¥50,000 purchase and the exhibition project takes ¥15,000. Use Contracts (合同) to switch between purchases and sales, or Projects (项目) to compare margins.

The demo uses fictional records. Refresh the page or select **Reset demo** to start over. Please keep real data out of the demo. Files, voice input, calendar integration and cloud AI require the Android app.

To run the demo locally with Node.js, run `npm ci` and `node playground/build.cjs` from the repository root. Open `build/playground/index.html` in a browser.

## Working with the ledger

1. Add customers and suppliers under 单位. A company can have both roles.
2. Assign each project a customer, then link its sales contracts and suppliers. Allocate a purchase across projects by amount. Record invoices and payments against the contract.
3. Enter expenses and installment dates. Filter the overview by project start date. The Sankey diagram shows purchase allocations on the left and sales values on the right. Click a ribbon or node for details.
4. Fill a new record by typing, dictating or importing a file. When sharing a single file from Android, choose a record type or attach the original to an existing record. The WeChat shortcut opens WeChat. Share the file back from its chat menu if your version and file permissions allow it.

## Data and privacy

- Export one **unencrypted ZIP** from Overview. It contains saved records and linked files. Keep it secure. Restoring replaces the ledger. Uninstalling the app or clearing storage removes local data. Each attachment can be up to 100 MB.
- Each save verifies a local mirror and retains up to 12 previous versions. Open 数据与备份 → 查看本机历史版本 to undo mistakes. If integrity checks fail, normal writes stop until recovery from history or ZIP. Versions share attachments. The JSON ledger is limited to 16 MiB. Keep multiple verified ZIPs securely off the phone. There is no automatic cloud backup.
- The original package ID `cn.weiye.ledger` and archive entry names preserve compatibility. In-place upgrades require the same signing key. Verify a backup before switching signatures.
- On-device OCR reads images and the first three pages of PDFs. The app also extracts DOCX body text and UTF-8 text files. Review suggestions before saving.
- System dictation may use the network. Optional cloud extraction requires a Chat Completions-compatible HTTPS endpoint, model and API key. Only the reviewed text and field definitions are sent after confirmation. The key stays in process memory. Keep credentials out of the repository.
- You can add reminders to the system calendar. Backups exclude calendar events, unsaved changes and unlinked files.

## Build the Android app

Use JDK 17, Android SDK Platform 35, Build Tools 35.0.0, Node.js 24, Python 3.9+ and zip. The first build downloads dependencies. The preparation script verifies SHA-256 hashes for the OCR runtime and models.

```bash
npm ci
python3 prepare-ocr.py
export ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
export BT="$ANDROID_HOME/build-tools/35.0.0"
# Set KEYSTORE and KEYPASS for a local keystore with one private key entry.
bash build.sh
```

The build produces `build/SongmoLedger-2.4.1.apk`. The repository excludes signing credentials, real ledger data, attachments and API keys.

## Tests

```bash
node bundle.cjs
node test.cjs
node project-test.cjs
node flow-test.cjs
node smart-test.cjs
node playground/test.cjs
```

Run `node layout-test.cjs` to check both densities at nine viewport sizes. It defaults to Chrome on macOS. Set `CHROME` to your browser executable on other systems.

The archive tests also require `org.json:json:20240303`. Set `JSON_JAR` to its JAR path.

```bash
mkdir -p build/archive-test
javac -cp "$JSON_JAR" -d build/archive-test Archive.java LedgerStore.java ArchiveTest.java LedgerStoreTest.java
java -cp "build/archive-test:$JSON_JAR" cn.weiye.ledger.ArchiveTest
java -cp "build/archive-test:$JSON_JAR" cn.weiye.ledger.LedgerStoreTest
node stress-test.cjs
```

## Credits and license

[Qiheng ERP](https://github.com/qingyu6688/qiheng-erp) informed the early prototype. Its icon and validation helper have been removed. [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), [RapidOCR](https://github.com/RapidAI/RapidOCR) and [ONNX Runtime](https://github.com/microsoft/onnxruntime) provide models and runtime components for local OCR.

Original code and artwork are released under the [MIT License](LICENSE). Dependencies retain their respective licenses. See [third-party notices](THIRD_PARTY.md).
