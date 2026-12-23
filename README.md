# Songmo Ledger · 松墨账簿

[简体中文](README.zh-CN.md) · **English** · **[Try the Playground](https://haowen-xiao.github.io/SongmoLedger/#en)**

Manage contracts, invoices, payments and expenses by project on Android. Records and attachments stay on the device. Day-to-day use requires no server. The app runs on Android 8 or later with a recent Android System WebView. The app interface is in Chinese.

On Overview, open Settings (设置) → 页面排版 to choose Standard (标准) or Compact (紧凑). Compact reduces spacing while keeping font sizes and page order. Android remembers the choice locally. It is excluded from ledger backups.

## Installation and updates

Download the signed APK from [GitHub Releases](https://github.com/Haowen-Xiao/SongmoLedger/releases/latest). For versions up to 2.5.2, back up first and install over the existing app. Do not uninstall or clear storage.

Starting with 2.6.0, the app checks GitHub for a stable release once per cold launch and on demand in Settings (设置 → 检查更新). Requests exclude ledger data, attachments and API keys. Downloads require your approval. The app verifies size, SHA-256, package, version and signing certificate before Android asks you to confirm installation. You may revoke installation permission afterwards.

Maintainers must increment versionCode, use the original signing key and publish a stable `vX.Y.Z` release with a `SongmoLedger-X.Y.Z.apk` asset and SHA-256 digest in the GitHub API. Builds signed with a different key cannot install the official update in place.

## Try a shared purchase

Open the [Playground](https://haowen-xiao.github.io/SongmoLedger/#en). In Overview (总览), scroll to the Sankey diagram (供货流向桑基图) and select either ribbon from 网络设备集采. The school project takes ¥35,000 of a ¥50,000 purchase and the exhibition project takes ¥15,000. Use Contracts (合同) to switch between purchases and sales, or Projects (项目) to compare margins.

The demo uses fictional records. Refresh the page or select **Reset demo** to start over. Please keep real data out of the demo. Files, voice input, calendar integration and cloud AI require the Android app.

To run the demo locally with Node.js, run `npm ci` and `node playground/build.cjs` from the repository root. Open `build/playground/index.html` in a browser.

## Working with the ledger

1. Add customers and suppliers under 单位. A company can have both roles.
2. Assign each project a customer, then link its sales contracts and suppliers. Allocate a purchase across projects by amount. Record invoices and payments against the contract.
3. Enter expenses. Confirm payments against an installment or create an already settled installment. Schedule installments in contract details by amount or percentage of the project share or unallocated balance. Amounts are fixed when saved. Legacy contract dates do not trigger payment reminders. Dated payments can be added to the calendar. Text conditions appear separately. New payments apply only to the selected installment. Filter the overview by project start date. The Sankey diagram shows purchase allocations on the left and sales values on the right. Click a ribbon or node for details.
4. Fill a new record by typing, dictating or importing a file. When sharing a single file from Android, choose a record type or attach the original to an existing record. The WeChat shortcut opens WeChat. Share the file back from its chat menu if your version and file permissions allow it.

## Read-only assistant

- Open 松墨助手 from Overview. Try 帮我检查账本 for a local review. Keyword and shortcut queries use fixed rules offline. Only 问 AI calls a language model via the configured API. Enclose names in 「」 to specify a filter. Check the period and scope on the result card. Tap an entry to inspect its source.
- Project margins group by start date, net of allocated purchases and expenses. Contracts use signing dates, invoices use issue dates, and due items use settlement dates. Invoice gaps compare amounts paid with invoices received per purchase contract.
- In 设置 → 松墨助手 · API, enter a full HTTPS Chat Completions or Responses endpoint, text model ID and key. The assistant and document extractor share this configuration. The key is encrypted with Android Keystore and excluded from backups. Add an optional vision model ID on the same endpoint. If your text model supports images, use its ID in both fields.
- Cloud parsing requires confirmation per question. Only the question and fixed tool instructions are sent. The question may contain private information. The app validates a restricted query plan and computes results locally. Check the interpretation before relying on the answer. The playground supports local queries only.

## Data and privacy

- Enable 应用锁 in Settings for strong system biometrics or device credentials on Android 11+, and device credentials on older versions. Tap to unlock on return from the background. Screen capture is restricted while enabled. This does not encrypt on-device data.
- Settings → 数据与备份 supports encrypted `.smbak` files. Keep the password separately. Lost passwords cannot be recovered. The complete ZIP is wrapped using PBKDF2-HMAC-SHA256 (600,000 iterations, random 32-byte salt) and chunked AES-256-GCM with an authenticated end marker. Earlier app versions cannot import this format.
- 预览备份 checks the backup in private temporary storage. Compare records and inspect original attachments before choosing a separate restore. An external viewer receives read access to the chosen file. Closing the preview removes temporary files.
- Possible duplicates are flagged by reference, amount, date and available file hashes. Check before proceeding. Invoice numbers remain unique. Legacy files without hashes cannot be compared by content.


- Export one **unencrypted ZIP** from Overview. It contains saved records and linked files. Keep it secure. Restoring replaces the ledger. Uninstalling the app or clearing storage removes local data. Each attachment can be up to 100 MB.
- Each save verifies a local mirror and retains up to 12 previous versions. Open 数据与备份 → 找回之前的记录 to undo mistakes. If integrity checks fail, normal writes stop until recovery from history or ZIP. Versions share attachments. The JSON ledger is limited to 16 MiB. Keep multiple verified ZIPs securely off the phone. There is no automatic cloud backup.
- The original package ID `cn.weiye.ledger` and archive entry names preserve compatibility. In-place upgrades require the same signing key. Verify a backup before switching signatures.
- On-device OCR reads images and the first three and last pages of PDFs. DOCX text, tables and UTF-8 TXT are also supported. Import one document at a time. Review source snippets and resolve conflicts before saving contract, invoice, payment, expense, company or project fields.
- In a new form, choose 语音或文字填写 → 语音输入. Grant microphone access, wait for 正在听写 and tap 完成听写 to transcribe. Mandarin dictation runs offline with Vosk. Audio stays in memory for up to 60 seconds of recording and the subsequent transcription. Leaving the foreground cancels dictation. Allow 100 MB of free space for first use. Review names and numbers before applying.
- With a vision model, confirm before sending a re-encoded image or PDF pages (first three and last, up to four) and any notes. With a text model, review or redact the extracted text before sending it. Other ledger records stay local. Confirm suggested fields before saving. You can always choose local extraction.
- You can add reminders to the system calendar. Backups exclude calendar events, unsaved changes and unlinked files.

## Build the Android app

Use JDK 17, Android SDK Platform 35, Build Tools 35.0.0, Node.js 24, Python 3.9+ and zip. The first build downloads dependencies. The preparation script verifies SHA-256 hashes for the OCR and voice dependencies. The build runs `prepare-voice.py` automatically.

```bash
npm ci
python3 prepare-ocr.py
export ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
export BT="$ANDROID_HOME/build-tools/35.0.0"
# Set KEYSTORE and KEYPASS for a local keystore with one private key entry.
bash build.sh
```

The build produces `build/SongmoLedger-2.7.4.apk`. The repository excludes signing credentials, real ledger data, attachments and API keys.

## Tests

```bash
node bundle.cjs
node test.cjs
node project-test.cjs
node flow-test.cjs
node smart-test.cjs
node document-test.cjs
node safety-test.cjs
node playground/test.cjs
```

Run `node layout-test.cjs` to check both densities at nine viewport sizes. It defaults to Chrome on macOS. Set `CHROME` to your browser executable on other systems.

The archive tests also require `org.json:json:20240303`. Set `JSON_JAR` to its JAR path.

```bash
mkdir -p build/archive-test
javac -cp "$JSON_JAR" -d build/archive-test Archive.java LedgerStore.java ArchiveTest.java LedgerStoreTest.java Vault.java VaultTest.java
java -cp "build/archive-test:$JSON_JAR" cn.weiye.ledger.ArchiveTest
java -cp "build/archive-test:$JSON_JAR" cn.weiye.ledger.LedgerStoreTest
java -cp "build/archive-test:$JSON_JAR" cn.weiye.ledger.VaultTest
node stress-test.cjs
```

## Credits and license

[Qiheng ERP](https://github.com/qingyu6688/qiheng-erp) informed the early prototype. Its icon and validation helper have been removed. [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), [RapidOCR](https://github.com/RapidAI/RapidOCR) and [ONNX Runtime](https://github.com/microsoft/onnxruntime) provide models and runtime components for local OCR.

Original code and artwork are released under the [MIT License](LICENSE). Dependencies retain their respective licenses. See [third-party notices](THIRD_PARTY.md).
