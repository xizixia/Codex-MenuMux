# Changelog

## 2.2.0 — ResponseBridge initial public release

[English README](README.md) | [中文说明](README.zh-CN.md)

- Rebranded the public distribution from Codex Mate to ResponseBridge while retaining internal compatibility identifiers.
- Added a merged native model catalog and local Responses router with model-name dispatch.
- Kept top-level `model_provider = "openai"` and official ChatGPT authentication.
- Added provider create, edit, delete, discovery, and undo controls without exposing stored API keys.
- Added configuration backups, official-routing recovery, a macOS emergency script, and restart-safe watcher behavior.
- Added current `ChatGPT.app` runtime support, diagnostic hardening, session tools, and bilingual installation documentation.
- Removed legacy CC Switch integration, legacy provider-mode controls, outdated community links, and obsolete authentication controls.
- Moved update checks and issue reporting to `xizixia/ResponseBridge`.

### 中文摘要

- 对外名称改为 ResponseBridge，同时保留旧模块名和数据目录，避免升级中断。
- 第三方 Responses 模型可以合并进原生菜单，并由本机按模型名分流。
- 顶层始终保持 `model_provider = "openai"`，继续使用官方 ChatGPT 登录态。
- 增加供应商增删改查、模型发现、配置撤销、配置备份和官方直连恢复。
- 适配当前 `ChatGPT.app` 运行方式，补充紧急恢复脚本、诊断与中英文安装文档。
- 删除 CC Switch、旧 provider 模式、旧登录控制和无关社群入口。
