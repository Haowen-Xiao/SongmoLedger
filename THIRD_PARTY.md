
# 来源与第三方许可

松墨账簿的原创代码与新图标使用 MIT 许可。第三方项目、运行库、模型和开发工具保留各自的许可条款。

## 项目沿革

感谢 [qingyu6688 的柒衡 ERP](https://github.com/qingyu6688/qiheng-erp)（AGPL-3.0）。早期原型参考了 v2.0.0-rc.2，使用过 web/qiheng-icon.svg 与 erp-mobile/src/utils/quantity.ts 中的 serialLines。本次公开发行使用独立绘制的松树账簿图标，已移除未调用的 serialLines 及其加载入口。没有随本项目分发上述原始素材或为其更改许可。本项目由独立的 Android 容器、本地数据模型与 WebView 页面组成，与柒衡官方无隶属关系。

## 运行时依赖

- [ONNX Runtime Android 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0)，Microsoft，MIT。见 notices/ORT.txt。构建时附带上游 ThirdPartyNotices.txt。
- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) 中文 PP-OCRv4 检测和识别模型，Apache-2.0，见 notices/Paddle.txt。
- [RapidOCR](https://github.com/RapidAI/RapidOCR) 的 [rapidocr-onnxruntime 1.4.4](https://pypi.org/project/rapidocr-onnxruntime/1.4.4/) 提供 ONNX 格式模型，Apache-2.0，见 notices/Rapid.txt。构建脚本从识别模型元数据导出字典，并添加空格项。

- [Vosk Android 0.3.75](https://github.com/alphacep/vosk-api) 和 [vosk-model-small-cn-0.22](https://alphacephei.com/vosk/models)，Alpha Cephei，Apache-2.0，用于离线普通话听写。
- [Java Native Access 5.18.1](https://github.com/java-native-access/jna/tree/5.18.1)，采用 Apache-2.0，见 notices/JNA.txt。Apache-2.0 全文见 notices/Paddle.txt。

## 开发依赖

[esbuild](https://github.com/evanw/esbuild) 用于编译，[jsdom](https://github.com/jsdom/jsdom) 用于测试。依赖版本与完整性哈希见 package-lock.json。
