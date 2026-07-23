# ResponseBridge

**English** | [简体中文](README.zh-CN.md)

ResponseBridge is an unofficial, community-maintained companion for the Codex desktop app. It keeps Codex on the built-in `openai` provider while merging compatible third-party Responses API models into the native model menu and routing each request locally by model name.

> ResponseBridge is not affiliated with or endorsed by OpenAI. It is derived from [Codex Mate](https://github.com/serein431/Codex-Mate) under the MIT License. OpenAI, ChatGPT, Codex, and related marks belong to their respective owners.

## Why ResponseBridge

- Use official and compatible third-party models from one native model menu.
- Keep top-level `model_provider = "openai"`; no provider rewrite is required in the task database.
- Route official and third-party Responses requests through a local HTTP/1.1/SSE-compatible router.
- Add, edit, remove, discover, and undo third-party provider settings from the injected panel.
- Hot-apply Base URL and API key changes. Model-catalog changes only require an app restart to refresh the menu.
- Preserve the official ChatGPT sign-in. Third-party keys are never written to `auth.json` or returned to the panel.
- Export conversations to Markdown, move sessions between projects, delete with undo, and restore reading position.
- Install a macOS emergency recovery script that pauses injection, backs up configuration, restores official routing, and reopens the app.

## Compatibility and release status

| Platform | Package | Python required | Status |
| --- | --- | --- | --- |
| macOS | `ResponseBridge-macos.zip` | No | Main development and live verification platform |
| Windows | `ResponseBridge-windows.zip` | No | Build and automated tests are maintained; fresh-device verification is still needed |
| Source | `ResponseBridge.zip` | Python 3.11+ | For development and auditing |

The current release supports both `/Applications/ChatGPT.app` and legacy `Codex.app` locations on macOS. Desktop app updates can change injection behavior; keep the recovery script available.

## Recommended: ask Codex or ChatGPT to install it

Paste the prompt below into the Codex or ChatGPT desktop app. This is the recommended path because the assistant can inspect the operating system, verify the downloaded checksum, preserve the current configuration, and report the real health status.

```text
Install ResponseBridge from https://github.com/xizixia/ResponseBridge on this computer.

Safety requirements:
1. Read the repository README, LICENSE, ATTRIBUTION.md, latest release notes, and installer before changing anything.
2. Detect the operating system and CPU architecture. Download only the matching asset from the latest GitHub Release:
   - macOS: ResponseBridge-macos.zip
   - Windows: ResponseBridge-windows.zip
3. Download the matching .sha256 file and verify the archive before extracting it. Stop if the checksum does not match.
4. Do not use a curl-pipe-shell command, do not disable Gatekeeper or antivirus globally, and do not request or expose any API key.
5. Before installation, back up ~/.codex/config.toml if it exists. Do not modify auth.json, task databases, session rollout files, or unrelated settings.
6. Check whether a Codex/ChatGPT task is running. Do not quit or restart the desktop app until you explain what will be interrupted and I explicitly approve.
7. On macOS, keep the installed files in ~/Applications/ResponseBridge and install the LaunchAgent plus the desktop emergency recovery script. On Windows, keep the extracted folder in a stable location and install the launcher shortcut.
8. Run the built-in doctor and model-router status checks after installation. Verify the watcher, CDP port, helper, official routing, native model catalog, and emergency recovery path.
9. Test one short official-model request first. If I have configured a third-party provider, test one short request through it without printing the key. Confirm hot switching only after both paths work.
10. If any routing test fails, pause ResponseBridge and restore official routing before ending. Tell me exactly what changed, where the backup is, and whether a restart is still needed.
```

Do not ask the assistant to star the repository, bypass system security, or silently terminate running work.

## Manual installation

### macOS

1. Open [Releases](https://github.com/xizixia/ResponseBridge/releases/latest).
2. Download `ResponseBridge-macos.zip` and `ResponseBridge-macos.zip.sha256`.
3. In Terminal, verify the download:

   ```bash
   cd ~/Downloads
   shasum -a 256 -c ResponseBridge-macos.zip.sha256
   ```

4. Extract the archive. Open the `ResponseBridge` folder, right-click `setup.command`, choose **Open**, and select **Install ResponseBridge**.
5. The installer copies the maintained package to `~/Applications/ResponseBridge`, registers a user LaunchAgent, and creates `~/Desktop/恢复 Codex 官方连接.command`.
6. Finish or pause running tasks, then restart the Codex/ChatGPT desktop app once. Look for the **RB** button.

If macOS blocks the unsigned community binary, use Finder's right-click **Open** flow. Do not disable Gatekeeper globally. Public releases are currently not notarized.

### Windows

1. Download `ResponseBridge-windows.zip` and its `.sha256` file from [Releases](https://github.com/xizixia/ResponseBridge/releases/latest).
2. Verify the checksum in PowerShell:

   ```powershell
   (Get-FileHash .\ResponseBridge-windows.zip -Algorithm SHA256).Hash.ToLower()
   Get-Content .\ResponseBridge-windows.zip.sha256
   ```

3. Extract the folder to a stable location; do not run it from inside the ZIP.
4. Run `setup.bat`, choose **Install ResponseBridge**, and use the created shortcut to start the desktop app.

### Source installation

```bash
git clone https://github.com/xizixia/ResponseBridge.git
cd ResponseBridge
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -e ".[test]"
python -m codex_mate setup
python -m codex_mate doctor --json
```

The `codex_mate` package and `~/.codex-mate` directory intentionally retain their historical internal names for upgrade compatibility.

## Configure third-party models

1. Open the **RB** panel and select **Connection**.
2. Create a provider with an ID, display name, HTTPS Base URL, API key, and model list.
3. Use model discovery if the provider exposes a compatible models endpoint, then save.
4. Restart the desktop app only when the provider or model list changes. Base URL and API key edits apply to the next request without restarting the router.
5. Select `provider/model` in the native model menu. Official models remain unprefixed.

Provider IDs may contain letters, digits, underscores, and hyphens. Existing IDs are immutable; create a new provider before deleting the old one if you need to rename it. Only Responses API-compatible providers are supported by the native model router.

## How routing works

```text
Codex desktop app
        |
        | openai_base_url = http://127.0.0.1:57321/v1
        v
Local Responses router
        |-- native model name ------> official authenticated Responses path
        `-- provider/model ---------> provider Base URL + provider API key
```

When enabled, ResponseBridge:

- backs up `~/.codex/config.toml`;
- generates a merged local `model-catalog.json`;
- writes top-level `openai_base_url` and `model_catalog_json`;
- keeps top-level `model_provider = "openai"`;
- leaves task databases and rollout history untouched;
- reloads provider endpoint and key data for each request;
- redacts API keys from the provider-management response and diagnostic bundle.

The local router binds to loopback. Do not expose port `57321` to a LAN or the internet.

## Updates, diagnostics, and recovery

Use **System → Software Update** in the RB panel to check releases from this repository. It does not treat the upstream Codex Mate repository as the update source.

Useful commands:

| Task | Command |
| --- | --- |
| Full diagnostics | `python -m codex_mate doctor --json` |
| Export redacted logs | `python -m codex_mate logs` |
| Router status | `python -m codex_mate model-router status --json` |
| Rebuild model catalog | `python -m codex_mate model-router sync --json` |
| Restore router backup | `python -m codex_mate model-router restore --json` |
| History visibility status | `python -m codex_mate history-status --json` |
| Pause injection | `python -m codex_mate watch-disable` |
| Restore official routing | `python -m codex_mate emergency-official --json` |

On macOS, double-click `~/Desktop/恢复 Codex 官方连接.command` if the local router becomes unavailable. The script warns before interrupting tasks, backs up `config.toml`, removes the local routing fields, pauses the watcher, and reopens the desktop app on official routing. It does not delete provider definitions, API keys, conversations, or the task database.

Healthy macOS operation requires all three components: the watcher, CDP on `9229`, and the helper/router on `57321`. A visible process alone is not proof that injection is healthy; use `doctor --json`.

## Data and backups

| Path | Purpose |
| --- | --- |
| `~/.codex/config.toml` | Codex configuration and third-party provider definitions |
| `~/.codex/codex_mate_config_backups/` | Configuration backups before router/recovery changes |
| `~/.codex-mate/` | Internal runtime state, logs, generated catalog, and watcher state |
| `~/.codex/codex_mate_history_backups/` | Backups made by explicit history-repair operations |
| `~/Desktop/恢复 Codex 官方连接.command` | macOS emergency recovery entry point |

ResponseBridge does not operate a cloud service. Requests are sent either to the official authenticated endpoint or to the provider you configured. Review each provider's privacy terms before sending sensitive material.

## Known limitations

- The project depends on external CDP injection and may require adaptation after a desktop app update.
- Third-party providers differ in Responses API and streaming compatibility. A listed model is not proof that every tool or event type is supported.
- The community binaries are not currently code-signed or notarized.
- Fresh-machine acceptance testing for this renamed release is still in progress. Please report the OS version, app version, and redacted diagnostics with installation issues.

## Reporting an issue

Use [GitHub Issues](https://github.com/xizixia/ResponseBridge/issues/new/choose). Run `python -m codex_mate logs` first and attach only the redacted archive after checking it. Never post API keys, bearer tokens, account identifiers, or private conversation content.

Security-sensitive reports should follow [SECURITY.md](SECURITY.md).

## Development

```bash
python -m pip install -e ".[test]"
pytest -q
```

Release assets are built by GitHub Actions from the tagged commit. Each archive has a separate SHA-256 checksum file.

## License, attribution, and naming

ResponseBridge is distributed under the [MIT License](LICENSE). The original copyright and permission notice are preserved. See [ATTRIBUTION.md](ATTRIBUTION.md) for the derivative-work notice and naming rationale.

MIT permits modification, renaming, redistribution, sublicensing, and sale, provided the copyright and permission notice remains in copies or substantial portions. MIT does not grant trademark rights. The new name and the explicit non-affiliation statement are intended to reduce confusion; they are not a legal opinion or a guarantee against all claims.

## Acknowledgements

- [Codex Mate](https://github.com/serein431/Codex-Mate), the MIT-licensed upstream project.
- [codex-history-sync-tool](https://github.com/GODGOD126/codex-history-sync-tool), acknowledged by the upstream project for related history-sync work.
