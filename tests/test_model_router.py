from __future__ import annotations

import json
import threading
import tomllib
import urllib.request
from pathlib import Path

import zstandard

from codex_mate import cli, model_router, native_features, watcher
from codex_mate.helper_server import HelperServer


def write_native_catalog(codex_home: Path) -> None:
    (codex_home / "models_cache.json").write_text(
        json.dumps(
            {
                "fetched_at": 123,
                "models": [
                    {
                        "slug": "gpt-5.6-sol",
                        "display_name": "GPT-5.6-Sol",
                        "description": "Native Sol",
                        "priority": 1,
                        "visibility": "list",
                        "supported_in_api": True,
                        "input_modalities": ["text", "image"],
                        "supported_reasoning_levels": [{"effort": "low"}],
                    },
                    {
                        "slug": "codex-auto-review",
                        "display_name": "Codex Auto Review",
                        "description": "Hidden native",
                        "priority": 40,
                        "visibility": "hide",
                        "supported_in_api": True,
                    },
                ],
            }
        )
        + "\n",
        encoding="utf-8",
    )


def original_config() -> str:
    return (
        'model_provider = "Portal123"\n'
        'model = "gpt-5.6-sol"\n'
        'approval_policy = "on-request"\n'
        "\n"
        "[model_providers.qiuqiutoken]\n"
        'name = "Qiuqiu"\n'
        'base_url = "https://qiuqiu.example/v1"\n'
        'wire_api = "responses"\n'
        'experimental_bearer_token = "sk-qiuqiu"\n'
        "\n"
        "[model_providers.Portal123]\n"
        'name = "Portal"\n'
        'base_url = "https://portal.example"\n'
        'wire_api = "responses"\n'
        'experimental_bearer_token = "sk-portal"\n'
        "\n"
        "[features]\n"
        "codex_hooks = true\n"
    )


def prepare_homes(tmp_path: Path) -> tuple[Path, Path, str]:
    codex_home = tmp_path / ".codex"
    mate_home = tmp_path / ".codex-mate"
    codex_home.mkdir()
    mate_home.mkdir()
    text = original_config()
    (codex_home / "config.toml").write_text(text, encoding="utf-8")
    write_native_catalog(codex_home)
    return codex_home, mate_home, text


def test_enable_merges_catalog_preserves_openai_provider_and_backs_up_config(tmp_path):
    codex_home, mate_home, original = prepare_homes(tmp_path)
    task_db = codex_home / "state_5.sqlite"
    task_db.write_bytes(b"task-db-sentinel")

    payload = model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)

    config = tomllib.loads((codex_home / "config.toml").read_text(encoding="utf-8"))
    catalog = json.loads((mate_home / "model-catalog.json").read_text(encoding="utf-8"))
    slugs = [item["slug"] for item in catalog["models"]]
    assert payload["status"] == "updated"
    assert config["model_provider"] == "openai"
    assert config["openai_base_url"] == "http://127.0.0.1:57321/v1"
    assert config["model_catalog_json"] == str(mate_home / "model-catalog.json")
    assert config["model"] == "Portal123/gpt-5.6-sol"
    assert config["model_providers"]["Portal123"]["experimental_bearer_token"] == "sk-portal"
    assert slugs[:2] == ["gpt-5.6-sol", "codex-auto-review"]
    assert "Portal123/gpt-5.6-sol" in slugs
    assert "qiuqiutoken/gpt-5.6-sol" in slugs
    assert Path(payload["config_backup_path"]).read_text(encoding="utf-8") == original
    assert task_db.read_bytes() == b"task-db-sentinel"
    assert model_router.status(codex_home, codex_mate_home=mate_home)["routed_models"] == 2


def test_enable_encodes_slashes_in_previously_selected_third_party_model(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    config_path = codex_home / "config.toml"
    config_path.write_text(
        config_path.read_text(encoding="utf-8").replace(
            'model = "gpt-5.6-sol"',
            'model = "vendor/model-a"',
            1,
        ),
        encoding="utf-8",
    )

    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)

    config = tomllib.loads(config_path.read_text(encoding="utf-8"))
    assert config["model"] == "Portal123/vendor%2Fmodel-a"
    assert model_router.split_routed_model(config["model"], config) == ("Portal123", "vendor/model-a")


def test_catalog_excludes_provider_that_cannot_route_without_api_key(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    config_path = codex_home / "config.toml"
    config_path.write_text(
        config_path.read_text(encoding="utf-8").replace(
            'experimental_bearer_token = "sk-qiuqiu"\n',
            "",
            1,
        ),
        encoding="utf-8",
    )

    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)

    catalog = json.loads((mate_home / "model-catalog.json").read_text(encoding="utf-8"))
    slugs = [item["slug"] for item in catalog["models"]]
    assert "Portal123/gpt-5.6-sol" in slugs
    assert all(not slug.startswith("qiuqiutoken/") for slug in slugs)


def test_enable_is_idempotent_and_disable_restores_previous_root_values(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    first = model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)
    second = model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)

    assert second["config_backup_path"] == first["config_backup_path"]

    payload = model_router.disable(codex_home, codex_mate_home=mate_home)
    restored = tomllib.loads((codex_home / "config.toml").read_text(encoding="utf-8"))
    assert payload["enabled"] is False
    assert restored["model_provider"] == "Portal123"
    assert restored["model"] == "gpt-5.6-sol"
    assert "openai_base_url" not in restored
    assert "model_catalog_json" not in restored
    assert restored["model_providers"]["qiuqiutoken"]["experimental_bearer_token"] == "sk-qiuqiu"


def test_restore_backup_returns_exact_pre_router_config(tmp_path):
    codex_home, mate_home, original = prepare_homes(tmp_path)
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)
    with (codex_home / "config.toml").open("a", encoding="utf-8") as handle:
        handle.write("\n# later change\n")

    payload = model_router.restore_backup(codex_home, codex_mate_home=mate_home)

    assert payload["status"] == "updated"
    assert (codex_home / "config.toml").read_text(encoding="utf-8") == original


def test_sync_reuses_pre_router_custom_native_catalog_and_disables_websockets(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    custom_catalog = codex_home / "custom-native-models.json"
    custom_catalog.write_text(
        '{"models":[{"slug":"native-custom","visibility":"list",'
        '"supports_websockets":true,"prefer_websockets":true}]}\n',
        encoding="utf-8",
    )
    config_path = codex_home / "config.toml"
    config_path.write_text(
        config_path.read_text(encoding="utf-8").replace(
            'approval_policy = "on-request"',
            f"model_catalog_json = {json.dumps(str(custom_catalog))}\n"
            'approval_policy = "on-request"',
        ),
        encoding="utf-8",
    )
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)
    custom_catalog.write_text(
        '{"models":[{"slug":"native-after-sync","visibility":"list","supports_websockets":true}]}\n',
        encoding="utf-8",
    )

    model_router.sync_catalog(codex_home, codex_mate_home=mate_home, discover=False)

    catalog = json.loads((mate_home / "model-catalog.json").read_text(encoding="utf-8"))
    native = [item for item in catalog["models"] if "/" not in item["slug"]]
    assert [item["slug"] for item in native] == ["native-after-sync"]
    assert "supports_websockets" not in native[0]
    assert "prefer_websockets" not in native[0]


class FakeResponse:
    def __init__(self, *, payload=None, chunks=None, status_code=200, headers=None):
        self._payload = payload
        self._chunks = chunks or [b'{"ok":true}']
        self.status_code = status_code
        self.headers = headers or {"Content-Type": "application/json"}
        self.closed = False

    def raise_for_status(self):
        if self.status_code >= 400:
            raise AssertionError(f"unexpected status {self.status_code}")

    def json(self):
        return self._payload

    def iter_content(self, chunk_size=8192):
        yield from self._chunks

    def close(self):
        self.closed = True


class FakeSession:
    def __init__(self):
        self.get_calls = []
        self.post_calls = []
        self.next_get = FakeResponse(payload={"data": []})
        self.next_post = FakeResponse()

    def get(self, url, **kwargs):
        self.get_calls.append((url, kwargs))
        return self.next_get

    def post(self, url, **kwargs):
        self.post_calls.append((url, kwargs))
        return self.next_post


def write_enabled_router_config(codex_home: Path, mate_home: Path, *, base_url: str = "http://127.0.0.1:19090/v1") -> None:
    (codex_home / "config.toml").write_text(
        'model_provider = "openai"\n'
        'model = "Portal123/gpt-5.6-sol"\n'
        f'openai_base_url = "http://127.0.0.1:57321/v1"\n'
        f'model_catalog_json = {json.dumps(str(mate_home / "model-catalog.json"))}\n'
        "\n"
        "[model_providers.Portal123]\n"
        'name = "Portal"\n'
        f"base_url = {json.dumps(base_url)}\n"
        'wire_api = "responses"\n'
        'experimental_bearer_token = "sk-first"\n'
        'http_headers = { "X-Relay" = "yes" }\n',
        encoding="utf-8",
    )
    (mate_home / "model-catalog.json").write_text('{"models":[]}\n', encoding="utf-8")


def test_router_routes_by_model_name_and_reloads_provider_config_per_request(tmp_path):
    codex_home = tmp_path / ".codex"
    mate_home = tmp_path / ".codex-mate"
    codex_home.mkdir()
    mate_home.mkdir()
    write_enabled_router_config(codex_home, mate_home)
    session = FakeSession()
    router = model_router.LocalResponsesRouter(
        codex_home,
        codex_mate_home=mate_home,
        official_base_url="http://127.0.0.1:19999/codex",
        session=session,
    )

    official = router.resolve(
        "gpt-5.6-sol",
        "responses",
        {
            "Authorization": "Bearer chatgpt-token",
            "ChatGPT-Account-Id": "acct",
            "X-Not-Forwarded": "private",
        },
    )
    routed = router.resolve("Portal123/gpt-5.6-sol", "responses", {})

    assert official.official is True
    assert official.url == "http://127.0.0.1:19999/codex/responses"
    assert official.headers["authorization"] == "Bearer chatgpt-token"
    assert official.headers["chatgpt-account-id"] == "acct"
    assert "x-not-forwarded" not in official.headers
    assert routed.official is False
    assert routed.url == "http://127.0.0.1:19090/v1/responses"
    assert routed.model == "gpt-5.6-sol"
    assert routed.headers["Authorization"] == "Bearer sk-first"
    assert routed.headers["X-Relay"] == "yes"

    write_enabled_router_config(codex_home, mate_home, base_url="http://127.0.0.1:19091")
    text = (codex_home / "config.toml").read_text(encoding="utf-8").replace("sk-first", "sk-second")
    (codex_home / "config.toml").write_text(text, encoding="utf-8")
    reloaded = router.resolve("Portal123/gpt-5.6-sol", "responses", {})
    assert reloaded.url == "http://127.0.0.1:19091/v1/responses"
    assert reloaded.headers["Authorization"] == "Bearer sk-second"


def test_router_rejects_stale_unknown_provider_namespace(tmp_path):
    codex_home = tmp_path / ".codex"
    mate_home = tmp_path / ".codex-mate"
    codex_home.mkdir()
    mate_home.mkdir()
    write_enabled_router_config(codex_home, mate_home)
    router = model_router.LocalResponsesRouter(codex_home, codex_mate_home=mate_home, session=FakeSession())

    try:
        router.resolve("RemovedProvider/gpt-5.6-sol", "responses", {"Authorization": "Bearer chatgpt-token"})
    except model_router.ModelRouterError as exc:
        assert exc.status == 404
        assert "供应商不存在" in str(exc)
    else:
        raise AssertionError("unknown routed provider should not fall through to the official endpoint")


def test_router_rewrites_only_namespaced_model_before_forwarding(tmp_path):
    codex_home = tmp_path / ".codex"
    mate_home = tmp_path / ".codex-mate"
    codex_home.mkdir()
    mate_home.mkdir()
    write_enabled_router_config(codex_home, mate_home)
    session = FakeSession()
    router = model_router.LocalResponsesRouter(codex_home, codex_mate_home=mate_home, session=session)

    router.forward(
        path="/v1/responses",
        body=json.dumps({"model": "Portal123/gpt-5.6-sol", "stream": True, "input": "hello"}).encode(),
        incoming_headers={"Authorization": "Bearer chatgpt-token"},
    )
    posted = json.loads(session.post_calls[0][1]["data"])
    assert posted["model"] == "gpt-5.6-sol"
    assert posted["input"] == "hello"
    assert session.post_calls[0][1]["headers"]["Authorization"] == "Bearer sk-first"

    router.forward(
        path="/v1/responses",
        body=json.dumps({"model": "gpt-5.6-sol", "stream": True, "input": "native"}).encode(),
        incoming_headers={"Authorization": "Bearer chatgpt-token"},
    )
    native_posted = json.loads(session.post_calls[1][1]["data"])
    assert native_posted["model"] == "gpt-5.6-sol"
    assert session.post_calls[1][1]["headers"]["authorization"] == "Bearer chatgpt-token"


def test_router_decodes_zstd_for_third_party_and_preserves_it_for_official(tmp_path):
    codex_home = tmp_path / ".codex"
    mate_home = tmp_path / ".codex-mate"
    codex_home.mkdir()
    mate_home.mkdir()
    write_enabled_router_config(codex_home, mate_home)
    session = FakeSession()
    router = model_router.LocalResponsesRouter(codex_home, codex_mate_home=mate_home, session=session)

    routed_payload = {"model": "Portal123/gpt-5.6-sol", "input": "compressed", "stream": True}
    routed_body = zstandard.ZstdCompressor().compress(json.dumps(routed_payload).encode("utf-8"))
    router.forward(
        path="/v1/responses",
        body=routed_body,
        incoming_headers={"Content-Encoding": "zstd"},
    )
    posted = session.post_calls[0][1]
    assert json.loads(posted["data"])["model"] == "gpt-5.6-sol"
    assert "content-encoding" not in posted["headers"]

    official_payload = {"model": "gpt-5.6-sol", "input": "official", "stream": True}
    official_body = zstandard.ZstdCompressor().compress(json.dumps(official_payload).encode("utf-8"))
    router.forward(
        path="/v1/responses",
        body=official_body,
        incoming_headers={"Content-Encoding": "zstd", "Authorization": "Bearer chatgpt-token"},
    )
    official_posted = session.post_calls[1][1]
    assert official_posted["data"] == official_body
    assert official_posted["headers"]["content-encoding"] == "zstd"


def test_emergency_official_backs_up_config_and_never_touches_task_history(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    task_db = codex_home / "state_5.sqlite"
    task_db.write_bytes(b"task-db-sentinel")
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)
    routed_text = (codex_home / "config.toml").read_text(encoding="utf-8")

    payload = model_router.emergency_official(codex_home, codex_mate_home=mate_home)

    config = tomllib.loads((codex_home / "config.toml").read_text(encoding="utf-8"))
    assert config["model_provider"] == "openai"
    assert config["model"] == "gpt-5.6-sol"
    assert "openai_base_url" not in config
    assert "model_catalog_json" not in config
    assert config["model_providers"]["Portal123"]["experimental_bearer_token"] == "sk-portal"
    assert Path(payload["config_backup_path"]).read_text(encoding="utf-8") == routed_text
    assert payload["task_history_touched"] is False
    assert task_db.read_bytes() == b"task-db-sentinel"
    assert model_router.read_json(mate_home / "model-router-state.json")["enabled"] is False


def test_helper_server_streams_router_response_and_exposes_models(tmp_path):
    codex_home = tmp_path / ".codex"
    mate_home = tmp_path / ".codex-mate"
    codex_home.mkdir()
    mate_home.mkdir()
    write_enabled_router_config(codex_home, mate_home)
    (mate_home / "model-catalog.json").write_text(
        '{"models":[{"slug":"gpt-5.6-sol","visibility":"list"},{"slug":"Portal123/gpt-5.6-sol","visibility":"list"}]}\n',
        encoding="utf-8",
    )
    session = FakeSession()
    session.next_post = FakeResponse(
        chunks=[b"data: first\n\n", b"data: [DONE]\n\n"],
        headers={"Content-Type": "text/event-stream", "x-request-id": "req_1"},
    )
    router = model_router.LocalResponsesRouter(codex_home, codex_mate_home=mate_home, session=session)
    server = HelperServer("127.0.0.1", 0, object(), model_router=router)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        request = urllib.request.Request(
            f"http://127.0.0.1:{server.port}/v1/responses",
            data=json.dumps({"model": "Portal123/gpt-5.6-sol", "input": "hello", "stream": True}).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=3) as response:
            streamed = response.read()
            request_id = response.headers["x-request-id"]
        with urllib.request.urlopen(f"http://127.0.0.1:{server.port}/v1/models", timeout=3) as response:
            models = json.loads(response.read())
    finally:
        server.shutdown()
        thread.join(timeout=3)

    assert streamed == b"data: first\n\ndata: [DONE]\n\n"
    assert request_id == "req_1"
    assert [item["id"] for item in models["data"]] == ["gpt-5.6-sol", "Portal123/gpt-5.6-sol"]
    assert session.next_post.closed is True


def test_catalog_discovers_models_and_encodes_native_slashes(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    session = FakeSession()
    session.next_get = FakeResponse(payload={"data": [{"id": "vendor/model-a"}, {"id": "gpt-5.6-sol"}]})

    model_router.enable(codex_home, codex_mate_home=mate_home, discover=True, session=session)

    catalog = json.loads((mate_home / "model-catalog.json").read_text(encoding="utf-8"))
    slugs = [item["slug"] for item in catalog["models"]]
    encoded = f"Portal123/{model_router.encode_model_id('vendor/model-a')}"
    assert encoded in slugs
    config = tomllib.loads((codex_home / "config.toml").read_text(encoding="utf-8"))
    assert model_router.split_routed_model(encoded, config) == ("Portal123", "vendor/model-a")
    assert all(call[1]["headers"]["Authorization"].startswith("Bearer sk-") for call in session.get_calls)


def test_provider_crud_adds_catalog_entry_backs_up_config_and_never_returns_key(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    task_db = codex_home / "state_5.sqlite"
    task_db.write_bytes(b"task-db-before-provider-save")
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)
    before_save = (codex_home / "config.toml").read_text(encoding="utf-8")

    payload = model_router.save_provider(
        codex_home,
        codex_mate_home=mate_home,
        provider_data={
            "id": "my-relay",
            "name": "My Relay",
            "base_url": "https://relay.example/v1",
            "api_key": "sk-new-secret",
            "wire_api": "responses",
            "models": "gpt-5.5\nvendor/model-a",
        },
    )

    config = tomllib.loads((codex_home / "config.toml").read_text(encoding="utf-8"))
    catalog = json.loads((mate_home / "model-catalog.json").read_text(encoding="utf-8"))
    status = model_router.providers_status(codex_home, codex_mate_home=mate_home)
    provider = next(row for row in status["providers"] if row["id"] == "my-relay")
    slugs = [row["slug"] for row in catalog["models"]]
    assert config["model_provider"] == "openai"
    assert config["model_providers"]["my-relay"]["experimental_bearer_token"] == "sk-new-secret"
    assert config["model_providers"]["my-relay"]["models"] == ["gpt-5.5", "vendor/model-a"]
    assert "my-relay/gpt-5.5" in slugs
    assert f"my-relay/{model_router.encode_model_id('vendor/model-a')}" in slugs
    assert Path(payload["backup_path"]).read_text(encoding="utf-8") == before_save
    assert payload["restart_required"] is True
    assert payload["hot_reload"] is False
    assert provider["api_key_present"] is True
    assert "sk-new-secret" not in json.dumps(status)
    assert status["can_undo"] is True
    assert task_db.read_bytes() == b"task-db-before-provider-save"


def test_provider_address_and_key_edit_hot_reload_without_menu_restart(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)
    config_path = codex_home / "config.toml"
    config_path.write_text(
        config_path.read_text(encoding="utf-8").replace(
            'experimental_bearer_token = "sk-portal"',
            'experimental_bearer_token = "sk-portal"\nmodels = [\n  "gpt-5.6-sol",\n]',
        ),
        encoding="utf-8",
    )

    payload = model_router.save_provider(
        codex_home,
        codex_mate_home=mate_home,
        provider_data={
            "id": "Portal123",
            "original_id": "Portal123",
            "name": "Portal",
            "base_url": "https://portal-new.example/v1",
            "api_key": "sk-hot-reload",
            "wire_api": "responses",
            "models": ["gpt-5.6-sol"],
        },
    )
    target = model_router.LocalResponsesRouter(
        codex_home,
        codex_mate_home=mate_home,
        session=FakeSession(),
    ).resolve("Portal123/gpt-5.6-sol", "responses", {})

    assert payload["restart_required"] is False
    assert payload["hot_reload"] is True
    assert target.url == "https://portal-new.example/v1/responses"
    assert target.headers["Authorization"] == "Bearer sk-hot-reload"


def test_provider_delete_removes_nested_tables_falls_back_to_official_and_can_undo(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    config_path = codex_home / "config.toml"
    config_path.write_text(
        config_path.read_text(encoding="utf-8").replace(
            "[model_providers.Portal123]",
            '[model_providers."Portal123"]',
        ).replace(
            "\n[features]\n",
            '\n[model_providers."Portal123".http_headers]\nX-Relay = "yes"\n\n[features]\n',
        ),
        encoding="utf-8",
    )
    task_db = codex_home / "state_5.sqlite"
    task_db.write_bytes(b"task-db-before-provider-delete")
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)
    config_path.write_text(
        config_path.read_text(encoding="utf-8").replace(
            'model = "Portal123/gpt-5.6-sol"',
            'model = "Portal123/claude-sonnet"',
        ),
        encoding="utf-8",
    )

    deleted = model_router.delete_provider(
        codex_home,
        codex_mate_home=mate_home,
        provider_id="Portal123",
    )

    config = tomllib.loads(config_path.read_text(encoding="utf-8"))
    catalog = json.loads((mate_home / "model-catalog.json").read_text(encoding="utf-8"))
    assert deleted["restart_required"] is True
    assert config["model_provider"] == "openai"
    assert config["model"] == "gpt-5.6-sol"
    assert "Portal123" not in config["model_providers"]
    assert all(not row["slug"].startswith("Portal123/") for row in catalog["models"])
    assert task_db.read_bytes() == b"task-db-before-provider-delete"

    restored = model_router.restore_last_provider_backup(codex_home, codex_mate_home=mate_home)
    restored_config = tomllib.loads(config_path.read_text(encoding="utf-8"))
    assert restored["restart_required"] is True
    assert restored_config["model_provider"] == "openai"
    assert restored_config["model"] == "Portal123/claude-sonnet"
    assert restored_config["model_providers"]["Portal123"]["http_headers"]["X-Relay"] == "yes"
    assert task_db.read_bytes() == b"task-db-before-provider-delete"


def test_provider_model_discovery_updates_config_and_catalog(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)
    session = FakeSession()
    session.next_get = FakeResponse(payload={"data": [{"id": "gpt-5.5"}, {"id": "vendor/model-a"}]})

    payload = model_router.discover_models_for_provider(
        codex_home,
        codex_mate_home=mate_home,
        provider_id="Portal123",
        session=session,
    )

    config = tomllib.loads((codex_home / "config.toml").read_text(encoding="utf-8"))
    assert config["model_provider"] == "openai"
    assert config["model_providers"]["Portal123"]["models"] == ["gpt-5.5", "vendor/model-a"]
    assert payload["discovered_models"] == ["gpt-5.5", "vendor/model-a"]
    assert payload["restart_required"] is True
    assert session.get_calls[0][0] == "https://portal.example/v1/models"


def test_provider_can_clear_nonselected_models_from_native_menu(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)

    payload = model_router.save_provider(
        codex_home,
        codex_mate_home=mate_home,
        provider_data={
            "id": "qiuqiutoken",
            "original_id": "qiuqiutoken",
            "name": "Qiuqiu",
            "base_url": "https://qiuqiu.example/v1",
            "wire_api": "responses",
            "models": "",
        },
    )

    config = tomllib.loads((codex_home / "config.toml").read_text(encoding="utf-8"))
    catalog = json.loads((mate_home / "model-catalog.json").read_text(encoding="utf-8"))
    assert "models" not in config["model_providers"]["qiuqiutoken"]
    assert all(not row["slug"].startswith("qiuqiutoken/") for row in catalog["models"])
    assert payload["restart_required"] is True


def test_provider_crud_rejects_reserved_ids_renames_and_insecure_remote_urls(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)

    cases = [
        (
            {"id": "openai", "base_url": "https://relay.example/v1", "api_key": "sk-one"},
            "保留",
        ),
        (
            {
                "id": "renamed",
                "original_id": "Portal123",
                "base_url": "https://relay.example/v1",
                "api_key": "sk-one",
            },
            "不能直接改名",
        ),
        (
            {"id": "insecure", "base_url": "http://relay.example/v1", "api_key": "sk-one"},
            "必须使用 HTTPS",
        ),
    ]
    for provider_data, expected in cases:
        try:
            model_router.save_provider(
                codex_home,
                codex_mate_home=mate_home,
                provider_data=provider_data,
            )
        except model_router.ModelRouterError as exc:
            assert expected in str(exc)
        else:
            raise AssertionError(f"provider_data should be rejected: {provider_data}")


def test_provider_profile_keeps_root_openai_and_skips_history_sync(tmp_path, monkeypatch):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    (codex_home / "auth.json").write_text(
        '{"auth_mode":"chatgpt","tokens":{"access_token":"chatgpt-token"}}\n',
        encoding="utf-8",
    )
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)
    monkeypatch.setattr(
        native_features.history_sync,
        "sync_history_visibility_if_ready",
        lambda paths: (_ for _ in ()).throw(AssertionError("task history sync must stay disabled")),
    )

    payload = native_features.apply_provider_profile(
        codex_home,
        settings_home=mate_home,
        profile={
            "mode": "mixed-api",
            "provider": "RelayTwo",
            "base_url": "https://relay-two.example/v1",
            "api_key": "sk-two",
            "model": "gpt-5.5",
            "wire_api": "responses",
        },
    )

    config = tomllib.loads((codex_home / "config.toml").read_text(encoding="utf-8"))
    assert payload["status"] == "updated"
    assert payload["provider_action"]["history_sync"]["skipped"] is True
    assert config["model_provider"] == "openai"
    assert config["model"] == "RelayTwo/gpt-5.5"
    assert config["model_providers"]["RelayTwo"]["experimental_bearer_token"] == "sk-two"
    assert json.loads((codex_home / "auth.json").read_text())["tokens"]["access_token"] == "chatgpt-token"


def test_router_provider_profile_rejects_chat_wire_api(tmp_path):
    codex_home, mate_home, _ = prepare_homes(tmp_path)
    model_router.enable(codex_home, codex_mate_home=mate_home, discover=False)

    try:
        model_router.apply_provider_profile(
            codex_home,
            codex_mate_home=mate_home,
            mode="mixed-api",
            provider="ChatOnly",
            base_url="https://chat-only.example/v1",
            api_key="sk-chat",
            wire_api="chat",
            model="gpt-5.6-sol",
        )
    except model_router.ModelRouterError as exc:
        assert "仅支持 Responses API" in str(exc)
    else:
        raise AssertionError("chat-only provider should not be accepted by the Responses router")


def test_watcher_automatic_history_sync_is_disabled_while_router_is_enabled(monkeypatch):
    logs = []
    monkeypatch.setattr(watcher.model_router, "router_enabled", lambda: True)
    monkeypatch.setattr(watcher, "log", logs.append)
    monkeypatch.setattr(
        watcher.history_sync,
        "sync_history_visibility_if_ready",
        lambda paths: (_ for _ in ()).throw(AssertionError("history database must not be opened")),
    )

    watcher.sync_history_for_watcher("during router test", log_skipped=True)

    assert logs == ["history check during router test skipped: model router preserves task provider metadata"]


def test_model_router_cli_enable_and_status(tmp_path, capsys):
    codex_home, mate_home, _ = prepare_homes(tmp_path)

    assert cli.main(
        [
            "model-router",
            "enable",
            "--codex-home",
            str(codex_home),
            "--codex-mate-home",
            str(mate_home),
            "--no-discovery",
            "--json",
        ]
    ) == 0
    enabled = json.loads(capsys.readouterr().out)
    assert enabled["model_provider"] == "openai"

    assert cli.main(
        [
            "model-router",
            "status",
            "--codex-home",
            str(codex_home),
            "--codex-mate-home",
            str(mate_home),
            "--json",
        ]
    ) == 0
    current = json.loads(capsys.readouterr().out)
    assert current["enabled"] is True
    assert current["routed_models"] == 2
