from __future__ import annotations

import copy
import json
import os
import re
import shutil
import tempfile
import tomllib
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Mapping
from urllib.parse import parse_qsl, quote, unquote, urlencode, urlsplit, urlunsplit

import requests
import zstandard


ROUTER_MARKER = "# Managed by Codex Mate model router"
DEFAULT_ROUTER_BASE_URL = "http://127.0.0.1:57321/v1"
DEFAULT_OFFICIAL_BASE_URL = "https://chatgpt.com/backend-api/codex"
CATALOG_FILENAME = "model-catalog.json"
STATE_FILENAME = "model-router-state.json"
PROVIDER_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]+$")
RESERVED_PROVIDER_IDS = {"openai", "ollama", "lmstudio"}
FORWARD_HEADERS = (
    "authorization",
    "chatgpt-account-id",
    "content-encoding",
    "openai-beta",
    "originator",
    "session_id",
    "session-id",
    "thread-id",
    "x-client-request-id",
    "x-codex-beta-features",
    "x-codex-installation-id",
    "x-codex-parent-thread-id",
    "x-codex-turn-metadata",
    "x-codex-turn-state",
    "x-codex-window-id",
    "x-oai-attestation",
    "x-openai-subagent",
    "x-responsesapi-include-timing-metrics",
)
MANAGED_ROOT_KEYS = ("model_provider", "openai_base_url", "model_catalog_json", "model")
SUPPORTED_RESPONSE_PATHS = {
    "/responses": "responses",
    "/v1/responses": "responses",
    "/responses/compact": "responses/compact",
    "/v1/responses/compact": "responses/compact",
}


class ModelRouterError(RuntimeError):
    def __init__(self, message: str, *, status: int = 400):
        super().__init__(message)
        self.status = status


@dataclass(frozen=True)
class RouteTarget:
    provider: str
    model: str
    url: str
    headers: dict[str, str]
    official: bool


def default_codex_home() -> Path:
    return Path.home() / ".codex"


def default_codex_mate_home() -> Path:
    return Path.home() / ".codex-mate"


def codex_home_path(value: str | Path | None = None) -> Path:
    return Path(value).expanduser() if value is not None else default_codex_home()


def codex_mate_home_path(value: str | Path | None = None) -> Path:
    return Path(value).expanduser() if value is not None else default_codex_mate_home()


def config_path_for(codex_home: str | Path | None = None) -> Path:
    return codex_home_path(codex_home) / "config.toml"


def catalog_path_for(codex_mate_home: str | Path | None = None) -> Path:
    return codex_mate_home_path(codex_mate_home) / CATALOG_FILENAME


def state_path_for(codex_mate_home: str | Path | None = None) -> Path:
    return codex_mate_home_path(codex_mate_home) / STATE_FILENAME


def read_toml(path: Path) -> dict[str, Any]:
    try:
        value = tomllib.loads(path.read_text(encoding="utf-8"))
    except (OSError, tomllib.TOMLDecodeError):
        return {}
    return value if isinstance(value, dict) else {}


def read_json(path: Path) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return value if isinstance(value, dict) else {}


def atomic_write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    mode = path.stat().st_mode if path.exists() else None
    handle = tempfile.NamedTemporaryFile(
        mode="w",
        encoding="utf-8",
        dir=path.parent,
        prefix=f".{path.name}.",
        suffix=".tmp",
        delete=False,
    )
    tmp_path = Path(handle.name)
    try:
        with handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())
        if mode is not None:
            os.chmod(tmp_path, mode)
        os.replace(tmp_path, path)
    finally:
        try:
            tmp_path.unlink()
        except FileNotFoundError:
            pass


def atomic_write_json(path: Path, payload: Mapping[str, Any]) -> None:
    atomic_write_text(path, json.dumps(payload, ensure_ascii=False, indent=2) + "\n")


def _is_table_header(line: str) -> bool:
    stripped = line.strip()
    return stripped.startswith("[") and stripped.endswith("]")


def _assignment_key(line: str) -> str:
    stripped = line.strip()
    if not stripped or stripped.startswith("#") or "=" not in stripped:
        return ""
    return stripped.split("=", 1)[0].strip()


def _root_end(lines: list[str]) -> int:
    for index, line in enumerate(lines):
        if _is_table_header(line):
            return index
    return len(lines)


def _remove_root_assignment(lines: list[str], key: str) -> list[str]:
    end = _root_end(lines)
    return [line for index, line in enumerate(lines) if not (index < end and _assignment_key(line) == key)]


def _upsert_root_assignment(lines: list[str], key: str, value: str) -> list[str]:
    end = _root_end(lines)
    for index in range(end):
        if _assignment_key(lines[index]) == key:
            newline = "\n" if lines[index].endswith("\n") else ""
            lines[index] = f"{key} = {value}{newline}"
            return lines
    lines.insert(end, f"{key} = {value}\n")
    return lines


def _toml_string(value: str) -> str:
    return json.dumps(value, ensure_ascii=False)


def _insert_router_marker(lines: list[str]) -> list[str]:
    lines = [line for line in lines if line.strip() != ROUTER_MARKER]
    end = _root_end(lines)
    positions = [
        index
        for index in range(end)
        if _assignment_key(lines[index]) in {"model_provider", "openai_base_url", "model_catalog_json"}
    ]
    insert_at = min(positions) if positions else end
    lines.insert(insert_at, ROUTER_MARKER + "\n")
    return lines


def set_router_root_config(
    text: str,
    *,
    catalog_path: Path,
    router_base_url: str = DEFAULT_ROUTER_BASE_URL,
    model: str = "",
) -> str:
    lines = text.splitlines(keepends=True)
    lines = [line for line in lines if line.strip() != ROUTER_MARKER]
    lines = _upsert_root_assignment(lines, "model_provider", _toml_string("openai"))
    lines = _upsert_root_assignment(lines, "openai_base_url", _toml_string(router_base_url))
    lines = _upsert_root_assignment(lines, "model_catalog_json", _toml_string(str(catalog_path)))
    if model:
        lines = _upsert_root_assignment(lines, "model", _toml_string(model))
    return "".join(_insert_router_marker(lines))


def restore_root_config(text: str, previous_root: Mapping[str, Any]) -> str:
    lines = [line for line in text.splitlines(keepends=True) if line.strip() != ROUTER_MARKER]
    for key in MANAGED_ROOT_KEYS:
        lines = _remove_root_assignment(lines, key)
        saved = previous_root.get(key)
        if isinstance(saved, dict) and saved.get("present") is True:
            value = saved.get("value")
            if isinstance(value, str):
                lines = _upsert_root_assignment(lines, key, _toml_string(value))
    return "".join(lines)


def set_official_root_config(text: str, *, model: str = "") -> str:
    lines = [line for line in text.splitlines(keepends=True) if line.strip() != ROUTER_MARKER]
    for key in MANAGED_ROOT_KEYS:
        lines = _remove_root_assignment(lines, key)
    lines = _upsert_root_assignment(lines, "model_provider", _toml_string("openai"))
    if model:
        lines = _upsert_root_assignment(lines, "model", _toml_string(model))
    return "".join(lines)


def _previous_root(config: Mapping[str, Any]) -> dict[str, dict[str, Any]]:
    return {
        key: {
            "present": key in config,
            "value": config.get(key) if isinstance(config.get(key), str) else "",
        }
        for key in MANAGED_ROOT_KEYS
    }


def _routed_model(provider: str, model: str) -> str:
    provider = provider.strip()
    model = model.strip()
    if not provider or provider == "openai" or not model:
        return model
    return f"{provider}/{encode_model_id(model)}"


def encode_model_id(model: str) -> str:
    return quote(model, safe="-._~")


def decode_model_id(model: str) -> str:
    return unquote(model)


def split_routed_model(model: str, config: Mapping[str, Any]) -> tuple[str, str] | None:
    if "/" not in model:
        return None
    provider_name, encoded_model = model.split("/", 1)
    providers = config.get("model_providers")
    if not isinstance(providers, dict) or provider_name not in providers:
        return None
    return provider_name, decode_model_id(encoded_model)


def router_enabled(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
) -> bool:
    config = read_toml(config_path_for(codex_home))
    if str(config.get("model_provider") or "openai") != "openai":
        return False
    base_url = str(config.get("openai_base_url") or "")
    catalog = str(config.get("model_catalog_json") or "")
    parsed = urlsplit(base_url)
    if parsed.scheme != "http" or (parsed.hostname or "").lower() not in {"127.0.0.1", "localhost", "::1"}:
        return False
    try:
        configured_catalog = Path(catalog).expanduser().resolve()
    except (OSError, RuntimeError):
        return False
    if codex_mate_home is None:
        return configured_catalog.name == CATALOG_FILENAME
    try:
        expected_catalog = catalog_path_for(codex_mate_home).resolve()
    except (OSError, RuntimeError):
        return False
    return configured_catalog == expected_catalog


def backup_config(config_path: Path) -> Path:
    backup_dir = config_path.parent / "codex_mate_config_backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    candidate = backup_dir / f"config.toml.model-router.{stamp}.bak"
    sequence = 1
    while candidate.exists():
        candidate = backup_dir / f"config.toml.model-router.{stamp}.{sequence}.bak"
        sequence += 1
    shutil.copy2(config_path, candidate)
    return candidate


def _native_catalog(
    codex_home: Path,
    codex_mate_home: Path,
    *,
    source_config: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    configured = str((source_config or {}).get("model_catalog_json") or "").strip()
    candidates: list[Path] = []
    if configured:
        configured_path = Path(configured).expanduser()
        if not configured_path.is_absolute():
            configured_path = codex_home / configured_path
        if configured_path.resolve() != catalog_path_for(codex_mate_home).resolve():
            candidates.append(configured_path)
    candidates.append(codex_home / "models_cache.json")
    for path in candidates:
        payload = read_json(path)
        if isinstance(payload.get("models"), list):
            return payload
    return {"models": []}


def _provider_config(config: Mapping[str, Any], name: str) -> dict[str, Any]:
    providers = config.get("model_providers")
    if not isinstance(providers, dict):
        return {}
    value = providers.get(name)
    return dict(value) if isinstance(value, dict) else {}


def validate_provider_id(value: str) -> str:
    provider_id = value.strip()
    if not provider_id or not PROVIDER_ID_PATTERN.fullmatch(provider_id):
        raise ModelRouterError("Provider ID 只能包含英文字母、数字、下划线和连字符。")
    if provider_id.lower() in RESERVED_PROVIDER_IDS:
        raise ModelRouterError(f"不能管理保留的 provider：{provider_id}。")
    return provider_id


def _provider_table_bounds(lines: list[str], provider_id: str) -> tuple[int, int] | None:
    headers = {
        f"[model_providers.{provider_id}]",
        f"[model_providers.{_toml_string(provider_id)}]",
    }
    start = next((index for index, line in enumerate(lines) if line.strip() in headers), None)
    if start is None:
        return None
    end = next((index for index in range(start + 1, len(lines)) if _is_table_header(lines[index])), len(lines))
    return start, end


def _toml_collection_delta(value: str) -> int:
    delta = 0
    quote_char = ""
    escaped = False
    for char in value:
        if quote_char:
            if quote_char == '"' and escaped:
                escaped = False
            elif quote_char == '"' and char == "\\":
                escaped = True
            elif char == quote_char:
                quote_char = ""
            continue
        if char in {'"', "'"}:
            quote_char = char
        elif char in "[{":
            delta += 1
        elif char in "]}":
            delta -= 1
        elif char == "#":
            break
    return delta


def _assignment_end(lines: list[str], start: int, limit: int) -> int:
    first = lines[start].split("=", 1)[1] if "=" in lines[start] else ""
    depth = _toml_collection_delta(first)
    end = start + 1
    while depth > 0 and end < limit:
        depth += _toml_collection_delta(lines[end])
        end += 1
    return end


def _set_table_assignment(
    lines: list[str],
    *,
    start: int,
    end: int,
    key: str,
    value: str | None,
) -> tuple[list[str], int]:
    found = next((index for index in range(start + 1, end) if _assignment_key(lines[index]) == key), None)
    found_end = _assignment_end(lines, found, end) if found is not None else None
    if value is None:
        if found is not None and found_end is not None:
            removed = found_end - found
            del lines[found:found_end]
            end -= removed
        return lines, end
    if found is None:
        lines.insert(end, f"{key} = {value}\n")
        return lines, end + 1
    newline = "\n" if lines[found].endswith("\n") else ""
    lines[found] = f"{key} = {value}{newline}"
    if found_end is not None and found_end > found + 1:
        removed = found_end - found - 1
        del lines[found + 1:found_end]
        end -= removed
    return lines, end


def _remove_provider_table(lines: list[str], provider_id: str) -> list[str]:
    bounds = _provider_table_bounds(lines, provider_id)
    if bounds is None:
        return lines
    start, end = bounds
    nested_prefixes = (
        f"[model_providers.{provider_id}.",
        f"[model_providers.{_toml_string(provider_id)}.",
    )
    while end < len(lines):
        stripped = lines[end].strip()
        if _is_table_header(lines[end]) and not stripped.startswith(nested_prefixes):
            break
        end += 1
    if start > 0 and not lines[start - 1].strip():
        start -= 1
    del lines[start:end]
    return lines


def _normalized_models(value: object) -> list[str]:
    if isinstance(value, str):
        raw_items = re.split(r"[\r\n,]+", value)
    elif isinstance(value, list):
        raw_items = [str(item) for item in value]
    else:
        raw_items = []
    return list(dict.fromkeys(item.strip() for item in raw_items if item.strip()))


def _toml_string_array(values: list[str]) -> str:
    return "[" + ", ".join(_toml_string(value) for value in values) + "]"


def _catalog_models_by_provider(codex_mate_home: Path) -> dict[str, list[str]]:
    catalog = read_json(catalog_path_for(codex_mate_home))
    rows = catalog.get("models")
    result: dict[str, list[str]] = {}
    if not isinstance(rows, list):
        return result
    for item in rows:
        slug = item.get("slug") if isinstance(item, dict) else None
        if not isinstance(slug, str) or "/" not in slug:
            continue
        provider_id, encoded_model = slug.split("/", 1)
        result.setdefault(provider_id, []).append(decode_model_id(encoded_model))
    return {name: list(dict.fromkeys(models)) for name, models in result.items()}


def _official_fallback_model(codex_mate_home: Path, preferred: str) -> str:
    catalog = read_json(catalog_path_for(codex_mate_home))
    rows = catalog.get("models")
    model_rows = rows if isinstance(rows, list) else []
    native_models = [
        str(item["slug"])
        for item in model_rows
        if (
            isinstance(item, dict)
            and isinstance(item.get("slug"), str)
            and "/" not in str(item["slug"])
            and item.get("visibility", "list") != "hide"
        )
    ]
    if preferred in native_models:
        return preferred
    return native_models[0] if native_models else preferred


def _config_with_cached_models(
    config: Mapping[str, Any],
    codex_mate_home: Path,
    *,
    skip_provider_ids: set[str] | None = None,
) -> dict[str, Any]:
    updated = copy.deepcopy(dict(config))
    providers = updated.get("model_providers")
    if not isinstance(providers, dict):
        return updated
    cached = _catalog_models_by_provider(codex_mate_home)
    skipped = skip_provider_ids or set()
    for provider_id, provider in providers.items():
        if str(provider_id) in skipped or not isinstance(provider, dict) or _explicit_provider_models(provider):
            continue
        models = cached.get(str(provider_id), [])
        if models:
            provider["models"] = models
    return updated


def _record_provider_backup(codex_mate_home: Path, backup_path: Path) -> None:
    state_path = state_path_for(codex_mate_home)
    state = read_json(state_path)
    state["last_provider_backup_path"] = str(backup_path)
    state["last_provider_backup_at"] = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    atomic_write_json(state_path, state)


def _write_provider_config(
    *,
    config_path: Path,
    codex_mate_home: Path,
    original_text: str,
    updated_text: str,
) -> Path | None:
    if updated_text == original_text:
        return None
    try:
        tomllib.loads(updated_text)
    except tomllib.TOMLDecodeError as exc:
        raise ModelRouterError(f"生成的 provider 配置无效：{exc}") from exc
    backup_path = backup_config(config_path)
    atomic_write_text(config_path, updated_text)
    _record_provider_backup(codex_mate_home, backup_path)
    return backup_path


def _provider_api_key(provider: Mapping[str, Any]) -> str:
    for key in ("experimental_bearer_token", "api_key"):
        value = provider.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    env_key = provider.get("env_key")
    if isinstance(env_key, str) and env_key.strip():
        return os.environ.get(env_key.strip(), "").strip()
    return ""


def _provider_static_headers(provider: Mapping[str, Any]) -> dict[str, str]:
    headers: dict[str, str] = {}
    raw_headers = provider.get("http_headers")
    if isinstance(raw_headers, dict):
        for key, value in raw_headers.items():
            if isinstance(key, str) and isinstance(value, str):
                headers[key] = value
    env_headers = provider.get("env_http_headers")
    if isinstance(env_headers, dict):
        for key, env_name in env_headers.items():
            if not isinstance(key, str) or not isinstance(env_name, str):
                continue
            value = os.environ.get(env_name, "")
            if value:
                headers[key] = value
    return headers


def _provider_endpoint(provider: Mapping[str, Any], suffix: str) -> str:
    base_url = str(provider.get("base_url") or "").strip()
    parsed = urlsplit(base_url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ModelRouterError("第三方供应商的 base_url 无效。")
    if parsed.scheme == "http" and (parsed.hostname or "").lower() not in {"127.0.0.1", "localhost", "::1"}:
        raise ModelRouterError("为避免 API Key 明文传输，远程供应商必须使用 HTTPS。")
    path = parsed.path.rstrip("/")
    if path.endswith("/v1"):
        path = f"{path}/{suffix}"
    else:
        path = f"{path}/v1/{suffix}" if path else f"/v1/{suffix}"
    query = list(parse_qsl(parsed.query, keep_blank_values=True))
    configured_query = provider.get("query_params")
    if isinstance(configured_query, dict):
        query.extend((str(key), str(value)) for key, value in configured_query.items())
    return urlunsplit((parsed.scheme, parsed.netloc, path, urlencode(query), ""))


def _explicit_provider_models(provider: Mapping[str, Any]) -> list[str]:
    models: list[str] = []
    raw_models = provider.get("models")
    if isinstance(raw_models, list):
        models.extend(str(item).strip() for item in raw_models if str(item).strip())
    raw_model = provider.get("model")
    if isinstance(raw_model, str) and raw_model.strip():
        models.append(raw_model.strip())
    return list(dict.fromkeys(models))


def _discover_provider_models(
    provider: Mapping[str, Any],
    *,
    session: requests.Session | None = None,
    timeout: float = 8.0,
) -> list[str]:
    if str(provider.get("wire_api") or "responses").lower() not in {"responses", ""}:
        return []
    api_key = _provider_api_key(provider)
    if not api_key:
        return []
    try:
        url = _provider_endpoint(provider, "models")
    except ModelRouterError:
        return []
    headers = {"Accept": "application/json", "Authorization": f"Bearer {api_key}"}
    headers.update(_provider_static_headers(provider))
    client = session or requests.Session()
    response: requests.Response | None = None
    try:
        response = client.get(url, headers=headers, timeout=timeout)
        response.raise_for_status()
        payload = response.json()
    except (requests.RequestException, ValueError):
        return []
    finally:
        if response is not None:
            response.close()
        if session is None:
            client.close()
    rows = payload.get("data") if isinstance(payload, dict) else None
    if not isinstance(rows, list):
        return []
    models = []
    for row in rows[:500]:
        if not isinstance(row, dict):
            continue
        model = row.get("id")
        if isinstance(model, str) and model.strip():
            models.append(model.strip())
    return list(dict.fromkeys(models))


def _clone_catalog_entry(
    native_models: list[dict[str, Any]],
    *,
    provider_name: str,
    provider_title: str,
    model: str,
    priority: int,
) -> dict[str, Any]:
    exact = next((row for row in native_models if row.get("slug") == model), None)
    template = exact or next((row for row in native_models if row.get("visibility") == "list"), None)
    entry = copy.deepcopy(template or {})
    slug = f"{provider_name}/{encode_model_id(model)}"
    entry.update(
        {
            "slug": slug,
            "display_name": f"{provider_title} · {model}",
            "description": f"通过 Codex Mate 路由到 {provider_title}。",
            "priority": priority,
            "visibility": "list",
            "supported_in_api": True,
        }
    )
    entry.pop("prefer_websockets", None)
    entry.pop("supports_websockets", None)
    return entry


def build_merged_catalog(
    config: Mapping[str, Any],
    native_catalog: Mapping[str, Any],
    *,
    discover: bool = True,
    session: requests.Session | None = None,
    fallback_model: str = "",
) -> tuple[dict[str, Any], dict[str, list[str]]]:
    native_rows = native_catalog.get("models")
    native_models = []
    if isinstance(native_rows, list):
        for row in native_rows:
            if not isinstance(row, dict) or not isinstance(row.get("slug"), str) or "/" in str(row.get("slug")):
                continue
            entry = copy.deepcopy(row)
            entry.pop("prefer_websockets", None)
            entry.pop("supports_websockets", None)
            native_models.append(entry)
    providers = config.get("model_providers")
    provider_map = providers if isinstance(providers, dict) else {}
    configured_model = str(config.get("model") or "").strip()
    routed_current = split_routed_model(configured_model, config)
    fallback = fallback_model.strip()
    if not fallback and configured_model and "/" not in configured_model:
        fallback = configured_model

    routed_models: dict[str, list[str]] = {}
    for name, raw_provider in provider_map.items():
        if not isinstance(name, str) or name in {"openai", "ollama", "lmstudio"} or not isinstance(raw_provider, dict):
            continue
        if str(raw_provider.get("wire_api") or "responses").strip().lower() not in {"", "responses"}:
            continue
        if not str(raw_provider.get("base_url") or "").strip() or not _provider_api_key(raw_provider):
            continue
        models = _explicit_provider_models(raw_provider)
        if routed_current and routed_current[0] == name:
            models.insert(0, routed_current[1])
        if discover:
            models.extend(_discover_provider_models(raw_provider, session=session))
        models = list(dict.fromkeys(model for model in models if model))
        if not models and fallback:
            models = [fallback]
        if models:
            routed_models[name] = models

    max_priority = max(
        (int(row.get("priority", 0)) for row in native_models if isinstance(row.get("priority"), (int, float))),
        default=0,
    )
    routed_entries: list[dict[str, Any]] = []
    next_priority = max_priority + 1
    for provider_name, models in routed_models.items():
        provider = _provider_config(config, provider_name)
        provider_title = str(provider.get("name") or provider_name)
        for model in models:
            routed_entries.append(
                _clone_catalog_entry(
                    native_models,
                    provider_name=provider_name,
                    provider_title=provider_title,
                    model=model,
                    priority=next_priority,
                )
            )
            next_priority += 1

    merged = {key: copy.deepcopy(value) for key, value in native_catalog.items() if key != "models"}
    merged["models"] = native_models + routed_entries
    return merged, routed_models


def sync_catalog(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
    discover: bool = True,
    session: requests.Session | None = None,
    config_data: Mapping[str, Any] | None = None,
    source_config: Mapping[str, Any] | None = None,
    fallback_model: str = "",
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    config = dict(config_data) if config_data is not None else read_toml(codex_root / "config.toml")
    catalog_source = source_config
    if catalog_source is None:
        state = read_json(state_path_for(mate_root))
        previous_root = state.get("previous_root")
        previous_catalog = previous_root.get("model_catalog_json") if isinstance(previous_root, dict) else None
        if isinstance(previous_catalog, dict) and previous_catalog.get("present") is True:
            previous_value = previous_catalog.get("value")
            if isinstance(previous_value, str) and previous_value:
                catalog_source = {"model_catalog_json": previous_value}
    native = _native_catalog(codex_root, mate_root, source_config=catalog_source or config)
    merged, routed_models = build_merged_catalog(
        config,
        native,
        discover=discover,
        session=session,
        fallback_model=fallback_model,
    )
    catalog_path = catalog_path_for(mate_root)
    atomic_write_json(catalog_path, merged)
    return {
        "status": "updated",
        "catalog_path": str(catalog_path),
        "native_models": sum(
            1
            for item in merged["models"]
            if isinstance(item, dict) and isinstance(item.get("slug"), str) and "/" not in item["slug"]
        ),
        "routed_models": sum(len(items) for items in routed_models.values()),
        "providers": {name: list(models) for name, models in routed_models.items()},
        "restart_required": True,
    }


def enable(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
    router_base_url: str = DEFAULT_ROUTER_BASE_URL,
    discover: bool = True,
    session: requests.Session | None = None,
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    config_path = codex_root / "config.toml"
    config_path.parent.mkdir(parents=True, exist_ok=True)
    if not config_path.exists():
        atomic_write_text(config_path, "")
    original_text = config_path.read_text(encoding="utf-8")
    original_config = read_toml(config_path)
    existing_state = read_json(state_path_for(mate_root))
    already_enabled = router_enabled(codex_root, codex_mate_home=mate_root)

    if already_enabled and existing_state.get("config_backup_path"):
        backup_path = Path(str(existing_state["config_backup_path"]))
        previous_root = existing_state.get("previous_root")
        if not isinstance(previous_root, dict):
            previous_root = _previous_root(original_config)
        previous_provider = str(existing_state.get("previous_provider") or "")
        previous_model = str(existing_state.get("previous_model") or "")
    else:
        backup_path = backup_config(config_path)
        previous_root = _previous_root(original_config)
        previous_provider = str(original_config.get("model_provider") or "openai")
        previous_model = str(original_config.get("model") or "")

    selected_model = str(original_config.get("model") or "")
    if not already_enabled:
        selected_model = _routed_model(previous_provider, selected_model)
    updated_text = set_router_root_config(
        original_text,
        catalog_path=catalog_path_for(mate_root),
        router_base_url=router_base_url,
        model=selected_model,
    )
    try:
        updated_config = tomllib.loads(updated_text)
    except tomllib.TOMLDecodeError as exc:
        raise ModelRouterError(f"生成的 Codex 配置无效：{exc}") from exc

    catalog = sync_catalog(
        codex_root,
        codex_mate_home=mate_root,
        discover=discover,
        session=session,
        config_data=updated_config,
        source_config=original_config,
        fallback_model=previous_model,
    )
    if updated_text != original_text:
        atomic_write_text(config_path, updated_text)
    state = {
        "version": 1,
        "enabled": True,
        "enabled_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "config_path": str(config_path),
        "config_backup_path": str(backup_path),
        "catalog_path": str(catalog_path_for(mate_root)),
        "router_base_url": router_base_url,
        "previous_root": previous_root,
        "previous_provider": previous_provider,
        "previous_model": previous_model,
    }
    atomic_write_json(state_path_for(mate_root), state)
    return {
        "status": "skipped" if already_enabled and updated_text == original_text else "updated",
        "enabled": True,
        "config_path": str(config_path),
        "config_backup_path": str(backup_path),
        "model_provider": "openai",
        "openai_base_url": router_base_url,
        "selected_model": selected_model,
        "catalog": catalog,
        "restart_required": True,
    }


def disable(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    config_path = codex_root / "config.toml"
    state_path = state_path_for(mate_root)
    state = read_json(state_path)
    previous_root = state.get("previous_root")
    if not isinstance(previous_root, dict):
        raise ModelRouterError("找不到启用前的根配置记录；请使用 model-router restore 恢复备份。")
    text = config_path.read_text(encoding="utf-8") if config_path.exists() else ""
    updated = restore_root_config(text, previous_root)
    if updated != text:
        atomic_write_text(config_path, updated)
    state["enabled"] = False
    state["disabled_at"] = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    atomic_write_json(state_path, state)
    return {
        "status": "updated" if updated != text else "skipped",
        "enabled": False,
        "config_path": str(config_path),
        "restart_required": True,
    }


def restore_backup(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    config_path = codex_root / "config.toml"
    state_path = state_path_for(mate_root)
    state = read_json(state_path)
    backup_raw = state.get("config_backup_path")
    backup_path = Path(str(backup_raw)).expanduser() if backup_raw else Path()
    if not backup_raw or not backup_path.is_file():
        raise ModelRouterError("找不到可用的 config.toml 路由器备份。")
    atomic_write_text(config_path, backup_path.read_text(encoding="utf-8"))
    state["enabled"] = False
    state["restored_at"] = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    atomic_write_json(state_path, state)
    return {
        "status": "updated",
        "enabled": False,
        "config_path": str(config_path),
        "restored_from": str(backup_path),
        "restart_required": True,
    }


def emergency_official(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
) -> dict[str, Any]:
    """Back up config.toml and remove every root-level router redirect.

    This deliberately leaves provider tables, credentials, task databases, and
    session files untouched. It is the fail-safe used by the clickable macOS
    recovery script when Codex cannot reach the local router.
    """
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    config_path = codex_root / "config.toml"
    config_path.parent.mkdir(parents=True, exist_ok=True)
    if not config_path.exists():
        atomic_write_text(config_path, "")

    original_text = config_path.read_text(encoding="utf-8")
    original_config = read_toml(config_path)
    state_path = state_path_for(mate_root)
    state = read_json(state_path)
    previous_root = state.get("previous_root")

    preferred_model = ""
    if isinstance(previous_root, dict):
        previous_model = previous_root.get("model")
        if isinstance(previous_model, dict) and previous_model.get("present") is True:
            value = previous_model.get("value")
            if isinstance(value, str) and "/" not in value:
                preferred_model = value.strip()
    if not preferred_model:
        current_model = str(original_config.get("model") or "").strip()
        routed = split_routed_model(current_model, original_config)
        if routed is not None:
            preferred_model = routed[1]
        elif "/" not in current_model:
            preferred_model = current_model
    selected_model = _official_fallback_model(mate_root, preferred_model)
    if "/" in selected_model:
        selected_model = ""

    backup_path = backup_config(config_path)
    updated_text = set_official_root_config(original_text, model=selected_model)
    try:
        parsed = tomllib.loads(updated_text)
    except tomllib.TOMLDecodeError as exc:
        raise ModelRouterError(f"生成的官方 Codex 配置无效：{exc}") from exc
    if parsed.get("model_provider") != "openai":
        raise ModelRouterError("无法将 Codex 切回官方 provider。")
    if updated_text != original_text:
        atomic_write_text(config_path, updated_text)

    state["enabled"] = False
    state["emergency_official_at"] = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    state["emergency_backup_path"] = str(backup_path)
    atomic_write_json(state_path, state)
    return {
        "status": "updated" if updated_text != original_text else "skipped",
        "enabled": False,
        "config_path": str(config_path),
        "config_backup_path": str(backup_path),
        "model_provider": "openai",
        "openai_base_url": "",
        "selected_model": selected_model,
        "task_history_touched": False,
        "restart_required": True,
    }


def status(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    config_path = codex_root / "config.toml"
    config = read_toml(config_path)
    catalog_path = catalog_path_for(mate_root)
    catalog = read_json(catalog_path)
    models = catalog.get("models")
    model_rows = models if isinstance(models, list) else []
    providers = config.get("model_providers")
    provider_rows = providers if isinstance(providers, dict) else {}
    return {
        "enabled": router_enabled(codex_root, codex_mate_home=mate_root),
        "config_path": str(config_path),
        "state_path": str(state_path_for(mate_root)),
        "catalog_path": str(catalog_path),
        "catalog_present": catalog_path.is_file(),
        "model_provider": str(config.get("model_provider") or "openai"),
        "openai_base_url": str(config.get("openai_base_url") or ""),
        "selected_model": str(config.get("model") or ""),
        "native_models": sum(
            1
            for item in model_rows
            if isinstance(item, dict) and isinstance(item.get("slug"), str) and "/" not in item["slug"]
        ),
        "routed_models": sum(
            1
            for item in model_rows
            if isinstance(item, dict) and isinstance(item.get("slug"), str) and "/" in item["slug"]
        ),
        "providers": [
            {
                "name": name,
                "wire_api": str(value.get("wire_api") or "responses"),
                "base_url_present": bool(value.get("base_url")),
                "api_key_present": bool(_provider_api_key(value)),
            }
            for name, value in provider_rows.items()
            if isinstance(name, str) and isinstance(value, dict) and name != "openai"
        ],
        "backup_path": str(read_json(state_path_for(mate_root)).get("config_backup_path") or ""),
    }


def providers_status(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    config = read_toml(codex_root / "config.toml")
    providers = config.get("model_providers")
    provider_map = providers if isinstance(providers, dict) else {}
    cached_models = _catalog_models_by_provider(mate_root)
    selected_model = str(config.get("model") or "")
    selected_route = split_routed_model(selected_model, config)
    rows = []
    for provider_id, raw_provider in provider_map.items():
        if (
            not isinstance(provider_id, str)
            or provider_id.lower() in RESERVED_PROVIDER_IDS
            or not isinstance(raw_provider, dict)
        ):
            continue
        explicit_models = _explicit_provider_models(raw_provider)
        models = explicit_models or cached_models.get(provider_id, [])
        rows.append(
            {
                "id": provider_id,
                "name": str(raw_provider.get("name") or provider_id),
                "base_url": str(raw_provider.get("base_url") or ""),
                "wire_api": str(raw_provider.get("wire_api") or "responses"),
                "api_key_present": bool(_provider_api_key(raw_provider)),
                "models": models,
                "models_source": "config" if explicit_models else ("catalog" if models else "none"),
                "selected": bool(selected_route and selected_route[0] == provider_id),
                "routeable": (
                    str(raw_provider.get("wire_api") or "responses").strip().lower() in {"", "responses"}
                    and bool(raw_provider.get("base_url"))
                    and bool(_provider_api_key(raw_provider))
                ),
            }
        )
    state = read_json(state_path_for(mate_root))
    last_backup = str(state.get("last_provider_backup_path") or "")
    return {
        "status": "ok",
        "enabled": router_enabled(codex_root, codex_mate_home=mate_root),
        "model_provider": str(config.get("model_provider") or "openai"),
        "selected_model": selected_model,
        "providers": rows,
        "last_backup_path": last_backup,
        "can_undo": bool(last_backup and Path(last_backup).is_file()),
    }


def save_provider(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
    provider_data: Mapping[str, Any],
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    if not router_enabled(codex_root, codex_mate_home=mate_root):
        raise ModelRouterError("请先启用 Codex Mate 本地模型路由。")
    provider_id = validate_provider_id(str(provider_data.get("id") or ""))
    original_id = str(provider_data.get("original_id") or provider_id).strip()
    if original_id and original_id != provider_id:
        raise ModelRouterError("Provider ID 不能直接改名；请新建 provider，确认可用后再删除旧项。")
    display_name = str(provider_data.get("name") or provider_id).strip() or provider_id
    base_url = str(provider_data.get("base_url") or "").strip()
    if not base_url:
        raise ModelRouterError("Base URL 不能为空。")
    wire_api = str(provider_data.get("wire_api") or "responses").strip().lower()
    if wire_api != "responses":
        raise ModelRouterError("原生模型菜单路由只支持 Responses API。")
    _provider_endpoint({"base_url": base_url}, "models")
    models_supplied = "models" in provider_data
    models = _normalized_models(provider_data.get("models")) if models_supplied else []
    api_key = str(provider_data.get("api_key") or "").strip()

    config_path = codex_root / "config.toml"
    original_text = config_path.read_text(encoding="utf-8") if config_path.exists() else ""
    original_config = read_toml(config_path)
    existing = _provider_config(original_config, provider_id)
    existing_providers = original_config.get("model_providers")
    is_new = not isinstance(existing_providers, dict) or provider_id not in existing_providers
    old_catalog_models = _catalog_models_by_provider(mate_root).get(provider_id, [])
    old_models = _explicit_provider_models(existing) or old_catalog_models
    if not models_supplied:
        models = old_models
    if not api_key and not _provider_api_key(existing):
        raise ModelRouterError("Provider 必须填写 API Key。")

    lines = original_text.splitlines(keepends=True)
    bounds = _provider_table_bounds(lines, provider_id)
    if bounds is None:
        if lines and not lines[-1].endswith("\n"):
            lines[-1] += "\n"
        if lines and lines[-1].strip():
            lines.append("\n")
        lines.append(f"[model_providers.{provider_id}]\n")
        bounds = (len(lines) - 1, len(lines))
    start, end = bounds
    assignments: list[tuple[str, str | None]] = [
        ("name", _toml_string(display_name)),
        ("base_url", _toml_string(base_url)),
        ("wire_api", _toml_string("responses")),
        ("requires_openai_auth", "true"),
    ]
    if models_supplied:
        assignments.append(("models", _toml_string_array(models) if models else None))
    if api_key:
        assignments.append(("experimental_bearer_token", _toml_string(api_key)))
    for key, value in assignments:
        lines, end = _set_table_assignment(lines, start=start, end=end, key=key, value=value)
    updated_text = set_router_root_config(
        "".join(lines),
        catalog_path=catalog_path_for(mate_root),
        router_base_url=str(original_config.get("openai_base_url") or DEFAULT_ROUTER_BASE_URL),
        model=str(original_config.get("model") or ""),
    )
    backup_path = _write_provider_config(
        config_path=config_path,
        codex_mate_home=mate_root,
        original_text=original_text,
        updated_text=updated_text,
    )
    updated_config = read_toml(config_path)
    catalog = sync_catalog(
        codex_root,
        codex_mate_home=mate_root,
        discover=False,
        config_data=_config_with_cached_models(
            updated_config,
            mate_root,
            skip_provider_ids={provider_id} if models_supplied and not models else None,
        ),
    )
    catalog_changed = (
        is_new
        or display_name != str(existing.get("name") or provider_id)
        or (models_supplied and models != old_models)
    )
    return {
        "status": "updated" if backup_path else "skipped",
        "provider": next(
            (row for row in providers_status(codex_root, codex_mate_home=mate_root)["providers"] if row["id"] == provider_id),
            {},
        ),
        "backup_path": str(backup_path or ""),
        "catalog": catalog,
        "restart_required": catalog_changed,
        "hot_reload": not catalog_changed,
        "message": "Provider 已保存。模型菜单有变化，重启 Codex 后显示。" if catalog_changed else "Provider 已保存，新的地址和 API Key 已立即生效。",
    }


def delete_provider(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
    provider_id: str,
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    if not router_enabled(codex_root, codex_mate_home=mate_root):
        raise ModelRouterError("请先启用 Codex Mate 本地模型路由。")
    provider_id = validate_provider_id(provider_id)
    config_path = codex_root / "config.toml"
    original_text = config_path.read_text(encoding="utf-8")
    config = read_toml(config_path)
    if not _provider_config(config, provider_id):
        raise ModelRouterError(f"Provider 不存在：{provider_id}。", status=404)
    lines = _remove_provider_table(original_text.splitlines(keepends=True), provider_id)
    selected = split_routed_model(str(config.get("model") or ""), config)
    fallback_model = ""
    if selected and selected[0] == provider_id:
        fallback_model = _official_fallback_model(mate_root, selected[1])
        lines = _upsert_root_assignment(lines, "model", _toml_string(fallback_model))
    updated_text = set_router_root_config(
        "".join(lines),
        catalog_path=catalog_path_for(mate_root),
        router_base_url=str(config.get("openai_base_url") or DEFAULT_ROUTER_BASE_URL),
        model=fallback_model or str(config.get("model") or ""),
    )
    backup_path = _write_provider_config(
        config_path=config_path,
        codex_mate_home=mate_root,
        original_text=original_text,
        updated_text=updated_text,
    )
    updated_config = read_toml(config_path)
    catalog = sync_catalog(
        codex_root,
        codex_mate_home=mate_root,
        discover=False,
        config_data=_config_with_cached_models(updated_config, mate_root),
    )
    return {
        "status": "updated",
        "deleted_provider": provider_id,
        "selected_model": str(updated_config.get("model") or ""),
        "backup_path": str(backup_path or ""),
        "catalog": catalog,
        "restart_required": True,
        "message": f"已删除 {provider_id}。重启 Codex 后，模型菜单会移除对应模型。",
    }


def discover_models_for_provider(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
    provider_id: str,
    session: requests.Session | None = None,
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    provider_id = validate_provider_id(provider_id)
    config = read_toml(codex_root / "config.toml")
    provider = _provider_config(config, provider_id)
    if not provider:
        raise ModelRouterError(f"Provider 不存在：{provider_id}。", status=404)
    models = _discover_provider_models(provider, session=session)
    if not models:
        raise ModelRouterError("没有从 /v1/models 读取到可用模型。", status=502)
    result = save_provider(
        codex_root,
        codex_mate_home=mate_root,
        provider_data={
            "id": provider_id,
            "original_id": provider_id,
            "name": str(provider.get("name") or provider_id),
            "base_url": str(provider.get("base_url") or ""),
            "wire_api": "responses",
            "api_key": "",
            "models": models,
        },
    )
    result["discovered_models"] = models
    result["message"] = f"已从 {provider_id} 读取 {len(models)} 个模型。重启 Codex 后更新模型菜单。"
    result["restart_required"] = True
    result["hot_reload"] = False
    return result


def restore_last_provider_backup(
    codex_home: str | Path | None = None,
    *,
    codex_mate_home: str | Path | None = None,
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    config_path = codex_root / "config.toml"
    state = read_json(state_path_for(mate_root))
    target_raw = str(state.get("last_provider_backup_path") or "")
    target = Path(target_raw).expanduser() if target_raw else Path()
    if not target_raw or not target.is_file():
        raise ModelRouterError("没有可撤销的 provider 配置备份。", status=404)
    original_text = config_path.read_text(encoding="utf-8")
    restored_text = target.read_text(encoding="utf-8")
    backup_path = _write_provider_config(
        config_path=config_path,
        codex_mate_home=mate_root,
        original_text=original_text,
        updated_text=restored_text,
    )
    restored_config = read_toml(config_path)
    catalog = sync_catalog(
        codex_root,
        codex_mate_home=mate_root,
        discover=False,
        config_data=_config_with_cached_models(restored_config, mate_root),
    )
    return {
        "status": "updated",
        "restored_from": str(target),
        "undo_backup_path": str(backup_path or ""),
        "catalog": catalog,
        "restart_required": True,
        "message": "已恢复上一次 provider 配置。重启 Codex 后同步模型菜单。",
    }


def apply_provider_profile(
    codex_home: str | Path | None,
    *,
    codex_mate_home: str | Path | None = None,
    mode: str,
    provider: str,
    base_url: str,
    api_key: str,
    wire_api: str,
    model: str = "",
    discover: bool = False,
) -> dict[str, Any]:
    codex_root = codex_home_path(codex_home)
    mate_root = codex_mate_home_path(codex_mate_home)
    if not router_enabled(codex_root, codex_mate_home=mate_root):
        raise ModelRouterError("Codex Mate 模型路由器尚未启用。")
    config_path = codex_root / "config.toml"
    text = config_path.read_text(encoding="utf-8")
    current_config = read_toml(config_path)
    current_model = str(current_config.get("model") or "").strip()
    current_routed = split_routed_model(current_model, current_config)
    current_upstream_model = current_routed[1] if current_routed is not None else current_model
    if mode == "official":
        requested = model.strip()
        selected = decode_model_id(requested.split("/", 1)[1]) if "/" in requested else requested
        if not selected:
            selected = current_upstream_model
        lines = text.splitlines(keepends=True)
        if selected:
            lines = _upsert_root_assignment(lines, "model", _toml_string(selected))
        updated = set_router_root_config(
            "".join(lines),
            catalog_path=catalog_path_for(mate_root),
            router_base_url=str(read_toml(config_path).get("openai_base_url") or DEFAULT_ROUTER_BASE_URL),
            model=selected,
        )
    else:
        if not provider.strip() or not base_url.strip() or not api_key.strip():
            raise ModelRouterError("第三方供应商需要 provider、base_url 和 api_key。")
        if wire_api.strip().lower() not in {"", "responses"}:
            raise ModelRouterError("本地模型路由器仅支持 Responses API；Chat Completions 供应商不能加入原生模型菜单。")
        lines = text.splitlines(keepends=True)
        table_name = f"model_providers.{provider.strip()}"
        table_start = next((i for i, line in enumerate(lines) if line.strip() == f"[{table_name}]"), None)
        if table_start is None:
            if lines and not lines[-1].endswith("\n"):
                lines[-1] += "\n"
            if lines and lines[-1].strip():
                lines.append("\n")
            lines.append(f"[{table_name}]\n")
            table_start = len(lines) - 1
        table_end = next((i for i in range(table_start + 1, len(lines)) if _is_table_header(lines[i])), len(lines))
        assignments = {
            "name": _toml_string(provider.strip()),
            "wire_api": _toml_string(wire_api.strip() or "responses"),
            "requires_openai_auth": "true",
            "base_url": _toml_string(base_url.strip()),
            "experimental_bearer_token": _toml_string(api_key.strip()),
        }
        for key, value in assignments.items():
            found = next((i for i in range(table_start + 1, table_end) if _assignment_key(lines[i]) == key), None)
            if found is None:
                lines.insert(table_end, f"{key} = {value}\n")
                table_end += 1
            else:
                newline = "\n" if lines[found].endswith("\n") else ""
                lines[found] = f"{key} = {value}{newline}"
        selected = _routed_model(provider.strip(), model.strip() or current_upstream_model)
        updated = set_router_root_config(
            "".join(lines),
            catalog_path=catalog_path_for(mate_root),
            router_base_url=str(read_toml(config_path).get("openai_base_url") or DEFAULT_ROUTER_BASE_URL),
            model=selected,
        )
    atomic_write_text(config_path, updated)
    catalog = sync_catalog(
        codex_root,
        codex_mate_home=mate_root,
        discover=discover,
        fallback_model=model,
    )
    return {
        "status": "updated",
        "mode": mode,
        "provider": "openai",
        "routed_provider": provider if mode != "official" else "",
        "model": selected,
        "catalog": catalog,
        "history_sync": {
            "skipped": True,
            "reason": "model router keeps task history provider metadata unchanged",
            "visibility_only": True,
        },
        "restart_required": False,
    }


class LocalResponsesRouter:
    def __init__(
        self,
        codex_home: str | Path | None = None,
        *,
        codex_mate_home: str | Path | None = None,
        official_base_url: str = DEFAULT_OFFICIAL_BASE_URL,
        session: requests.Session | None = None,
    ):
        self.codex_home = codex_home_path(codex_home)
        self.codex_mate_home = codex_mate_home_path(codex_mate_home)
        self.official_base_url = official_base_url.rstrip("/")
        self.session = session or requests.Session()

    def config(self) -> dict[str, Any]:
        return read_toml(self.codex_home / "config.toml")

    def close(self) -> None:
        close = getattr(self.session, "close", None)
        if callable(close):
            close()

    def is_enabled(self) -> bool:
        return router_enabled(self.codex_home, codex_mate_home=self.codex_mate_home)

    def resolve(
        self,
        model: str,
        suffix: str,
        incoming_headers: Mapping[str, str] | None = None,
    ) -> RouteTarget:
        if suffix not in {"responses", "responses/compact"}:
            raise ModelRouterError("不支持的 Responses 路由。", status=404)
        config = self.config()
        routed = split_routed_model(model, config)
        if routed is None and "/" in model:
            raise ModelRouterError("模型指定的第三方供应商不存在。", status=404)
        if routed is None:
            incoming = {str(key).lower(): str(value) for key, value in (incoming_headers or {}).items()}
            headers = {"Content-Type": "application/json", "Accept": "text/event-stream, application/json"}
            for name in FORWARD_HEADERS:
                value = incoming.get(name)
                if value:
                    headers[name] = value
            if not headers.get("authorization"):
                raise ModelRouterError("官方模型请求缺少 ChatGPT 授权头。", status=401)
            return RouteTarget(
                provider="openai",
                model=model,
                url=f"{self.official_base_url}/{suffix}",
                headers=headers,
                official=True,
            )

        provider_name, upstream_model = routed
        provider = _provider_config(config, provider_name)
        if not provider:
            raise ModelRouterError("模型指定的第三方供应商不存在。", status=404)
        if str(provider.get("wire_api") or "responses").strip().lower() not in {"", "responses"}:
            raise ModelRouterError("该供应商不是 Responses API，暂不能加入本地 Responses 路由。")
        api_key = _provider_api_key(provider)
        if not api_key:
            raise ModelRouterError("第三方供应商缺少 API Key。", status=401)
        headers = {
            "Content-Type": "application/json",
            "Accept": "text/event-stream, application/json",
            "Authorization": f"Bearer {api_key}",
        }
        headers.update(_provider_static_headers(provider))
        return RouteTarget(
            provider=provider_name,
            model=upstream_model,
            url=_provider_endpoint(provider, suffix),
            headers=headers,
            official=False,
        )

    def forward(
        self,
        *,
        path: str,
        body: bytes,
        incoming_headers: Mapping[str, str],
    ) -> requests.Response:
        suffix = SUPPORTED_RESPONSE_PATHS.get(urlsplit(path).path.rstrip("/"))
        if suffix is None:
            raise ModelRouterError("未找到 Responses 路由。", status=404)
        incoming = {str(key).lower(): str(value) for key, value in incoming_headers.items()}
        content_encoding = incoming.get("content-encoding", "").strip().lower()
        try:
            if content_encoding in {"", "identity"}:
                decoded_body = body
            elif content_encoding == "zstd":
                decoded_body = zstandard.ZstdDecompressor().decompress(body, max_output_size=64 * 1024 * 1024)
            else:
                raise ModelRouterError(f"暂不支持的 Responses 请求压缩格式：{content_encoding}。", status=415)
            payload = json.loads(decoded_body.decode("utf-8"))
        except zstandard.ZstdError as exc:
            raise ModelRouterError("Responses 请求体的 Zstandard 压缩数据无效。") from exc
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ModelRouterError("Responses 请求体不是有效 JSON。") from exc
        if not isinstance(payload, dict) or not isinstance(payload.get("model"), str) or not payload["model"].strip():
            raise ModelRouterError("Responses 请求缺少 model。")
        target = self.resolve(payload["model"].strip(), suffix, incoming_headers)
        if not target.official:
            payload["model"] = target.model
            body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        try:
            return self.session.post(
                target.url,
                data=body,
                headers=target.headers,
                stream=True,
                timeout=(15, 600),
                allow_redirects=False,
            )
        except requests.RequestException as exc:
            raise ModelRouterError("上游模型服务连接失败。", status=502) from exc

    def models_payload(self) -> dict[str, Any]:
        catalog = read_json(catalog_path_for(self.codex_mate_home))
        rows = catalog.get("models")
        models = rows if isinstance(rows, list) else []
        return {
            "object": "list",
            "data": [
                {
                    "id": item["slug"],
                    "object": "model",
                    "owned_by": item["slug"].split("/", 1)[0] if "/" in item["slug"] else "openai",
                }
                for item in models
                if isinstance(item, dict)
                and isinstance(item.get("slug"), str)
                and item.get("visibility", "list") != "hide"
            ],
        }
