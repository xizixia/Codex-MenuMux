import plistlib
import subprocess
import tomllib

from codex_mate.installers import InstallOptions
from codex_mate.macos_installer import (
    EMERGENCY_SCRIPT_MARKER,
    emergency_recovery_script_path,
    install_emergency_recovery_script,
    remove_emergency_recovery_script,
    remove_macos_app_shortcut,
    uninstall_macos_app,
    build_emergency_recovery_script,
)


def write_app_bundle(root, bundle_identifier="dev.codexmate", bundle_name="Codex Mate"):
    app = root / "Codex Mate.app"
    contents = app / "Contents"
    macos = contents / "MacOS"
    macos.mkdir(parents=True)
    (contents / "Info.plist").write_bytes(
        plistlib.dumps({"CFBundleIdentifier": bundle_identifier, "CFBundleName": bundle_name})
    )
    (macos / "CodexMate").write_text("#!/bin/sh\n", encoding="utf-8")
    return app


def test_remove_macos_app_shortcut_removes_owned_legacy_bundle(tmp_path):
    app = write_app_bundle(tmp_path)

    remove_macos_app_shortcut(InstallOptions(install_root=tmp_path))

    assert not app.exists()


def test_remove_macos_app_shortcut_leaves_unrelated_bundle(tmp_path):
    app = write_app_bundle(tmp_path, bundle_identifier="com.example.other", bundle_name="Other App")

    remove_macos_app_shortcut(InstallOptions(install_root=tmp_path))

    assert app.exists()


def test_uninstall_macos_app_removes_owned_legacy_bundle(tmp_path):
    app = write_app_bundle(tmp_path)

    uninstall_macos_app(InstallOptions(install_root=tmp_path))

    assert not app.exists()


def test_install_emergency_recovery_script_is_clickable_and_has_independent_fallback(tmp_path):
    (tmp_path / "Desktop").mkdir()

    path = install_emergency_recovery_script(
        ["/private/example/python", "-m", "codex_mate", "emergency-official", "--json"],
        home=tmp_path,
    )

    text = path.read_text(encoding="utf-8")
    assert path == tmp_path / "Desktop" / "恢复 Codex 官方连接.command"
    assert path.stat().st_mode & 0o100
    assert EMERGENCY_SCRIPT_MARKER in text
    assert "watcher.disabled" in text
    assert "fallback_official_config" in text
    assert 'model_provider = \\"openai\\"' in text
    assert "openai_base_url" in text
    assert 'tell application "ChatGPT" to quit' in text
    assert 'tell application id "com.openai.codex" to quit' in text
    assert text.count("python.*-m codex_mate launch") == 2
    assert subprocess.run(["/bin/zsh", "-n", str(path)], check=False).returncode == 0


def test_remove_emergency_recovery_script_only_removes_owned_file(tmp_path):
    (tmp_path / "Desktop").mkdir()
    path = emergency_recovery_script_path(tmp_path)
    path.write_text("#!/bin/zsh\necho user\n", encoding="utf-8")

    remove_emergency_recovery_script(tmp_path)
    assert path.exists()

    install_emergency_recovery_script(["true"], home=tmp_path)
    remove_emergency_recovery_script(tmp_path)
    assert not path.exists()


def test_emergency_script_fallback_restores_official_config_in_isolated_home(tmp_path):
    codex_home = tmp_path / ".codex"
    codex_home.mkdir()
    config_path = codex_home / "config.toml"
    config_path.write_text(
        '# Managed by Codex Mate model router\n'
        'model_provider = "openai"\n'
        'model = "Portal123/gpt-5.6-sol"\n'
        'openai_base_url = "http://127.0.0.1:57321/v1"\n'
        'model_catalog_json = "/tmp/model-catalog.json"\n\n'
        '[model_providers.Portal123]\n'
        'base_url = "https://relay.example/v1"\n'
        'experimental_bearer_token = "sk-preserve"\n',
        encoding="utf-8",
    )
    task_db = codex_home / "state_5.sqlite"
    task_db.write_bytes(b"task-db-sentinel")
    generated = build_emergency_recovery_script(["false"])
    function_start = generated.index("fallback_official_config()")
    function_end = generated.index("\n\nif ! false", function_start)
    fallback_script = tmp_path / "fallback-only.zsh"
    fallback_script.write_text(
        "#!/bin/zsh\nset -u\n" + generated[function_start:function_end] + "\nfallback_official_config\n",
        encoding="utf-8",
    )

    result = subprocess.run(
        ["/bin/zsh", str(fallback_script)],
        check=False,
        capture_output=True,
        text=True,
        env={"HOME": str(tmp_path), "PATH": "/usr/bin:/bin"},
    )

    assert result.returncode == 0, result.stderr
    config = tomllib.loads(config_path.read_text(encoding="utf-8"))
    assert config["model_provider"] == "openai"
    assert "model" not in config
    assert "openai_base_url" not in config
    assert "model_catalog_json" not in config
    assert config["model_providers"]["Portal123"]["experimental_bearer_token"] == "sk-preserve"
    assert task_db.read_bytes() == b"task-db-sentinel"
    assert list((codex_home / "codex_mate_config_backups").glob("config.toml.emergency.*.bak"))
