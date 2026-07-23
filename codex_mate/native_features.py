from __future__ import annotations

import json
import shutil
import tomllib
from datetime import datetime
from pathlib import Path
import re
from typing import Any

from codex_mate import model_router


REMOTE_FEATURE_FLAGS = (
    "local_remote_dropdown",
    "cloud_follow_up_local_remote_dropdown",
    "remote_conversation_apply_diff",
)
LOGIN_TOKEN_KEYS = ("access_token", "id_token", "refresh_token")


def default_codex_home() -> Path:
    return Path.home() / ".codex"


def config_path_for(codex_home: str | Path | None = None) -> Path:
    home = Path(codex_home).expanduser() if codex_home is not None else default_codex_home()
    return home / "config.toml"


def read_config(path: Path) -> dict[str, Any] | None:
    try:
        data = tomllib.loads(path.read_text(encoding="utf-8"))
    except (OSError, tomllib.TOMLDecodeError):
        return None
    return data if isinstance(data, dict) else None


def read_json_object(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    return data if isinstance(data, dict) else None


def remote_feature_status(codex_home: str | Path | None = None) -> dict[str, object]:
    config_path = config_path_for(codex_home)
    config = read_config(config_path)
    if config is None:
        return {
            "ready": False,
            "config_path": str(config_path),
            "enabled": {},
            "required": list(REMOTE_FEATURE_FLAGS),
            "missing": list(REMOTE_FEATURE_FLAGS),
            "reason": "config_toml_missing_or_unreadable",
        }

    features = config.get("features")
    enabled = features if isinstance(features, dict) else {}
    missing = [flag for flag in REMOTE_FEATURE_FLAGS if enabled.get(flag) is not True]
    return {
        "ready": not missing,
        "config_path": str(config_path),
        "enabled": {str(key): value for key, value in enabled.items() if isinstance(key, str)},
        "required": list(REMOTE_FEATURE_FLAGS),
        "missing": missing,
        "reason": "" if not missing else "remote feature flags missing",
    }


def ensure_remote_feature_flags(codex_home: str | Path | None = None) -> dict[str, object]:
    config_path = config_path_for(codex_home)
    status = remote_feature_status(config_path.parent)
    if status["ready"]:
        return {
            "status": "skipped",
            "reason": "remote feature flags already enabled",
            "config_path": str(config_path),
            "updated_features": [],
        }
    if not config_path.exists():
        return {
            "status": "skipped",
            "reason": "config.toml not found",
            "config_path": str(config_path),
            "updated_features": [],
        }

    text = config_path.read_text(encoding="utf-8")
    updated = set_remote_feature_flags_in_toml(text)
    if updated == text:
        return {
            "status": "skipped",
            "reason": "remote feature flags already enabled",
            "config_path": str(config_path),
            "updated_features": [],
        }

    backup_path = backup_config(config_path, "native-features")
    config_path.write_text(updated, encoding="utf-8")
    return {
        "status": "updated",
        "reason": "remote feature flags enabled",
        "config_path": str(config_path),
        "backup_path": str(backup_path),
        "updated_features": list(REMOTE_FEATURE_FLAGS),
    }


def provider_mode_status(codex_home: str | Path | None = None) -> dict[str, object]:
    config_path = config_path_for(codex_home)
    auth_path = config_path.parent / "auth.json"
    auth = read_json_object(auth_path)
    config = read_config(config_path)
    provider_name = ""
    routed_provider_name = ""
    provider: dict[str, Any] | None = None
    router_ready = model_router.router_enabled(codex_home)
    if config is not None:
        provider_name = str(config.get("model_provider") or "openai").strip() or "openai"
        routed = model_router.split_routed_model(str(config.get("model") or ""), config)
        if router_ready and routed is not None:
            routed_provider_name = routed[0]
            provider = provider_config(config, routed_provider_name)
        else:
            provider = provider_config(config, provider_name)

    auth_openai_key_present = bool(auth.get("OPENAI_API_KEY")) if auth else None
    chatgpt_login_token_present = chatgpt_auth_has_login_token(auth)
    provider_requires_auth = True if router_ready else (provider.get("requires_openai_auth") is True if provider else provider_name == "openai")
    provider_has_bearer = bool(first_non_empty_string(provider.get("experimental_bearer_token") if provider else None))
    provider_has_base_url = bool(first_non_empty_string(provider.get("base_url") if provider else None))

    if auth_openai_key_present:
        mode = "pure-api"
    elif router_ready and routed_provider_name and chatgpt_login_token_present and provider_has_bearer and provider_has_base_url:
        mode = "mixed-api"
    elif provider_name not in ("", "openai") and chatgpt_login_token_present and provider_requires_auth and provider_has_bearer and provider_has_base_url:
        mode = "mixed-api"
    elif provider_name in ("", "openai") and chatgpt_login_token_present:
        mode = "official"
    else:
        mode = "unknown"

    return {
        "mode": mode,
        "config_path": str(config_path),
        "auth_path": str(auth_path),
        "provider": provider_name,
        "routed_provider": routed_provider_name,
        "model_router_enabled": router_ready,
        "chatgpt_login_token_present": chatgpt_login_token_present,
        "auth_openai_api_key_present": auth_openai_key_present,
        "provider_requires_openai_auth": provider_requires_auth,
        "provider_has_bearer_token": provider_has_bearer,
        "provider_has_base_url": provider_has_base_url,
    }


def backup_config(config_path: Path, label: str = "native-features") -> Path:
    backup_dir = config_path.parent / "codex_mate_config_backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backup_path = backup_dir / f"config.toml.{label}.{stamp}.bak"
    shutil.copy2(config_path, backup_path)
    return backup_path


def set_remote_feature_flags_in_toml(text: str) -> str:
    lines = text.splitlines(keepends=True)
    section_start = find_table_start(lines, "features")
    if section_start is None:
        suffix = "" if not text or text.endswith("\n") else "\n"
        return text + suffix + "[features]\n" + "".join(f"{flag} = true\n" for flag in REMOTE_FEATURE_FLAGS)

    section_end = find_next_table_start(lines, section_start + 1)
    existing = {flag: None for flag in REMOTE_FEATURE_FLAGS}
    for index in range(section_start + 1, section_end):
        for flag in REMOTE_FEATURE_FLAGS:
            if feature_assignment_line(lines[index], flag):
                existing[flag] = index

    for flag, index in existing.items():
        if index is not None:
            newline = "\n" if lines[index].endswith("\n") else ""
            lines[index] = f"{flag} = true{newline}"

    missing_lines = [f"{flag} = true\n" for flag, index in existing.items() if index is None]
    if missing_lines:
        if section_end > section_start + 1 and not lines[section_end - 1].endswith("\n"):
            lines[section_end - 1] += "\n"
        lines[section_end:section_end] = missing_lines
    return "".join(lines)


def find_table_start(lines: list[str], table_name: str) -> int | None:
    needle = f"[{table_name}]"
    for index, line in enumerate(lines):
        stripped = line.strip()
        if stripped == needle:
            return index
    return None


def find_next_table_start(lines: list[str], start: int) -> int:
    for index in range(start, len(lines)):
        stripped = lines[index].strip()
        if stripped.startswith("[") and stripped.endswith("]"):
            return index
    return len(lines)


def feature_assignment_line(line: str, flag: str) -> bool:
    return re.match(rf"^\s*{re.escape(flag)}\s*=", line) is not None


def provider_config(config: dict[str, Any], provider_name: str) -> dict[str, Any] | None:
    providers = config.get("model_providers")
    if not isinstance(providers, dict):
        return None
    provider = providers.get(provider_name)
    return provider if isinstance(provider, dict) else None


def first_non_empty_string(*values: object) -> str:
    for value in values:
        if isinstance(value, str) and value.strip():
            return value.strip()
    return ""


def auth_tokens_have_login_secret(tokens: object) -> bool:
    if not isinstance(tokens, dict):
        return False
    return any(isinstance(tokens.get(key), str) and tokens[key].strip() for key in LOGIN_TOKEN_KEYS)


def chatgpt_auth_has_login_token(auth: dict[str, Any] | None) -> bool:
    if not isinstance(auth, dict):
        return False
    return auth_tokens_have_login_secret(auth.get("tokens"))
