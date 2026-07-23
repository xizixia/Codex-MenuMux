from __future__ import annotations

import plistlib
import shlex
import shutil
import stat
from pathlib import Path
from typing import TYPE_CHECKING, Any

from codex_mate import runtime

if TYPE_CHECKING:
    from codex_mate.installers import InstallOptions


DEFAULT_INSTALL_ROOT = Path("/Applications")
APP_NAME = "Codex Mate.app"
BUNDLE_IDENTIFIER = "dev.codexmate"
EMERGENCY_SCRIPT_NAME = "恢复 Codex 官方连接.command"
EMERGENCY_SCRIPT_MARKER = "# Codex Mate emergency recovery script"


def _app_root(options: "InstallOptions") -> Path:
    return (options.install_root or DEFAULT_INSTALL_ROOT) / APP_NAME


def remove_macos_app_shortcut(options: "InstallOptions") -> None:
    app = _app_root(options)
    if _is_owned_codex_mate_shortcut(app):
        shutil.rmtree(app)


def uninstall_macos_app(options: "InstallOptions") -> None:
    remove_macos_app_shortcut(options)


def emergency_recovery_script_path(home: Path | None = None) -> Path:
    root = home or Path.home()
    desktop = root / "Desktop"
    return (desktop if desktop.is_dir() else root / "Applications") / EMERGENCY_SCRIPT_NAME


def build_emergency_recovery_script(command: list[str] | None = None) -> str:
    recovery_command = command or runtime.command_args("emergency-official", "--json")
    command_text = " ".join(shlex.quote(part) for part in recovery_command)
    return rf'''#!/bin/zsh
{EMERGENCY_SCRIPT_MARKER}
set -u

clear
echo "Codex 官方连接恢复工具"
echo
echo "它会暂停 ResponseBridge、备份并清除本地路由地址，然后重启 Codex。"
echo "正在运行的 Codex 任务会被中断，历史对话和任务数据库不会被修改。"
echo
reply=""
read -q "reply?确认继续？[y/N] "
echo
if [[ "$reply" != "y" && "$reply" != "Y" ]]; then
  echo "已取消，没有改动。"
  read -k 1 "?按任意键关闭窗口。"
  echo
  exit 0
fi

mkdir -p "$HOME/.codex-mate"
touch "$HOME/.codex-mate/watcher.disabled"

launch_agent="$HOME/Library/LaunchAgents/dev.codexmate.watcher.plist"
if [[ -f "$launch_agent" ]]; then
  /bin/launchctl bootout "gui/$(/usr/bin/id -u)" "$launch_agent" >/dev/null 2>&1 || \
    /bin/launchctl unload "$launch_agent" >/dev/null 2>&1 || true
fi
pkill -f 'python.*-m codex_mate watch' >/dev/null 2>&1 || true
pkill -f 'CodexMate watch' >/dev/null 2>&1 || true
pkill -f 'python.*-m codex_mate launch' >/dev/null 2>&1 || true
pkill -f 'CodexMate launch' >/dev/null 2>&1 || true

fallback_official_config() {{
  local config="$HOME/.codex/config.toml"
  local backup_dir="$HOME/.codex/codex_mate_config_backups"
  local backup tmp
  /bin/mkdir -p "$(/usr/bin/dirname "$config")" "$backup_dir" || return 1
  [[ -f "$config" ]] || : > "$config"
  backup="$(/usr/bin/mktemp "$backup_dir/config.toml.emergency.$(/bin/date +%Y%m%d-%H%M%S).XXXXXX.bak")" || return 1
  /bin/cp -p "$config" "$backup" || return 1
  tmp="$(/usr/bin/mktemp "$config.emergency.XXXXXX")" || return 1
  /usr/bin/awk '
    BEGIN {{ root = 1; provider_written = 0 }}
    function write_provider() {{
      if (!provider_written) {{
        print "model_provider = \"openai\""
        provider_written = 1
      }}
    }}
    /^[[:space:]]*\[/ {{
      if (root) {{ write_provider(); root = 0 }}
      print
      next
    }}
    root && /^[[:space:]]*#[[:space:]]*Managed by Codex Mate model router[[:space:]]*$/ {{ next }}
    root && /^[[:space:]]*model_provider[[:space:]]*=/ {{ write_provider(); next }}
    root && /^[[:space:]]*openai_base_url[[:space:]]*=/ {{ next }}
    root && /^[[:space:]]*model_catalog_json[[:space:]]*=/ {{ next }}
    root && /^[[:space:]]*model[[:space:]]*=/ {{ next }}
    {{ print }}
    END {{ if (root) write_provider() }}
  ' "$config" > "$tmp" || {{ /bin/rm -f "$tmp"; return 1; }}
  /bin/mv "$tmp" "$config" || {{ /bin/rm -f "$tmp"; return 1; }}
  echo "ResponseBridge 命令不可用，已用独立后备流程恢复官方配置。"
  echo "配置备份：$backup"
}}

if ! {command_text}; then
  echo "ResponseBridge 恢复命令不可用，正在启用独立后备流程……"
  if ! fallback_official_config; then
    echo
    echo "官方配置恢复失败，Codex 暂未重启。"
    echo "请保留这个窗口中的信息，再联系维护人员。"
    read -k 1 "?按任意键关闭窗口。"
    echo
    exit 1
  fi
fi

pkill -f 'python.*-m codex_mate launch' >/dev/null 2>&1 || true
pkill -f 'CodexMate launch' >/dev/null 2>&1 || true

/usr/bin/osascript -e 'tell application "ChatGPT" to quit' >/dev/null 2>&1 || true
/usr/bin/osascript -e 'tell application "Codex" to quit' >/dev/null 2>&1 || true
/usr/bin/osascript -e 'tell application id "com.openai.codex" to quit' >/dev/null 2>&1 || true
for _ in {{1..20}}; do
  if ! /usr/bin/pgrep -f '/(ChatGPT|Codex)\.app/Contents/MacOS/(ChatGPT|Codex)( |$)' >/dev/null 2>&1; then
    break
  fi
  /bin/sleep 0.5
done
if /usr/bin/pgrep -f '/(ChatGPT|Codex)\.app/Contents/MacOS/(ChatGPT|Codex)( |$)' >/dev/null 2>&1; then
  /usr/bin/pkill -TERM -f '/(ChatGPT|Codex)\.app/Contents/MacOS/(ChatGPT|Codex)( |$)' >/dev/null 2>&1 || true
  /bin/sleep 1
fi
if /usr/bin/pgrep -f '/(ChatGPT|Codex)\.app/Contents/MacOS/(ChatGPT|Codex)( |$)' >/dev/null 2>&1; then
  /usr/bin/pkill -KILL -f '/(ChatGPT|Codex)\.app/Contents/MacOS/(ChatGPT|Codex)( |$)' >/dev/null 2>&1 || true
fi

if [[ -d "/Applications/ChatGPT.app" ]]; then
  /usr/bin/open "/Applications/ChatGPT.app"
elif [[ -d "$HOME/Applications/ChatGPT.app" ]]; then
  /usr/bin/open "$HOME/Applications/ChatGPT.app"
elif [[ -d "/Applications/Codex.app" ]]; then
  /usr/bin/open "/Applications/Codex.app"
elif [[ -d "$HOME/Applications/Codex.app" ]]; then
  /usr/bin/open "$HOME/Applications/Codex.app"
else
  echo "已恢复官方配置，但没有找到 ChatGPT/Codex 应用。请手动打开它。"
fi

echo
echo "ResponseBridge 已暂停，Codex 已按官方直连配置重新打开。"
echo "需要恢复 ResponseBridge 时，请重新运行安装程序。"
read -k 1 "?按任意键关闭窗口。"
echo
'''


def install_emergency_recovery_script(command: list[str] | None = None, *, home: Path | None = None) -> Path:
    path = emergency_recovery_script_path(home)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(build_emergency_recovery_script(command), encoding="utf-8")
    path.chmod(path.stat().st_mode | stat.S_IXUSR)
    return path


def remove_emergency_recovery_script(home: Path | None = None) -> None:
    path = emergency_recovery_script_path(home)
    if not path.is_file():
        return
    try:
        first_lines = path.read_text(encoding="utf-8").splitlines()[:3]
    except OSError:
        return
    if EMERGENCY_SCRIPT_MARKER in first_lines:
        path.unlink()


def _is_owned_codex_mate_shortcut(app: Path) -> bool:
    if not app.is_dir():
        return False
    plist = _read_info_plist(app / "Contents" / "Info.plist")
    if plist.get("CFBundleIdentifier") == BUNDLE_IDENTIFIER:
        return True
    return bool((app / "Contents" / "MacOS" / "CodexMate").is_file() and plist.get("CFBundleName") == "Codex Mate")


def _read_info_plist(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        value = plistlib.loads(path.read_bytes())
    except (OSError, plistlib.InvalidFileException):
        return {}
    return value if isinstance(value, dict) else {}
