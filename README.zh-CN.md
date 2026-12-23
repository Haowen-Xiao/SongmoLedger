# 松墨账簿 · Songmo Ledger

**简体中文** · [English](README.md) · **[在线体验 Playground](https://haowen-xiao.github.io/SongmoLedger/)**

在 Android 手机上按项目管理合同、发票和收付款。业务记录和附件保存在本机，日常使用不需要服务器。支持 Android 8 及以上版本，建议使用较新的 Android System WebView。

打开「总览 → 右上角设置 → 页面排版」，可在「标准」与「紧凑」之间切换。紧凑模式缩小留白，保留字号和页面顺序。安卓端会记住选择，偏好不随账本导出。

## 安装与更新

从 [GitHub Releases](https://github.com/Haowen-Xiao/SongmoLedger/releases/latest) 下载签名 APK。2.5.2 及更早版本请先备份，再直接覆盖安装，切勿卸载或清除存储。

从 2.6.0 起，每次冷启动向 GitHub 检查一次正式版，也可在「设置 → 检查更新」手动检查。请求不包含账本、附件或助手密钥。只有主动选择下载才会获取 APK。应用核对大小、SHA-256、包名、版本和签名后交给系统确认安装。如果系统要求允许此来源安装应用，可在安装后关闭权限。

发布维护者需递增 versionCode，并使用原签名密钥。正式发布标签为 `vX.Y.Z`，附件为 `SongmoLedger-X.Y.Z.apk`，GitHub API 必须返回 SHA-256。自行签名的构建无法直接使用官方签名包升级。

## 先试一笔共用采购

打开 [Playground](https://haowen-xiao.github.io/SongmoLedger/)，在「总览 → 图表统计 → 供货流向桑基图」点选「网络设备集采」的流带。5 万元合同中，书院项目分到 3.5 万元，展厅项目分到 1.5 万元。你还可以在「合同」切换采购和销售，或在「项目」查看各自毛利。

演示使用虚构数据，刷新页面或点击「重置演示」即可还原。请勿输入真实资料。文件、语音、日历与云端 AI 仅在安卓端可用。

本地体验只需要 Node.js，在仓库根目录运行 `npm ci` 和 `node playground/build.cjs`，然后用浏览器打开 `build/playground/index.html`。

## 使用

1. 建立客户和供应商档案，同一单位可以兼具两种身份。
2. 创建项目并绑定客户，添加销售合同和采购供应商。采购合同可按金额分给多个项目，发票和实际收付款归入合同。
3. 在项目中登记杂费。在合同详情的「回款计划」或「付款计划」里按金额或比例预约，点对应计划确认收付款。已到账或已付款时可直接新建已结清计划。合同旧结款日仅保留在备份中，不再生成提醒。比例按项目份额或未分配部分计算，保存时固定为金额。具体日期可加入系统日历，时间说明列在「待定日期」。每笔新流水只计入选定计划，旧版未关联流水保留原抵扣顺序。总览按立项日期筛选，供货流向图显示采购份额与对应项目的销售额。点流带或节点查看详情。
4. 在新建表单中选择语音、文字或导入识别。也可通过安卓分享单份文件，先选记录类型或只作为附件。微信入口打开微信后，需从聊天里手动分享回来，具体菜单和文件权限取决于微信版本。

## 松墨助手

- 从总览进入助手，直接点「帮我检查账本」或输入「今年哪个客户利润最高？」。「关键词查账」与快捷查询使用固定规则，无需 API 或本地大模型，可用「」标注要查的名称或编号。请核对结果注明的对象、日期和计算范围。
- 客户毛利按立项时间汇总项目，扣除已分配采购和杂费。查合同按签订日期，发票按开票日期，到期按约定结款日。「已付未足额收票」用每份采购合同已付款减已收票的正差，供人工复核。
- 在「设置 → 松墨助手 · API」填写完整 HTTPS 接口、文字模型名称和密钥。支持 Chat Completions 与 Responses。查账和智能填写共用配置。密钥使用 Android Keystore 加密保存，支持移除，不随账本导出。视觉模型与文字模型使用同一接口，支持看图的模型可在两栏填写相同名称。
- 点「问 AI」并确认后发送问题和固定工具说明。问题本身可能包含敏感信息。助手不发送账本、原件或本机计算结果。只接受限定的查询指令，计算和试算在本机完成。模型可能误解意图，结果可点开核查。在线演示只提供关键词和快捷查账。

## 数据与隐私

- 「设置 → 应用锁」可开启系统验证，后台返回后点屏幕解锁。Android 11 起使用系统强生物识别或锁屏密码，旧系统使用锁屏密码。应用锁限制截屏，不加密本机数据。请保留系统锁屏凭据。
- 「设置 → 数据与备份 → 备份账本」可选单文件加密备份 `.smbak`。请保留多份异地副本，密码单独保存，遗忘后无法找回。该格式在完整 ZIP 外使用 PBKDF2-HMAC-SHA256（600,000 次、随机 32 字节盐）与 AES-256-GCM 分块认证，结尾也校验。旧版无法读取该格式。
- 预览备份会使用应用私有缓存暂存内容。可比较记录差异、搜索并抽查附件，退出后清理临时文件。使用其他应用查看原件时对方会获得该文件的读取权限。从备份恢复需重新选择文件并确认。
- 新建单据时会检查编号、金额、日期和已有附件校验值。疑似重复可核对后继续，发票号码必须唯一。旧附件尚无校验值时无法按内容匹配。


- 总览可导出单个**未加密 ZIP**，包含已保存记录和关联的原始附件。妥善保管备份。恢复会替换现有数据，卸载或清除存储会删除本机数据。单个附件上限 100 MB。
- 每次保存会校验并保留当前副本和最多 12 个历史版本。误删时进入「数据与备份 → 找回之前的记录」。主账本校验失败后暂停写入，可选择历史版本或导入 ZIP。历史版本共用附件，账本记录上限为 16 MiB。请定期将已核验的 ZIP 另存到手机之外的安全位置，保留多份。应用不会自动上传。
- 为保持覆盖升级与备份兼容性，保留历史包名 cn.weiye.ledger 和压缩包内部数据文件名。只有相同签名才能覆盖安装。换签名前请先备份并验证恢复。
- 本机 OCR 读取图片及 PDF 前三页和末页，也支持 DOCX 正文、表格与 UTF-8 TXT。文件按合同、发票、回单、费用单、单位或项目资料匹配表单字段。核对页列出原文依据，冲突的字段需手动确认。请一次导入一份单据，核对无误后再保存。
- 在新建表单中点「语音或文字填写 → 语音输入」，允许麦克风后等到显示「正在听写」再说话，点「完成听写」核对文字。普通话听写使用内置 Vosk 模型，不依赖系统语音服务或 API。每段最多 60 秒，音频仅在内存中处理，离开前台将取消。首次识别请预留至少 100 MB 可用空间。拒绝权限后可以从提示进入应用设置。
- 已配置视觉模型时，图片与 PDF 优先由模型直接看图。确认后发送整张图片或 PDF 前三页和末页的图像，最多四页，以及补充说明。只有文字模型时，先在手机提取文字，可删改后再发送。不会发送其他账本记录。保留本机提取选项，结果须核对后填入，最终手动保存。
- 提醒可手动加入系统日历。日历、未保存的内容和无关联文件不随备份导出。

## 从源码构建

需要 JDK 17、Android SDK Platform 35、Build Tools 35.0.0、Node.js 24、Python 3.9+ 和 zip。首次构建需联网下载依赖。脚本校验 OCR 和语音依赖的 SHA-256。构建时会自动执行 `prepare-voice.py`。

```bash
npm ci
python3 prepare-ocr.py
export ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
export BT="$ANDROID_HOME/build-tools/35.0.0"
# 配置本地签名库路径 KEYSTORE 和口令 KEYPASS，使用单个私钥条目
bash build.sh
```

产物位于 build/SongmoLedger-2.7.4.apk。签名密钥、真实业务记录、附件和 API 密钥均不包含在仓库中。

## 测试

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

运行 `node layout-test.cjs` 可检查两种排版下的 9 种屏幕尺寸。默认使用 macOS 的 Chrome，其他系统请设置 `CHROME` 为浏览器可执行文件路径。

备份测试另需 org.json:json:20240303。将其 JAR 路径设为 JSON_JAR 后运行以下命令。

```bash
mkdir -p build/archive-test
javac -cp "$JSON_JAR" -d build/archive-test Archive.java LedgerStore.java ArchiveTest.java LedgerStoreTest.java Vault.java VaultTest.java
java -cp "build/archive-test:$JSON_JAR" cn.weiye.ledger.ArchiveTest
java -cp "build/archive-test:$JSON_JAR" cn.weiye.ledger.LedgerStoreTest
java -cp "build/archive-test:$JSON_JAR" cn.weiye.ledger.VaultTest
node stress-test.cjs
```

## 来源与授权

感谢 [柒衡 ERP](https://github.com/qingyu6688/qiheng-erp) 为早期原型提供参考。该版本已移除早期使用的柒衡图标和校验函数。感谢 [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)、[RapidOCR](https://github.com/RapidAI/RapidOCR) 和 [ONNX Runtime](https://github.com/microsoft/onnxruntime) 提供本机文字识别所需模型和运行库。

原创代码与图标以 [MIT](LICENSE) 许可发布。第三方依赖沿用各自许可，详见 [来源与第三方许可](THIRD_PARTY.md)。
