from pathlib import Path


def test_release_workflow_builds_no_python_assets():
    text = Path(".github/workflows/release-assets.yml").read_text(encoding="utf-8")

    assert "Codex-MenuMux.zip" in text
    assert "Codex-MenuMux-windows.zip" in text
    assert "Codex-MenuMux-macos.zip" in text
    assert ".sha256" in text
    assert "pip wheel --no-deps --wheel-dir dist ." in text
    assert "dist/*.whl" in text
    assert "(cd dist && sha256sum *.whl)" in text
    assert "[System.IO.File]::WriteAllText" in text
    assert "PyInstaller" in text
    assert "--onefile" in text
    assert "--collect-data codex_mate" in text
    assert "setup.bat" in text
    assert "setup.command" in text
    assert "README.zh-CN.md" in text
