# ResponseBridge

[English](README.md) | **简体中文**

ResponseBridge 是一款面向 Codex 桌面应用的非官方社区工具。它始终保留内置的 `openai` provider，把兼容 Responses API 的第三方模型合并到原生模型菜单，再由本机路由器按模型名分流。

> ResponseBridge 与 OpenAI 没有隶属、授权或背书关系。本项目基于 MIT 许可的 [Codex Mate](https://github.com/serein431/Codex-Mate) 修改。OpenAI、ChatGPT、Codex 及相关标识归各自权利人所有。

## 它解决什么问题

- 官方模型和第三方模型共用一套原生模型菜单。
- 顶层始终保持 `model_provider = "openai"`，不需要改写任务数据库里的 provider。
- 官方请求和第三方 Responses 请求先进入本机 HTTP/1.1/SSE 路由器，再按模型名转发。
- 可以在注入面板里新增、修改、删除第三方供应商，也可以发现模型和撤销上次配置修改。
- Base URL 与 API Key 保存后立即生效；只有供应商或模型目录发生变化时，才需要重启桌面应用刷新菜单。
- 保留 ChatGPT 官方登录态。第三方 Key 不会写入 `auth.json`，面板也不会回显明文。
- 支持 Markdown 导出、会话移动、删除与撤销、阅读位置恢复。
- macOS 安装时会生成独立的“恢复官方连接”脚本，遇到本地路由故障时可以一键暂停注入并恢复官方直连。

## 兼容性与发布状态

| 平台 | 安装包 | 是否需要 Python | 当前状态 |
| --- | --- | --- | --- |
| macOS | `ResponseBridge-macos.zip` | 不需要 | 主要开发和实机验证平台 |
| Windows | `ResponseBridge-windows.zip` | 不需要 | 持续构建并运行自动测试，仍需全新设备验收 |
| 源码 | `ResponseBridge.zip` | Python 3.11+ | 适合开发和代码审计 |

当前版本同时识别 macOS 的 `/Applications/ChatGPT.app` 和旧版 `Codex.app` 路径。桌面应用更新后，外部注入方式可能需要适配，因此请保留紧急恢复脚本。

## 推荐：让 Codex 或 ChatGPT 自行安装

把下面这段话原样发给 Codex 或 ChatGPT 桌面应用即可。推荐这样安装，是因为助手可以先确认系统环境、校验下载文件、备份配置，再把实际诊断结果告诉你。

```text
请从 https://github.com/xizixia/ResponseBridge 为这台电脑安装 ResponseBridge。

请严格遵守这些安全要求：
1. 修改任何内容前，先阅读仓库 README、LICENSE、ATTRIBUTION.md、最新 Release 说明和安装脚本。
2. 识别操作系统和 CPU 架构，只下载最新 GitHub Release 中与本机匹配的安装包：
   - macOS：ResponseBridge-macos.zip
   - Windows：ResponseBridge-windows.zip
3. 同时下载对应的 .sha256 文件，解压前先校验；校验不一致就停止。
4. 不要使用 curl 管道执行脚本，不要全局关闭 Gatekeeper 或杀毒软件，也不要索取、读取或输出任何 API Key。
5. 安装前备份已有的 ~/.codex/config.toml。不要修改 auth.json、任务数据库、会话 rollout 文件或无关设置。
6. 先检查 Codex/ChatGPT 是否有任务仍在运行。需要退出或重启桌面应用时，必须先说明会中断什么，并等我明确同意。
7. macOS 请把程序保存在 ~/Applications/ResponseBridge，并安装 LaunchAgent 与桌面紧急恢复脚本；Windows 请把解压目录放在稳定位置并安装启动快捷方式。
8. 安装后运行 doctor 和 model-router status，核对 watcher、CDP 端口、helper、官方路由、原生模型目录及紧急恢复入口。
9. 先用官方模型发送一条很短的测试请求。如果我已经配置第三方供应商，再测试一条第三方请求，但不要打印 Key。两条路径都成功后，再确认模型热切换。
10. 只要路由测试失败，就先暂停 ResponseBridge 并恢复官方直连，再结束操作。最后告诉我改了什么、备份在哪里、是否仍需重启。
```

不要让助手顺手给仓库点 Star，也不要让它绕过系统安全机制或悄悄结束正在运行的任务。

## 手动安装

### macOS

1. 打开 [Releases](https://github.com/xizixia/ResponseBridge/releases/latest)。
2. 下载 `ResponseBridge-macos.zip` 和 `ResponseBridge-macos.zip.sha256`。
3. 在“终端”中校验下载文件：

   ```bash
   cd ~/Downloads
   shasum -a 256 -c ResponseBridge-macos.zip.sha256
   ```

4. 解压后进入 `ResponseBridge` 文件夹，右键打开 `setup.command`，选择 **Install ResponseBridge**。
5. 安装程序会把稳定副本放到 `~/Applications/ResponseBridge`，注册当前用户的 LaunchAgent，并生成 `~/Desktop/恢复 Codex 官方连接.command`。
6. 先结束或暂停仍在运行的任务，再重启一次 Codex/ChatGPT 桌面应用。顶部出现 **RB** 按钮，就说明注入界面已经加载。

如果 macOS 拦截未签名的社区程序，请使用 Finder 的“右键 → 打开”，不要全局关闭 Gatekeeper。目前公开安装包尚未公证。

### Windows

1. 从 [Releases](https://github.com/xizixia/ResponseBridge/releases/latest) 下载 `ResponseBridge-windows.zip` 和对应的 `.sha256` 文件。
2. 在 PowerShell 中核对 SHA-256：

   ```powershell
   (Get-FileHash .\ResponseBridge-windows.zip -Algorithm SHA256).Hash.ToLower()
   Get-Content .\ResponseBridge-windows.zip.sha256
   ```

3. 把压缩包解压到不会被随手删除的位置，不要直接在 ZIP 内运行。
4. 打开 `setup.bat`，选择 **Install ResponseBridge**，以后通过生成的快捷方式启动桌面应用。

### 源码安装

```bash
git clone https://github.com/xizixia/ResponseBridge.git
cd ResponseBridge
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -e ".[test]"
python -m codex_mate setup
python -m codex_mate doctor --json
```

为了兼容旧版升级，Python 模块名 `codex_mate` 和数据目录 `~/.codex-mate` 暂时不会改名。

## 添加第三方模型

1. 打开 **RB** 面板，进入“连接”。
2. 填写 Provider ID、显示名称、HTTPS Base URL、API Key 和模型列表。
3. 如果供应商支持兼容的模型接口，可以先“发现模型”，确认后保存。
4. 修改 Base URL 或 Key 后，下一条请求就会使用新配置；新增、删除供应商或修改模型列表后，需要重启桌面应用刷新原生菜单。
5. 在原生模型菜单中选择 `provider/model`。不带前缀的模型仍走官方通道。

Provider ID 只允许字母、数字、下划线和连字符。已有 ID 不能直接改名；需要改名时，应先新建并验证，再删除旧项。原生模型路由只支持兼容 Responses API 的供应商。

## 路由原理

```text
Codex 桌面应用
        |
        | openai_base_url = http://127.0.0.1:57321/v1
        v
本机 Responses 路由器
        |-- 原生模型名 ----------> 官方登录态 Responses 通道
        `-- provider/model ------> 对应供应商的 Base URL 与 API Key
```

启用后，ResponseBridge 会：

- 先备份 `~/.codex/config.toml`；
- 生成合并后的本地 `model-catalog.json`；
- 写入顶层 `openai_base_url` 和 `model_catalog_json`；
- 始终保持顶层 `model_provider = "openai"`；
- 不修改任务数据库和 rollout 历史；
- 每次请求都重新读取供应商地址和 Key；
- 在供应商管理接口与诊断包中隐藏 API Key。

本地路由器只监听回环地址。不要把 `57321` 端口暴露到局域网或互联网。

## 更新、诊断与紧急恢复

在 RB 面板中打开“系统 → 软件更新”，可以检查本仓库发布的新版本。更新源不再指向原版 Codex Mate 仓库。

常用命令：

| 用途 | 命令 |
| --- | --- |
| 完整诊断 | `python -m codex_mate doctor --json` |
| 导出脱敏日志 | `python -m codex_mate logs` |
| 查看路由状态 | `python -m codex_mate model-router status --json` |
| 重建模型目录 | `python -m codex_mate model-router sync --json` |
| 恢复路由备份 | `python -m codex_mate model-router restore --json` |
| 查看历史可见性 | `python -m codex_mate history-status --json` |
| 暂停注入 | `python -m codex_mate watch-disable` |
| 恢复官方直连 | `python -m codex_mate emergency-official --json` |

macOS 如果出现本地路由无法连接，可以双击桌面的 `恢复 Codex 官方连接.command`。脚本会先警告任务可能被中断，再备份 `config.toml`、移除本地路由字段、暂停 watcher，并以官方直连方式重新打开桌面应用。它不会删除第三方供应商、API Key、历史对话或任务数据库。

macOS 正常运行需要 watcher、`9229` 端口上的 CDP，以及 `57321` 端口上的 helper/路由器同时可用。只看到某个进程存在，并不能证明注入健康；请以 `doctor --json` 的结果为准。

## 数据与备份

| 路径 | 用途 |
| --- | --- |
| `~/.codex/config.toml` | Codex 配置与第三方供应商定义 |
| `~/.codex/codex_mate_config_backups/` | 路由或恢复操作前的配置备份 |
| `~/.codex-mate/` | 内部运行状态、日志、模型目录和 watcher 状态 |
| `~/.codex/codex_mate_history_backups/` | 显式执行历史修复时产生的备份 |
| `~/Desktop/恢复 Codex 官方连接.command` | macOS 紧急恢复入口 |

ResponseBridge 不提供云服务。请求只会发往官方登录态接口，或你自己配置的第三方供应商。发送敏感内容前，请先了解相应供应商的隐私政策。

## 已知限制

- 项目依赖外部 CDP 注入，桌面应用升级后可能需要跟进适配。
- 不同供应商对 Responses API 和流式事件的兼容程度并不一致。模型能出现在列表中，不等于所有工具和事件类型都能正常工作。
- 社区安装包目前没有代码签名，也没有完成 Apple 公证。
- 改名后的公开版本仍在进行全新设备验收。安装失败时，请附上系统版本、桌面应用版本和已经脱敏的诊断包。

## 反馈问题

请使用 [GitHub Issues](https://github.com/xizixia/ResponseBridge/issues/new/choose)。建议先运行 `python -m codex_mate logs`，确认诊断包已经脱敏后再上传。不要公开 API Key、Bearer Token、账号标识或私人对话内容。

涉及安全的问题请按 [SECURITY.md](SECURITY.md) 中的方式报告。

## 开发

```bash
python -m pip install -e ".[test]"
pytest -q
```

Release 安装包由 GitHub Actions 从对应标签自动构建，每个压缩包都会附带单独的 SHA-256 校验文件。

## 许可、署名与改名说明

ResponseBridge 按 [MIT License](LICENSE) 发布，原作者的版权和许可声明完整保留。派生关系与命名说明见 [ATTRIBUTION.md](ATTRIBUTION.md)。

MIT 允许修改、改名、再发布、再许可和销售，但复制件或软件的重要部分必须保留原版权与许可声明。MIT 本身不授予商标权。新名称与“非官方”说明是为了减少混淆，但这不是正式法律意见，也无法保证排除所有争议。

## 致谢

- [Codex Mate](https://github.com/serein431/Codex-Mate)：本项目的 MIT 上游来源。
- [codex-history-sync-tool](https://github.com/GODGOD126/codex-history-sync-tool)：原项目致谢的历史同步相关工作。
