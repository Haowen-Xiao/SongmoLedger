# 松墨账簿 · Songmo Ledger

**简体中文** · [English](README.en.md) · **[在线体验 Playground](https://haowen-xiao.github.io/SongmoLedger/)**

在 Android 手机上按项目管理合同、发票和收付款。业务记录和附件保存在本机，日常使用不需要服务器。支持 Android 8 及以上版本，建议使用较新的 Android System WebView。

总览右上角点搜索左侧的排版图标，可在「标准」与「紧凑」之间切换。紧凑模式缩小留白，保留字号和页面顺序。安卓端会记住选择，偏好不随账本导出。

## 先试一笔共用采购

打开 [Playground](https://haowen-xiao.github.io/SongmoLedger/)，在「总览 → 图表统计 → 供货流向桑基图」点选「网络设备集采」的流带。5 万元合同中，书院项目分到 3.5 万元，展厅项目分到 1.5 万元。你还可以在「合同」切换采购和销售，或在「项目」查看各自毛利。

演示使用虚构数据，刷新页面或点击「重置演示」即可还原。请勿输入真实资料。文件、语音、日历与云端 AI 仅在安卓端可用。

本地体验只需要 Node.js，在仓库根目录运行 `npm ci` 和 `node playground/build.cjs`，然后用浏览器打开 `build/playground/index.html`。

## 使用

1. 建立客户和供应商档案，同一单位可以兼具两种身份。
2. 创建项目并绑定客户，添加销售合同和采购供应商。采购合同可按金额分给多个项目，发票和实际收付款归入合同。
3. 在项目中登记杂费和约定结款计划。总览按立项日期筛选，供货流向图显示采购份额与对应项目的销售额。点流带或节点查看详情。
4. 在新建表单中选择语音、文字或导入识别。也可通过安卓分享单份文件，先选记录类型或只作为附件。微信入口打开微信后，需从聊天里手动分享回来，具体菜单和文件权限取决于微信版本。

## 数据与隐私

- 总览可导出单个**未加密 ZIP**，包含已保存记录和关联的原始附件。妥善保管备份。恢复会替换现有数据，卸载或清除存储会删除本机数据。单个附件上限 100 MB。
- 每次保存会校验并保留当前副本和最多 12 个历史版本。误删时进入「数据与备份 → 查看本机历史版本」。主账本校验失败后暂停写入，可选择历史版本或导入 ZIP。历史版本共用附件，账本记录上限为 16 MiB。请定期将已核验的 ZIP 另存到手机之外的安全位置，保留多份。应用不会自动上传。
- 为保持覆盖升级与备份兼容性，保留历史包名 cn.weiye.ledger 和压缩包内部数据文件名。只有相同签名才能覆盖安装。换签名前请先备份并验证恢复。
- 图片和 PDF 前三页由本机 OCR 识别。也可提取 DOCX 正文与 UTF-8 TXT 文件。字段匹配可能出错，保存前需人工核对。
- 系统听写服务可能联网。云端 AI 需自行填写兼容 Chat Completions 的 HTTPS 接口、模型名称和密钥。确认后才发送选定文字与字段说明。密钥仅保留在当前进程内，请勿提交到仓库。
- 提醒可手动加入系统日历。日历、未保存的内容和无关联文件不随备份导出。

## 从源码构建

需要 JDK 17、Android SDK Platform 35、Build Tools 35.0.0、Node.js 24、Python 3.9+ 和 zip。首次构建需联网下载依赖。脚本校验 OCR 运行库和模型的 SHA-256。

```bash
npm ci
python3 prepare-ocr.py
export ANDROID_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
export BT="$ANDROID_HOME/build-tools/35.0.0"
# 配置本地签名库路径 KEYSTORE 和口令 KEYPASS，使用单个私钥条目
bash build.sh
```

产物位于 build/SongmoLedger-2.4.1.apk。签名密钥、真实业务记录、附件和 API 密钥均不包含在仓库中。

## 测试

```bash
node bundle.cjs
node test.cjs
node project-test.cjs
node flow-test.cjs
node smart-test.cjs
node playground/test.cjs
```

运行 `node layout-test.cjs` 可检查两种排版下的 9 种屏幕尺寸。默认使用 macOS 的 Chrome，其他系统请设置 `CHROME` 为浏览器可执行文件路径。

备份测试另需 org.json:json:20240303。将其 JAR 路径设为 JSON_JAR 后运行以下命令。

```bash
mkdir -p build/archive-test
javac -cp "$JSON_JAR" -d build/archive-test Archive.java LedgerStore.java ArchiveTest.java LedgerStoreTest.java
java -cp "build/archive-test:$JSON_JAR" cn.weiye.ledger.ArchiveTest
java -cp "build/archive-test:$JSON_JAR" cn.weiye.ledger.LedgerStoreTest
node stress-test.cjs
```

## 来源与授权

感谢 [柒衡 ERP](https://github.com/qingyu6688/qiheng-erp) 为早期原型提供参考。该版本已移除早期使用的柒衡图标和校验函数。感谢 [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)、[RapidOCR](https://github.com/RapidAI/RapidOCR) 和 [ONNX Runtime](https://github.com/microsoft/onnxruntime) 提供本机文字识别所需模型和运行库。

原创代码与图标以 [MIT](LICENSE) 许可发布。第三方依赖沿用各自许可，详见 [来源与第三方许可](THIRD_PARTY.md)。
